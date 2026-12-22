// Runs the engine's test suite inside goja (the Go JS runtime pfsrd2-data-api embeds),
// so browser/goja parity is checked by CI, not by memory.
//
// goja has no ES modules, so this does a naive bundle: src/ files are concatenated with
// `export` and relative imports stripped, and node:test / node:assert are shimmed.
// Tests that need Node-only modules are skipped only if listed in nodeOnlyTests.
package main

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"

	"github.com/dop251/goja"
)

var (
	importLine = regexp.MustCompile(`(?m)^import .*$`)
	reexport   = regexp.MustCompile(`(?m)^export \{.*\} from .*$`)
	exportKw   = regexp.MustCompile(`(?m)^export (default )?`)
	nodeImport = regexp.MustCompile(`from 'node:(fs|path|url|child_process|vm)`)
)

// Test files that read the source tree from disk; they test the repo, not the engine.
var nodeOnlyTests = map[string]bool{"no-eval.test.js": true}

const shim = `
const __tests = [];
function test(name, fn) { __tests.push([name, fn]); }
function __fail(msg) { throw new Error(msg); }
// Strict deep equality: Object.is on primitives, same prototype, Map/Set by entries.
function __eq(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (a instanceof Map || a instanceof Set) return a.size === b.size && __eq([...a], [...b]);
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && __eq(a[k], b[k]));
}
function __matches(e, expected) {
  if (expected === undefined) return true;
  if (expected instanceof RegExp) return expected.test(e.message);
  if (typeof expected === 'function') return expected.prototype !== undefined && e instanceof expected ? true : expected(e) === true;
  return Object.keys(expected).every((k) => (expected[k] instanceof RegExp ? expected[k].test(e[k]) : __eq(e[k], expected[k])));
}
const assert = {
  equal: (a, b, m) => Object.is(a, b) || __fail(m || JSON.stringify(a) + ' !== ' + JSON.stringify(b)),
  notEqual: (a, b, m) => !Object.is(a, b) || __fail(m || 'values are equal'),
  ok: (v, m) => v || __fail(m || 'not ok'),
  deepEqual: (a, b, m) => __eq(a, b) || __fail(m || JSON.stringify(a) + ' !deepEqual ' + JSON.stringify(b)),
  match: (s, re, m) => re.test(s) || __fail(m || s + ' does not match ' + re),
  doesNotMatch: (s, re, m) => !re.test(s) || __fail(m || s + ' matches ' + re),
  throws: (fn, re, m) => {
    try { fn(); } catch (e) { if (!__matches(e, re)) __fail('wrong error: ' + e.message); return; }
    __fail(m || 'did not throw');
  },
};
assert.strictEqual = assert.equal; assert.deepStrictEqual = assert.deepEqual;
`

func strip(src string) string {
	src = reexport.ReplaceAllString(src, "")
	src = importLine.ReplaceAllString(src, "")
	return exportKw.ReplaceAllString(src, "")
}

func main() {
	root := "."
	if len(os.Args) > 1 {
		root = os.Args[1]
	}
	srcFiles, _ := filepath.Glob(filepath.Join(root, "src", "*.js"))
	sort.Strings(srcFiles)
	var bundle strings.Builder
	for _, f := range srcFiles {
		b, err := os.ReadFile(f)
		if err != nil {
			panic(err)
		}
		bundle.WriteString(strip(string(b)) + "\n")
	}

	testFiles, _ := filepath.Glob(filepath.Join(root, "test", "*.test.js"))
	sort.Strings(testFiles)
	failed, passed, skipped := 0, 0, 0
	for _, f := range testFiles {
		b, _ := os.ReadFile(f)
		name := filepath.Base(f)
		if nodeImport.Match(b) {
			if !nodeOnlyTests[name] {
				fmt.Printf("FAIL %s: imports a Node-only module; add it to nodeOnlyTests or drop the import\n", name)
				failed++
				continue
			}
			fmt.Printf("skip %s (Node-only, listed)\n", name)
			skipped++
			continue
		}
		vm := goja.New()
		script := "'use strict';\n" + shim + bundle.String() + strip(string(b)) + "\n__tests"
		v, err := vm.RunScript(name, script)
		if err != nil {
			fmt.Printf("FAIL %s: load: %v\n", name, err)
			failed++
			continue
		}
		tests := v.Export().([]interface{})
		if len(tests) == 0 {
			fmt.Printf("FAIL %s: no tests registered\n", name)
			failed++
		}
		for _, t := range tests {
			pair := t.([]interface{})
			fn, _ := goja.AssertFunction(vm.ToValue(pair[1]))
			res, err := fn(goja.Undefined())
			if err == nil {
				if p, ok := res.Export().(*goja.Promise); ok && p.State() != goja.PromiseStateFulfilled {
					err = fmt.Errorf("async test not settled or rejected (%v)", p.Result())
				}
			}
			if err != nil {
				fmt.Printf("FAIL %s: %v: %v\n", name, pair[0], err)
				failed++
			} else {
				passed++
			}
		}
	}
	fmt.Printf("goja: %d passed, %d failed, %d skipped\n", passed, failed, skipped)
	if failed > 0 {
		os.Exit(1)
	}
}

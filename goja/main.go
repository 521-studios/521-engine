// Runs the engine's test suite inside goja (the Go JS runtime pfsrd2-data-api embeds),
// so browser/goja parity is checked by CI, not by memory.
//
// goja has no ES modules, so this does a naive bundle: src/ then pf2e/ files are concatenated with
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
	nodeImport = regexp.MustCompile(`from 'node:(fs|path|url|child_process|vm|crypto)`)
)

// Test files that read the source tree from disk; they test the repo, not the engine.
var nodeOnlyTests = map[string]bool{"no-eval.test.js": true, "pf2e-modules.test.js": true, "creature-conversion.test.js": true, "pf2e-level-data.test.js": true, "conditions.test.js": true, "template-parity.test.js": true, "templates.test.js": true}

const shim = `
const __tests = [];
function test(name, fn) { __tests.push([name, fn]); }
function __fail(msg) { throw new Error(msg); }
// The shim matches node:assert/strict only for the shapes engine tests use, and throws
// "unsupported" for anything else, so a gap shows up as a failure, never a false pass.
function __unsupported(what) { throw new Error('unsupported in goja shim: ' + what); }
const __plain = [Object.prototype, Array.prototype, Map.prototype, null];
function __eq(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  for (const v of [a, b]) {
    if (!__plain.includes(Object.getPrototypeOf(v))) __unsupported('deepEqual on ' + Object.prototype.toString.call(v));
    if (Object.getOwnPropertySymbols(v).length) __unsupported('deepEqual with symbol keys');
  }
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (a instanceof Map) return a.size === b.size && [...a].every(([k, v]) => b.has(k) && __eq(v, b.get(k)));
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && __eq(a[k], b[k]));
}
function __matches(e, expected) {
  if (expected === undefined) return true;
  if (expected instanceof RegExp) return expected.test(String(e));
  if (typeof expected === 'function') return expected.prototype !== undefined && e instanceof expected ? true : expected(e) === true;
  __unsupported('throws matcher ' + Object.prototype.toString.call(expected));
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

var exportedName = regexp.MustCompile(`(?m)^export (?:class|function|const|let) (\w+)`)

func strip(src string) string {
	src = reexport.ReplaceAllString(src, "")
	src = importLine.ReplaceAllString(src, "")
	return exportKw.ReplaceAllString(src, "")
}

// module wraps a src file so only its exported names are visible, as with ES modules.
func module(src string) string {
	var names []string
	for _, m := range exportedName.FindAllStringSubmatch(src, -1) {
		names = append(names, m[1])
	}
	if len(names) == 0 {
		return ""
	}
	list := strings.Join(names, ", ")
	return fmt.Sprintf("const { %s } = (() => {\n%s\nreturn { %s };\n})();\n", list, strip(src), list)
}

func main() {
	root := "."
	if len(os.Args) > 1 {
		root = os.Args[1]
	}
	// pf2e/ is the first game system's data; it must run wherever the engine does.
	srcFiles, _ := filepath.Glob(filepath.Join(root, "src", "*.js"))
	sysFiles, _ := filepath.Glob(filepath.Join(root, "pf2e", "*.js"))
	sort.Strings(srcFiles)
	sort.Strings(sysFiles)
	srcFiles = append(srcFiles, sysFiles...)
	var bundle strings.Builder
	for _, f := range srcFiles {
		b, err := os.ReadFile(f)
		if err != nil {
			panic(err)
		}
		bundle.WriteString(module(string(b)))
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

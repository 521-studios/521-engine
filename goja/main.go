// Runs the engine's test suite inside goja (the Go JS runtime pfsrd2-data-api embeds),
// so browser/goja parity is checked by CI, not by memory.
//
// goja has no ES modules, so this does a naive bundle: src/ files are concatenated with
// `export` and relative imports stripped, and node:test / node:assert are shimmed.
// Tests that need Node-only modules (node:fs) are skipped.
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
	nodeOnly   = regexp.MustCompile(`from 'node:(fs|path|url|child_process)`)
)

const shim = `
const __tests = [];
function test(name, fn) { __tests.push([name, fn]); }
function __fail(msg) { throw new Error(msg); }
function __eq(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && __eq(a[k], b[k]));
}
const assert = {
  equal: (a, b, m) => a === b || __fail(m || JSON.stringify(a) + ' !== ' + JSON.stringify(b)),
  notEqual: (a, b, m) => a !== b || __fail(m || 'values are equal'),
  ok: (v, m) => v || __fail(m || 'not ok'),
  deepEqual: (a, b, m) => __eq(a, b) || __fail(m || JSON.stringify(a) + ' !deepEqual ' + JSON.stringify(b)),
  match: (s, re, m) => re.test(s) || __fail(m || s + ' does not match ' + re),
  doesNotMatch: (s, re, m) => !re.test(s) || __fail(m || s + ' matches ' + re),
  throws: (fn, re, m) => {
    try { fn(); } catch (e) { if (re instanceof RegExp && !re.test(e.message)) __fail('wrong error: ' + e.message); return; }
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
	failed, passed := 0, 0
	for _, f := range testFiles {
		b, _ := os.ReadFile(f)
		if nodeOnly.Match(b) {
			fmt.Printf("skip %s (Node-only imports)\n", filepath.Base(f))
			continue
		}
		vm := goja.New()
		script := shim + bundle.String() + strip(string(b)) + "\n__tests"
		v, err := vm.RunScript(filepath.Base(f), script)
		if err != nil {
			fmt.Printf("FAIL %s: load: %v\n", filepath.Base(f), err)
			failed++
			continue
		}
		for _, t := range v.Export().([]interface{}) {
			pair := t.([]interface{})
			fn, _ := goja.AssertFunction(vm.ToValue(pair[1]))
			if _, err := fn(goja.Undefined()); err != nil {
				fmt.Printf("FAIL %s: %v: %v\n", filepath.Base(f), pair[0], err)
				failed++
			} else {
				passed++
			}
		}
	}
	fmt.Printf("goja: %d passed, %d failed\n", passed, failed)
	if failed > 0 {
		os.Exit(1)
	}
}

// Runs the engine's test suite and every recorded template parity pair inside goja (the Go JS runtime
// pfsrd2-data-api embeds), so browser/goja parity is checked by CI, not by memory.
//
//	go run . <root>          the tests, then the parity pairs
//	go run . bench [root] [--print]
//	                         times bench/character.js (fc82, doc 14 §9) in goja; --print writes it as one script
//	                         for a browser instead (tools/bench-browser.py), whose last statement defines Bench
//	go run . bundle [root]   prints the engine as one goja script: its last statement defines Engine
//	                         ({ applyTemplate, templateObject, applyOps, diff }), for pfsrd2-data-api (Phase 6)
//
// goja has no ES modules, so this does a naive bundle: src/ then pf2e/ files, each wrapped in a function with
// `export` and relative imports stripped, and node:test / node:assert are shimmed. Tests that need Node-only
// modules are skipped only if listed in nodeOnlyTests; those in fixtureTests get readFileSync for their fixtures.
package main

import (
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/dop251/goja"
)

var (
	importLine = regexp.MustCompile(`(?m)^import .*$`)
	reexport   = regexp.MustCompile(`(?m)^export \{.*\} from .*$`)
	exportKw   = regexp.MustCompile(`(?m)^export (default )?`)
	nodeImport = regexp.MustCompile(`from 'node:(fs|path|url|child_process|vm|crypto)`)
)

// Test files that read the source tree from disk; they test the repo, not the engine.
var nodeOnlyTests = map[string]bool{"no-eval.test.js": true, "pf2e-modules.test.js": true, "creature-conversion.test.js": true, "pf2e-level-data.test.js": true, "conditions.test.js": true, "template-parity.test.js": true,
	// The format 0.1 fixture replay (md5 refs, schema files). build()'s own tests, when it exists, run under goja.
	"character-format.test.js": true, "play.test.js": true, "pf2e-general-feats.test.js": true, "pf2e-ancestry-feats.test.js": true, "pf2e-ancestry-9.test.js": true, "pf2e-item-bonuses.test.js": true}

// Test files whose only Node need is reading fixtures: they get a readFileSync, URL and import.meta.url shim.
var fixtureTests = map[string]bool{"pf2e-active.test.js": true, "pf2e-player-core-2-ancestries.test.js": true, "templates.test.js": true, "pf2e-class-archetypes.test.js": true, "printed-rules.test.js": true, "pf2e-equip.test.js": true, "pf2e-ancestries.test.js": true, "pf2e-rogue.test.js": true, "pf2e-spellcasting.test.js": true, "pf2e-druid.test.js": true, "pf2e-ranger.test.js": true, "pf2e-snares.test.js": true, "pf2e-companion.test.js": true, "pf2e-other-companions.test.js": true, "pf2e-familiar.test.js": true, "pf2e-wizard.test.js": true, "pf2e-spellbook.test.js": true, "pf2e-bard.test.js": true, "pf2e-cleric.test.js": true, "pf2e-champion.test.js": true, "pf2e-monk.test.js": true, "pf2e-fighter.test.js": true, "pf2e-barbarian.test.js": true, "pf2e-sorcerer.test.js": true, "pf2e-alchemist.test.js": true, "pf2e-investigator.test.js": true, "pf2e-oracle.test.js": true, "pf2e-swashbuckler.test.js": true, "pf2e-witch.test.js": true, "pf2e-prerequisites.test.js": true, "pf2e-bard-feats.test.js": true, "pf2e-deity.test.js": true, "pf2e-elementalist.test.js": true, "pf2e-flexible-spellcaster.test.js": true, "pf2e-wellspring-mage.test.js": true, "printed-creatures.test.js": true}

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
  doesNotThrow: (fn, m) => { try { fn(); } catch (e) { __fail(m || 'threw: ' + e.message); } },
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
	return wrap(src, strip(src))
}

// The engine's sources, src/ then pf2e/, as one script.
func buildBundle(root string) string {
	srcFiles, _ := filepath.Glob(filepath.Join(root, "src", "*.js"))
	sysFiles, _ := filepath.Glob(filepath.Join(root, "pf2e", "*.js"))
	sort.Strings(srcFiles)
	sort.Strings(sysFiles)
	if len(srcFiles) == 0 {
		fmt.Fprintf(os.Stderr, "no src/*.js under %s: give the 521-engine root (from goja/, ..)\n", root)
		os.Exit(1)
	}
	var bundle strings.Builder
	for _, f := range append(srcFiles, sysFiles...) {
		b, err := os.ReadFile(f)
		if err != nil {
			panic(err)
		}
		bundle.WriteString(module(string(b)))
	}
	bundle.WriteString(records(filepath.Join(root, "pf2e", "records")))
	return bundle.String()
}

var helperImport = regexp.MustCompile(`(?m)^import .* from '\./helpers/([\w-]+\.js)';$`)
var recordImport = regexp.MustCompile(`(?m)^import (\w+) from '\./([^']+)';\n?`)
var exportDefault = regexp.MustCompile(`(?m)^export default `)

var anyImport = regexp.MustCompile(`(?m)^import\b.*$`)
var pf2eImport = regexp.MustCompile(`^import \{[^}]*\} from '\.\./\.\./[a-z0-9_-]+\.js';$`)

// pf2e/records (doc 14 §6): each file index.js imports becomes a const holding its default export, then index.js
// itself. index.js imports only records, as `import name from './type/file.js';` on one line, and a record imports
// only named exports from pf2e/*.js, whose exports the bundle already defines, each on one line. Anything else
// stops the bundle here rather than failing later in goja.
func records(dir string) string {
	index, err := os.ReadFile(filepath.Join(dir, "index.js"))
	if err != nil {
		panic(err)
	}
	if n, m := len(anyImport.FindAllString(string(index), -1)), len(recordImport.FindAllString(string(index), -1)); n != m {
		panic(fmt.Sprintf("pf2e/records/index.js: %d import lines, %d of the form import name from './type/file.js';", n, m))
	}
	var out strings.Builder
	for _, m := range recordImport.FindAllStringSubmatch(string(index), -1) {
		b, err := os.ReadFile(filepath.Join(dir, m[2]))
		if err != nil {
			panic(err)
		}
		for _, line := range anyImport.FindAllString(string(b), -1) {
			if !pf2eImport.MatchString(line) {
				panic(fmt.Sprintf("pf2e/records/%s: %q: a record imports named exports from pf2e/*.js, on one line", m[2], line))
			}
		}
		body := exportDefault.ReplaceAllString(importLine.ReplaceAllString(string(b), ""), "return ")
		fmt.Fprintf(&out, "const %s = (() => {\n%s\n})();\n", m[1], body)
	}
	// One scope for the lot, so a record's name never meets a test's: only index.js's exports are global.
	out.WriteString(strip(recordImport.ReplaceAllString(string(index), "")))
	return wrap(string(index), out.String())
}

// wrap gives src's exported names, computed by body, as globals (as module does for one file).
func wrap(src, body string) string {
	var names []string
	for _, m := range exportedName.FindAllStringSubmatch(src, -1) {
		names = append(names, m[1])
	}
	list := strings.Join(names, ", ")
	return fmt.Sprintf("const { %s } = (() => {\n%s\nreturn { %s };\n})();\n", list, body, list)
}

const engineExport = "var Engine = { applyTemplate, applyTemplateResult, templateObject, applyOps, diff };\n"

const fsShim = `
class URL { constructor(p, base) { this.href = base.slice(0, base.lastIndexOf('/') + 1) + p; } }
function readFileSync(u) { return __read(String(u.href ?? u).replace('file://', '')); }
`

func reader(vm *goja.Runtime, dir string) func(string) string {
	return func(p string) string {
		if !filepath.IsAbs(p) {
			p = filepath.Join(dir, p)
		}
		b, err := os.ReadFile(p)
		if err != nil {
			panic(vm.NewGoError(err))
		}
		return string(b)
	}
}

// Every recorded parity pair (test/fixtures/template-parity), applied in goja and compared with Go's recorded
// output: any difference known.json doesn't list, or an error on either side, fails, as in the Node test.
const parity = `
function __parity(index, read) {
  const fails = [];
  const all = JSON.parse(read('known.json'));
  for (const p of index.pairs) {
    const base = JSON.parse(read('data/' + p.creature));
    const go = JSON.parse(read('go/' + p.id.replaceAll('/', '~').replaceAll('@', '+') + '.json'));
    let got;
    try { got = applyTemplate(JSON.parse(JSON.stringify(base)), JSON.parse(read('data/' + p.template)), p.selections); }
    catch (e) { fails.push(p.id + ': engine error ' + e.message); continue; }
    if (go.error) { fails.push(p.id + ': go error ' + go.error); continue; }
    const known = (all[p.template] ?? []).filter((k) => k.creature === undefined || k.creature === p.creature);
    const bad = diff(applyOps(base, go.ops), got).filter((op) => !known.some((k) => op.path === k.path || op.path.startsWith(k.path + '/')));
    if (bad.length) fails.push(p.id + ': ' + JSON.stringify(bad).slice(0, 300));
  }
  return [index.pairs.length, fails];
}
`

func runParity(root, bundle string) (int, []string) {
	dir := filepath.Join(root, "test", "fixtures", "template-parity")
	vm := goja.New()
	read := reader(vm, dir)
	vm.Set("__read", read)
	v, err := vm.RunScript("parity", "'use strict';\n"+bundle+parity+
		"__parity(JSON.parse(__read('index.json')), __read)")
	if err != nil {
		return 0, []string{fmt.Sprintf("parity: %v", err)}
	}
	r := v.Export().([]interface{})
	if r[0].(int64) == 0 {
		return 0, []string{"no recorded pairs in index.json"}
	}
	var fails []string
	for _, f := range r[1].([]interface{}) {
		fails = append(fails, f.(string))
	}
	return int(r[0].(int64)), fails
}

// The engine's recorded results (test/template-results.test.js), from the same helper, with Go's sha256 and gunzip.
func runResults(root, bundle string) (int, []string) {
	dir := filepath.Join(root, "test", "fixtures", "template-results")
	helper, err := os.ReadFile(filepath.Join(root, "test", "helpers", "template-results.js"))
	if err != nil {
		panic(err)
	}
	f, err := os.Open(filepath.Join(dir, "corpus.ndjson.gz"))
	if err != nil {
		panic(err)
	}
	defer f.Close()
	z, err := gzip.NewReader(f)
	if err != nil {
		panic(err)
	}
	corpus, err := io.ReadAll(z)
	if err != nil {
		panic(err)
	}
	vm := goja.New()
	vm.Set("__read", reader(vm, dir))
	vm.Set("__corpus", string(corpus))
	vm.Set("__hash", func(s string) string {
		h := sha256.Sum256([]byte(s))
		return hex.EncodeToString(h[:8])
	})
	v, err := vm.RunScript("results", "'use strict';\n"+bundle+module(string(helper))+`
(() => {
  const index = JSON.parse(__read('index.json')), recorded = JSON.parse(__read('results.json'));
  const { results, idle } = templateResults({ corpus: __corpus, index, apply: applyTemplateResult, hash: __hash });
  const fails = [...new Set([...Object.keys(recorded), ...Object.keys(results)])].filter((k) => recorded[k] !== results[k]);
  const quiet = JSON.stringify(idle) === JSON.stringify(Object.keys(index.unchanged)) ? [] : ['options that change nothing: ' + idle.join('; ')];
  return [Object.keys(results).length, [...fails, ...quiet]];
})()`)
	if err != nil {
		return 0, []string{fmt.Sprintf("results: %v", err)}
	}
	r := v.Export().([]interface{})
	var fails []string
	for _, f := range r[1].([]interface{}) {
		fails = append(fails, f.(string))
	}
	return int(r[0].(int64)), fails
}

// bench/character.js on the bundled engine, as one script that defines Bench ({ run }).
func benchScript(root string) string {
	b, err := os.ReadFile(filepath.Join(root, "bench", "character.js"))
	if err != nil {
		panic(err)
	}
	return "'use strict';\n" + buildBundle(root) + strip(string(b)) + "\nvar Bench = { run };\n"
}

func bench(args []string) {
	root, print := ".", false
	for _, a := range args {
		if a == "--print" {
			print = true
		} else {
			root = a
		}
	}
	script := benchScript(root)
	if print {
		fmt.Print(script)
		return
	}
	if f := os.Getenv("BENCH_PROFILE"); f != "" { // a pprof of the JS, for finding hotspots
		w, err := os.Create(f)
		if err != nil {
			panic(err)
		}
		defer w.Close()
		if err := goja.StartProfile(w); err != nil {
			panic(err)
		}
		defer goja.StopProfile()
	}
	vm := goja.New()
	start := time.Now()
	vm.Set("__now", func() float64 { return float64(time.Since(start).Nanoseconds()) / 1e6 })
	v, err := vm.RunScript("bench", script+"JSON.stringify(Object.assign({ where: 'goja' }, Bench.run({ now: __now })), null, 2)")
	if err != nil {
		fmt.Fprintf(os.Stderr, "bench: %v\n", err)
		os.Exit(1)
	}
	fmt.Println(v.String())
}

func main() {
	root := "."
	if len(os.Args) > 1 && os.Args[1] == "bench" {
		bench(os.Args[2:])
		return
	}
	if len(os.Args) > 1 && os.Args[1] == "bundle" {
		if len(os.Args) > 2 {
			root = os.Args[2]
		}
		script := buildBundle(root) + engineExport
		if _, err := goja.New().RunScript("bundle", "'use strict';\n"+script+"Engine.applyTemplate"); err != nil {
			fmt.Fprintf(os.Stderr, "the bundle doesn't load in goja: %v\n", err)
			os.Exit(1)
		}
		fmt.Print("// 521-engine for goja: go run . bundle <root> in 521-engine/goja wrote this; don't edit it by hand.\n'use strict';\n" + script)
		return
	}
	if len(os.Args) > 1 {
		root = os.Args[1]
	}
	bundle := buildBundle(root)

	testFiles, _ := filepath.Glob(filepath.Join(root, "test", "*.test.js"))
	sort.Strings(testFiles)
	failed, passed, skipped := 0, 0, 0
	for _, f := range testFiles {
		b, _ := os.ReadFile(f)
		name := filepath.Base(f)
		if name == "template-results.test.js" { // the same results, with the hashing and unzipping done here
			n, fails := runResults(root, bundle)
			for i, f := range fails {
				if i < 20 {
					fmt.Printf("FAIL %s: %s\n", name, f)
				}
			}
			if n == 0 || len(fails) > 0 {
				failed++
			} else {
				passed++
			}
			fmt.Printf("%s: %d recorded results, %d differ\n", name, n, len(fails))
			continue
		}
		src := string(b)
		prelude := ""
		if nodeImport.Match(b) && !fixtureTests[name] {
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
		if fixtureTests[name] {
			abs, _ := filepath.Abs(f)
			vm.Set("__read", reader(vm, filepath.Dir(abs)))
			prelude = fsShim
			src = strings.ReplaceAll(src, "import.meta.url", "'file://"+abs+"'")
		}
		// A test's own helpers (test/helpers/*.js, plain JS with no imports) go in ahead of it.
		for _, m := range helperImport.FindAllStringSubmatch(src, -1) {
			h, err := os.ReadFile(filepath.Join(filepath.Dir(f), "helpers", m[1]))
			if err != nil {
				panic(err)
			}
			prelude += module(string(h))
		}
		script := "'use strict';\n" + shim + prelude + bundle + strip(src) + "\n__tests"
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
	pairs, fails := runParity(root, bundle)
	for _, f := range fails {
		fmt.Printf("FAIL parity %s\n", f)
	}
	failed += len(fails)
	fmt.Printf("goja: %d passed, %d failed, %d skipped; %d parity pairs, %d differ\n", passed, failed, skipped, pairs, len(fails))
	if failed > 0 {
		os.Exit(1)
	}
}

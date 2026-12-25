// The Go side of the template parity harness (tools/template-parity.mjs, for record and check --live). The
// harness copies pfsrd2-data-api's service/ at the checkout's HEAD into ~/.cache and builds this file there as
// cmd/parity, so it calls the same template.ApplyWithSelectionsResolver that POST /templates/apply calls (the
// handler does nothing else to the creature), without S3 or a DB.
//
// stdin: one JSON object per line, {id, creature, template, selections}. stdout: one per line, {id, creature}
// or {id, error}. PFSRD2_DATA names the pfsrd2-data checkout; spell swaps resolve their spells from it.
package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sync"

	"github.com/521studios/pfsrd2-data-api/internal/template"
)

type pair struct {
	ID         string                     `json:"id"`
	Creature   map[string]any             `json:"creature"`
	Template   template.TemplateJSON      `json:"template"`
	Selections []template.SelectionChoice `json:"selections"`
}

type result struct {
	ID       string                  `json:"id"`
	Creature map[string]any          `json:"creature,omitempty"`
	PatchDoc *template.PatchDocument `json:"patch_doc,omitempty"`
	Error    string                  `json:"error,omitempty"`
}

// spells maps game-id to file, read once on the first spell swap.
var spells = sync.OnceValue(func() map[string]string {
	ids := map[string]string{}
	root := filepath.Join(os.Getenv("PFSRD2_DATA"), "spells")
	_ = filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || filepath.Ext(path) != ".json" {
			return nil
		}
		var doc struct {
			GameID string `json:"game-id"`
		}
		if data, err := os.ReadFile(path); err == nil && json.Unmarshal(data, &doc) == nil && doc.GameID != "" {
			ids[doc.GameID] = path
		}
		return nil
	})
	return ids
})

func resolve(gameID string) (map[string]any, error) {
	path, ok := spells()[gameID]
	if !ok {
		return nil, nil // pfsrd2-data-api #130: a resolver returns nil, nil for a spell it doesn't have
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var doc map[string]any
	return doc, json.Unmarshal(data, &doc)
}

func apply(p pair) (res result) {
	res.ID = p.ID
	defer func() {
		if r := recover(); r != nil {
			res = result{ID: p.ID, Error: fmt.Sprintf("panic: %v", r)}
		}
	}()
	out, err := template.ApplyWithSelectionsResolver(p.Creature, p.Template, p.Selections, resolve)
	if err != nil {
		return result{ID: p.ID, Error: err.Error()}
	}
	res.Creature = out.Creature
	res.PatchDoc = &out.PatchDoc
	return res
}

func main() {
	in := bufio.NewScanner(os.Stdin)
	in.Buffer(make([]byte, 0, 1<<20), 64<<20)
	enc := json.NewEncoder(os.Stdout)
	for in.Scan() {
		var p pair
		if err := json.Unmarshal(in.Bytes(), &p); err != nil {
			fmt.Fprintln(os.Stderr, "bad input line:", err)
			os.Exit(2)
		}
		if err := enc.Encode(apply(p)); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
	}
	if err := in.Err(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

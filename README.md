# 521-engine

The rules engine behind 521 Studios' Pathfinder 2e tools: plain JavaScript, no dependencies. `src/` knows no game system; `pf2e/` holds the Pathfinder rules. It is a library: nothing here is deployed, and each app carries its own pinned copy.

Start with **[docs/LANE.md](docs/LANE.md)**: what is here, how to test a change, how it reaches the apps, standing decisions and known traps. The designs are in [docs/design](docs/design/00-index.md).

```bash
npm test                          # Node 22 or later
cd goja && go run . ..            # the same tests in goja, as the servers run it
cd goja && go run . bundle .. > /dev/null   # the bundle still builds
```

All work goes through pull requests.

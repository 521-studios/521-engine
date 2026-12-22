# Fit calculated_level weights on every unique published creature, using monster-lab's lvl.py definitions.
# Usage: python3 tools/fit-level-weights.py > fit.json   (needs numpy, ~/521Studios/monster-lab and pfsrd2-data)
# Then: node tools/gen-pf2e-tables.mjs <GM Core PZO12002.md> fit.json pf2e/tables.js
import sys,json,glob
sys.path.insert(0,'/home/devon/521Studios/monster-lab/prototype')
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from lvl import load,imp,COL,LV,T
K=["ac","hp","sv","per","at","dm","dc"]
if __name__=="__main__":
    fs=sorted(glob.glob("/home/devon/521Studios/pfsrd2-data/monsters/*/*.json"))
    with ProcessPoolExecutor(2) as e: R=list(e.map(load,fs,chunksize=100))
    seen=set();U=[]
    for r in R:
        if "err" in r: continue
        k=(r["name"],r["L"],r["ac"],r["hp"])
        if k not in seen: seen.add(k);U.append(r)
    def X(r): return {k:(imp(k,r[k]) if r[k] is not None else None) for k in K}
    def row(x):
        m=np.mean([x[k] for k in K if x[k] is not None]); return [x[k] if x[k] is not None else m for k in K]+[1]
    A=np.array([row(X(r)) for r in U]); y=np.array([r["L"] for r in U],float)
    w=np.linalg.lstsq(A,y,rcond=None)[0]; p=A@w; e=np.round(p)-y
    print("n",len(U),"exact %.3f within1 %.3f"%(np.mean(e==0),np.mean(abs(e)<=1)),file=sys.stderr)
    json.dump({"n":len(U),"weights":dict(zip(K+["const"],[float(v) for v in w])),"columns":{k:COL[k].tolist() for k in K}},sys.stdout)

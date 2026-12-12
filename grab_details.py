import urllib.request, json, os, sys, time
from concurrent.futures import ThreadPoolExecutor, as_completed
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
BASEDIR = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(BASEDIR, "data", "raw")
os.makedirs(RAW, exist_ok=True)
with open(os.path.join(RAW, "units.json"), encoding="utf-8") as f:
    units = json.load(f)
ids = [u["id"] for u in units]
print(f"fetching {len(ids)} unit details...", flush=True)

def fetch_one(uid):
    url = f"https://soshage.com/ggetapi/en/unit/{uid}"
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return uid, json.loads(r.read().decode("utf-8", errors="ignore"))
        except Exception as e:
            if attempt == 2:
                return uid, {"_error": str(e), "id": uid}
            time.sleep(1 + attempt)

results = {}
t0 = time.time()
done = 0
with ThreadPoolExecutor(max_workers=8) as ex:
    futs = {ex.submit(fetch_one, uid): uid for uid in ids}
    for fut in as_completed(futs):
        uid, data = fut.result()
        results[uid] = data
        done += 1
        if done % 200 == 0:
            print(f"{done}/{len(ids)} ({time.time()-t0:.0f}s)", flush=True)

ordered = [results[u["id"]] for u in units]
errs = [u["id"] for u in ordered if isinstance(u, dict) and u.get("_error")]
out = os.path.join(RAW, "units_detail.json")
with open(out, "w", encoding="utf-8") as f:
    json.dump(ordered, f, ensure_ascii=False)
print(f"done {len(ordered)} errors={len(errs)} {errs[:10]} size={os.path.getsize(out)/1e6:.1f}MB {time.time()-t0:.0f}s")

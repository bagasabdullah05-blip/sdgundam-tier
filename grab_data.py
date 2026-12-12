import urllib.request, json, os, sys, time
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
BASE = "https://soshage.com/ggetapi/en"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "raw")
os.makedirs(OUT, exist_ok=True)
ENDPOINTS = {
    "units": "/unit?order_by=rarity:desc",
    "units_min": "/unit/min?order_by=rarity:desc",
    "characters": "/character?order_by=rarity:desc",
    "supporters": "/supporter?order_by=rarity:desc",
    "supporter_growth": "/supporter/growth",
    "skills": "/skill",
    "abilities": "/ability",
    "mods": "/mod",
    "factions": "/faction",
    "series": "/series/v2",
}
def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()
for name, path in ENDPOINTS.items():
    dest = os.path.join(OUT, name + ".json")
    if os.path.exists(dest) and os.path.getsize(dest) > 1000:
        print(f"SKIP {name} ({os.path.getsize(dest)/1e6:.1f} MB exists)")
        continue
    t0 = time.time()
    try:
        raw = fetch(BASE + path)
        data = json.loads(raw.decode("utf-8", errors="ignore"))
        with open(dest, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False)
        count = len(data) if isinstance(data, list) else type(data).__name__
        print(f"OK {name}: {len(raw)/1e6:.1f} MB count={count} {time.time()-t0:.1f}s -> {dest}")
    except Exception as e:
        print(f"FAIL {name}: {e}")
print("done")

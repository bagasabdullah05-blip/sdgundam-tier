import urllib.request, json, os, sys, time
from concurrent.futures import ThreadPoolExecutor, as_completed

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
BASE = "https://soshage.com/ggetapi/en"
BASEDIR = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASEDIR, "data", "events.json")
os.makedirs(os.path.dirname(OUT), exist_ok=True)


def fetch(path):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode("utf-8", errors="ignore"))


def fetch_retry(path, tries=3):
    last = None
    for i in range(tries):
        try:
            return fetch(path)
        except Exception as e:
            last = e
            time.sleep(1.5 * (i + 1))
    raise last


def main():
    t0 = time.time()
    events = fetch("/event")
    print(f"events: {len(events)}", flush=True)

    def detail(ev):
        eid = ev["id"]
        try:
            d = fetch_retry(f"/event/{eid}")
        except Exception as e:
            d = {"_error": str(e)}
        return {
            "id": eid,
            "title": ev.get("title") or "",
            "eventType": ev.get("event_type") or 0,
            "scheduleId": ev.get("schedule_id") or 0,
            "challengeScheduleId": ev.get("challenge_schedule_id") or 0,
            "eventBonusSetId": ev.get("event_bonus_set_id") or 0,
            "pickupRewardSetId": ev.get("pickup_reward_set_id") or 0,
            "pointItemId": ev.get("point_item_id") or 0,
            "shopId": ev.get("shop_id") or 0,
            "icon": ev.get("icon") or "",
            "hasInvasion": bool(d.get("invasion")),
            "hasStory": bool(d.get("story")),
            "hasTower": bool(d.get("tower")),
            "detail": d,
        }

    results = {}
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(detail, ev): ev["id"] for ev in events}
        for fut in as_completed(futs):
            out = fut.result()
            results[out["id"]] = out

    ordered = [results[ev["id"]] for ev in events]
    out = {
        "source": BASE,
        "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "events": ordered,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    errs = [e["id"] for e in ordered if e["detail"].get("_error")]
    print(f"done events={len(ordered)} errors={len(errs)} "
          f"sizeMB={os.path.getsize(OUT)/1e6:.3f} time={time.time()-t0:.0f}s -> {OUT}")


if __name__ == "__main__":
    main()

import urllib.request, json, os, sys, time, argparse

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
BASE = "https://soshage.com/ggetapi/en"
BASEDIR = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASEDIR, "data", "events.json")
LOG = os.path.join(BASEDIR, "auto_grab.log")


def log(msg):
    line = f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {msg}"
    print(line, flush=True)
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except Exception:
        pass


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


def load_local():
    if os.path.exists(OUT):
        try:
            with open(OUT, encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {"source": BASE, "fetchedAt": "", "events": []}
    return {"source": BASE, "fetchedAt": "", "events": []}


def build_entry(ev):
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


def check_once(dry_run=False):
    """Ambil event baru dari API; gabungkan ke events.json hanya jika ada yang baru."""
    api_events = fetch("/event")
    local = load_local()
    local_by_id = {e["id"]: e for e in local.get("events", [])}
    new_events = [e for e in api_events if e["id"] not in local_by_id]

    if not new_events:
        log(f"Tidak ada event baru. Lokal {len(local_by_id)} event, API {len(api_events)} event — semua sudah terbaru.")
        return 0

    log(f"Ditemukan {len(new_events)} event baru: " +
        ", ".join(f"{e['id']} {e.get('title') or ''}" for e in new_events))
    if dry_run:
        log("(dry-run: tidak ditulis)")
        return len(new_events)

    fresh = {}
    for ev in new_events:
        fresh[ev["id"]] = build_entry(ev)

    ordered = []
    for ev in api_events:
        ordered.append(local_by_id.get(ev["id"]) or fresh[ev["id"]])

    out = {
        "source": BASE,
        "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "events": ordered,
    }
    tmp = OUT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, OUT)
    log(f"events.json diperbarui: sekarang {len(ordered)} event ({os.path.getsize(OUT)/1e6:.3f} MB).")
    return len(new_events)


def main():
    ap = argparse.ArgumentParser(description="Auto-grab event baru dari API Soshage ke data/events.json (lokal, tanpa push GitHub).")
    ap.add_argument("--watch", action="store_true", help="Terus berjalan memantau (loop).")
    ap.add_argument("--interval-minutes", type=int, default=60, help="Interval cek dalam mode --watch (default 60).")
    ap.add_argument("--dry-run", action="store_true", help="Hanya lapor event baru, tidak menulis file.")
    args = ap.parse_args()

    if not args.watch:
        try:
            check_once(args.dry_run)
        except Exception as e:
            log(f"Gagal cek event: {e}")
            return 1
        return 0

    log(f"Mode pantau aktif, cek tiap {args.interval_minutes} menit. Ctrl+C untuk berhenti.")
    while True:
        try:
            check_once(args.dry_run)
        except Exception as e:
            log(f"Gagal cek event (dicoba lagi nanti): {e}")
        time.sleep(max(1, args.interval_minutes) * 60)


if __name__ == "__main__":
    sys.exit(main())

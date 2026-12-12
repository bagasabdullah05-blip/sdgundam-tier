import urllib.request, json, os, sys, time
from concurrent.futures import ThreadPoolExecutor, as_completed

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
BASE = "https://soshage.com/ggetapi/en"
BASEDIR = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASEDIR, "data", "enemies.json")

# Series lists as grouped on the Soshage wiki series page (Main Stages / Story Events).
MAIN_SERIES = [10, 810, 950, 1100, 1250, 1440, 1500, 1620, 1750, 2000, 2100, 2190, 2300, 3000, 3100, 3300, 3700, 4000, 4300, 5010]
STORY_SERIES = [90, 130, 170, 210, 220, 240, 290, 320, 330, 600, 2170, 3050, 3080, 3360, 3760, 4310, 7050, 7052, 7053, 9080]
SIDE_LABEL = {1: "Guest Forces", 2: "Enemy Forces", 3: "Third Force"}
TERRAIN_LABELS = [("is_space", "Space"), ("is_atmospheric", "Atmospheric"), ("is_ground", "Ground"), ("is_surface", "Surface"), ("is_underwater", "Underwater")]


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
    stage_list = fetch("/stage")
    scenarios = fetch("/scenario")
    series_list = fetch("/series/v2")
    series_name = {s["id"]: s.get("name") or "" for s in series_list}
    stage_meta = {s["id"]: s for s in stage_list}
    scenario_by_id = {s["id"]: s for s in scenarios}

    # Latest story event (event_type 2/7/12 are the story-event variants) and latest tower event.
    def latest(types):
        cands = [e for e in events if e.get("event_type") in types]
        return max(cands, key=lambda e: e.get("schedule_id") or 0) if cands else None

    latest_story = latest({2, 7, 12})
    latest_story_series = None
    if latest_story:
        try:
            det = fetch(f"/event/{latest_story['id']}")
            latest_story_series = (det.get("story") or {}).get("series_id")
        except Exception as e:
            print("latest story detail fail", e)
    latest_tower = latest({5})

    selected = {}
    for sc in scenarios:
        sid = sc["id"]
        sseries = sc.get("scenario_stage_series_id")
        if sseries in MAIN_SERIES:
            cat = "Main Stages"
        elif sseries in STORY_SERIES:
            cat = "Story Events"
        else:
            cat = "Lainnya"
        selected[sid] = cat
    for s in stage_list:
        if s.get("stage_type") == 6:
            selected.setdefault(s["id"], "Tower")

    print(f"stages to fetch: {len(selected)}")
    ids = sorted(selected)

    def slim_stage(sid):
        det = fetch_retry(f"/stage/{sid}")
        meta = stage_meta.get(sid, {})
        sc = scenario_by_id.get(sid, {})
        npcs = ((det.get("map") or {}).get("npcs")) or []
        seen = {}
        for place in npcs:
            npc = place.get("npc") or {}
            ch = place.get("character") or {}
            chmin = ch.get("character") or {}
            umin = npc.get("unit") or {}
            key = (place.get("battle_side"), npc.get("unit_id"), ch.get("character_id"), npc.get("level"))
            if key in seen:
                continue
            seen[key] = {
                "side": place.get("battle_side"),
                "sideLabel": SIDE_LABEL.get(place.get("battle_side"), f"Side {place.get('battle_side')}"),
                "unitId": npc.get("unit_id"),
                "unitName": umin.get("name") or "",
                "unitIcon": umin.get("icon") or "",
                "unitRarity": umin.get("rarity") or 0,
                "unitRole": umin.get("role") or 0,
                "unitBodyType": umin.get("body_type") or 0,
                "charId": ch.get("character_id") or 0,
                "charName": chmin.get("name") or "",
                "charIcon": chmin.get("icon") or "",
                "level": npc.get("level") or 0,
                "hp": npc.get("hp") or 0,
                "atk": npc.get("attack") or 0,
                "def": npc.get("defense") or 0,
                "mob": npc.get("mobility") or 0,
                "mov": npc.get("movement") or 0,
                "charDef": ch.get("defense") or 0,
                "charRea": ch.get("reaction") or 0,
                "boss": bool(place.get("is_story_event_boss")),
            }
        terrain = "/".join(lbl for k, lbl in TERRAIN_LABELS if meta.get(k)) or "?"
        return {
            "id": sid,
            "category": selected[sid],
            "seriesId": sc.get("scenario_stage_series_id") or 0,
            "seriesName": series_name.get(sc.get("scenario_stage_series_id"), ""),
            "title": sc.get("title") or f"Stage {sid}",
            "stageNumber": sc.get("stage_number") or 0,
            "difficulty": sc.get("stage_difficulty_type_index") or 0,
            "bossStage": bool(sc.get("is_boss_stage")),
            "cp": meta.get("cp") or 0,
            "terrain": terrain,
            "enemies": sorted(seen.values(), key=lambda e: (e["side"] or 0, -(e["def"] or 0))),
        }

    stages = []
    errors = []
    done = 0
    with ThreadPoolExecutor(max_workers=10) as ex:
        futs = {ex.submit(slim_stage, sid): sid for sid in ids}
        for fut in as_completed(futs):
            sid = futs[fut]
            try:
                stages.append(fut.result())
            except Exception as e:
                errors.append({"id": sid, "error": str(e)})
            done += 1
            if done % 100 == 0:
                print(f"{done}/{len(ids)} ({time.time()-t0:.0f}s)")

    stages.sort(key=lambda s: (s["category"], s["seriesId"], s["stageNumber"], s["difficulty"], s["id"]))
    out = {
        "latestStoryEvent": {
            "id": latest_story.get("id") if latest_story else None,
            "title": latest_story.get("title") if latest_story else "",
            "scheduleId": latest_story.get("schedule_id") if latest_story else 0,
            "seriesId": latest_story_series,
        },
        "latestTowerEvent": {
            "id": latest_tower.get("id") if latest_tower else None,
            "title": latest_tower.get("title") if latest_tower else "",
            "scheduleId": latest_tower.get("schedule_id") if latest_tower else 0,
        },
        "stages": stages,
        "errors": errors,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    n_en = sum(len(s["enemies"]) for s in stages)
    print(f"done stages={len(stages)} enemies={n_en} errors={len(errors)} sizeMB={os.path.getsize(OUT)/1e6:.2f} time={time.time()-t0:.0f}s -> {OUT}")


if __name__ == "__main__":
    main()

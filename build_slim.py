import json, os, sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
BASEDIR = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(BASEDIR, "data", "raw")

def load(name):
    with open(os.path.join(RAW, name), encoding="utf-8") as f:
        return json.load(f)

COND_KEEP = ["tension","standby_terrain","weapon_attribute","weapon_attack_attribute","map_battle_action","hp_type","hp_rate_lte_threshold","hp_rate_gte_threshold","en_rate_lte_threshold","en_rate_gte_threshold","en_value_lte_threshold","en_value_gte_threshold","use_hp_rate_lte_threshold","attack_distance_gte_threshold","attack_distance_lte_threshold","turn_number","is_in_chance_step","is_in_one_on_one","unit_tags","unit_role","unit_series","unit_size","unit_ids","character_ids","character_tags_id","character_series_id","target"]
def slim_cond(c):
    if c is None or not isinstance(c, dict):
        return c
    out = {}
    if c.get("id") is not None:
        out["id"] = c["id"]
    if c.get("trait_condition_set_id") is not None:
        out["trait_condition_set_id"] = c["trait_condition_set_id"]
    if c.get("active_condition_set_id"):
        out["active_condition_set_id"] = c["active_condition_set_id"]
    for k in COND_KEEP:
        v = c.get(k)
        if v is None or v == "" or v == 0 or v is False:
            continue
        out[k] = v
    for k in ("tags", "character_tags", "character_series"):
        v = c.get(k)
        if v:
            if isinstance(v, list):
                ids = []
                for item in v:
                    if isinstance(item, dict):
                        ids.append(item.get("id", item.get("tag_id")))
                    else:
                        ids.append(item)
                if ids:
                    out[k] = ids
            else:
                out[k] = v
    if c.get("series"):
        s = c["series"]
        out["series"] = {"id": s.get("id")} if isinstance(s, dict) else s
    return out

def slim_trait(t, depth=0):
    if t is None or depth > 4 or not isinstance(t, dict):
        return t
    out = {}
    for k in ["id","trait_type","trait_value","desc","action_timing","tlimit","active_condition_set_id","target_condition_set_id","value_source_condition_set_id","target_weapon_condition_id","trait_boost_condition_set_id","battle_power_value_rate_percent"]:
        if k in t and t[k] is not None:
            out[k] = t[k]
    if "active_condition" in t:
        out["active_condition"] = slim_cond(t["active_condition"])
    if "target_condition" in t:
        out["target_condition"] = slim_cond(t["target_condition"])
    if "trait_boost" in t:
        out["trait_boost"] = slim_cond(t["trait_boost"]) if isinstance(t["trait_boost"], dict) else t["trait_boost"]
    if t.get("granted_trait_set"):
        out["granted_trait_set"] = [{"trait": slim_trait(g.get("trait"), depth+1)} for g in t["granted_trait_set"]]
    return out

def slim_traits_list(traits):
    if not traits:
        return []
    out = []
    for w in traits:
        if isinstance(w, dict) and "trait" in w:
            out.append({"trait": slim_trait(w["trait"])})
        else:
            out.append({"trait": slim_trait(w)})
    return out

def slim_ability(ab):
    if not ab:
        return None
    return {"id": ab.get("id"), "detail": {"name": (ab.get("detail") or {}).get("name")}, "traits": slim_traits_list(ab.get("traits") or [])}

def slim_ability_wrapper(w, is_char=False):
    if is_char:
        return {"ability": slim_ability(w.get("ability")), "ability_sp": slim_ability(w.get("ability_sp"))}
    return {"ability_id": w.get("ability_id"), "ability": slim_ability(w.get("ability")), "ability_sp": slim_ability(w.get("ability_sp"))}

def slim_weapon_trait_outer(t):
    if not isinstance(t, dict):
        return t
    out = {}
    for k in ["id","name","desc","weapon_trait_type","target_value","apply_rate"]:
        if k in t and t[k] is not None:
            out[k] = t[k]
    if "trait" in t:
        out["trait"] = slim_trait(t["trait"], 1)
    if "isSsp" in t:
        out["isSsp"] = t["isSsp"]
    return out

REL_KEYS = set()
def slim_release(rel):
    if not isinstance(rel, dict):
        return rel
    for k in rel.keys():
        REL_KEYS.add(k)
    out = {}
    if rel.get("ability_change"):
        ac = rel["ability_change"]
        out["ability_change"] = {"before_ability_id": ac.get("before_ability_id"), "after_ability_id": ac.get("after_ability_id"), "ability": slim_ability(ac.get("ability"))}
    if rel.get("weapon_enhance"):
        we = rel["weapon_enhance"]
        out["weapon_enhance"] = {"target_weapon_id": we.get("target_weapon_id"), "weapon_enhance_type_index": we.get("weapon_enhance_type_index"), "effect_value": we.get("effect_value")}
    if rel.get("weapon_effect"):
        wf = rel["weapon_effect"]
        out["weapon_effect"] = {"target_weapon_id": wf.get("target_weapon_id"), "weapon_trait": slim_weapon_trait_outer(wf.get("weapon_trait") or {})}
    if rel.get("status_up"):
        su = rel["status_up"]
        out["status_up"] = {"unit_status_type_index": su.get("unit_status_type_index"), "effect_value": su.get("effect_value")}
    if rel.get("weapon_change"):
        wc = rel["weapon_change"]
        out["weapon_change"] = {"before_weapon_id": wc.get("before_weapon_id"), "after_weapon_id": wc.get("after_weapon_id")}
    return out

def slim_ssp_config(sc):
    if not sc:
        return None
    out = {}
    if sc.get("stats") is not None:
        out["stats"] = sc["stats"]
    if sc.get("initial_release"):
        out["initial_release"] = slim_release(sc["initial_release"])
    if sc.get("cores"):
        out["cores"] = [{"releases": [slim_release(r) for r in (c.get("releases") or [])]} for c in sc["cores"]]
    if sc.get("abilities"):
        out["abilities"] = [{"before_ability_id": a.get("before_ability_id"), "ability_id": a.get("ability_id"), "after_ability_id": a.get("after_ability_id"), "ability": slim_ability(a.get("ability"))} for a in sc["abilities"]]
    return out

def slim_weapon(w):
    if not w:
        return None
    ws = w.get("weapon_status") or {}
    g = ws.get("growth") or {}
    stats_change = [{"weapon_level": s.get("weapon_level"), "power_correction_rate": s.get("power_correction_rate")} for s in (g.get("stats_change") or [])]
    traits = []
    for e in (g.get("traits") or []):
        traits.append({"current_weapon_level": e.get("current_weapon_level", e.get("level")), "level": e.get("level"), "trait": slim_weapon_trait_outer(e.get("trait") or {})})
    return {
        "id": w.get("id"), "name": w.get("name"), "type": w.get("type"),
        "attack_attr": w.get("attack_attr"), "weapon_attr": w.get("weapon_attr"),
        "capability": w.get("capability"),
        "weapon_status": {
            "power": ws.get("power"), "en": ws.get("en"), "hit_rate": ws.get("hit_rate"),
            "critical_rate": ws.get("critical_rate"), "ssp_power_add": ws.get("ssp_power_add"),
            "range_min": ws.get("range_min"), "range_max": ws.get("range_max"),
            "map_weapon_shooting_range": ws.get("map_weapon_shooting_range"),
            "map_weapon_effect_range": ws.get("map_weapon_effect_range"),
            "growth": {"stats_change": stats_change, "traits": traits},
        },
    }

def slim_tags(tags):
    return [{"tag_id": t.get("tag_id", (t.get("tag") or {}).get("id")), "tag": {"id": (t.get("tag") or {}).get("id"), "name": (t.get("tag") or {}).get("name")}} for t in (tags or [])]

def slim_unit(u):
    return {
        "id": u.get("id"), "name": u.get("name"), "short_name": u.get("short_name"),
        "icon": u.get("icon"), "rarity": u.get("rarity"), "role": u.get("role"),
        "body_type": u.get("body_type"), "models": u.get("models"), "ult": u.get("ult"),
        "schedule_id": u.get("schedule_id"), "acquisition": u.get("acquisition"),
        "defend": u.get("defend"), "evade": u.get("evade"),
        "stats": u.get("stats"), "terrain": u.get("terrain"),
        "tags": slim_tags(u.get("tags")),
        "series_set": [{"series_id": s.get("series_id")} for s in (u.get("series_set") or [])],
        "abilities": [slim_ability_wrapper(a) for a in (u.get("abilities") or [])],
        "skills": [{"sort": s.get("sort"), "skill": {"id": (s.get("skill") or {}).get("id"), "name": (s.get("skill") or {}).get("name"), "desc": (s.get("skill") or {}).get("desc"), "traits": [{"trait_type_index": t.get("trait_type_index"), "trait_value": t.get("trait_value"), "name": t.get("name"), "desc": t.get("desc"), "id": t.get("id")} for t in ((s.get("skill") or {}).get("traits") or [])]}} for s in (u.get("skills") or [])],
        "mechanism": [{"mechanism_id": m.get("mechanism_id"), "mechanism": {"id": (m.get("mechanism") or {}).get("id"), "name": (m.get("mechanism") or {}).get("name"), "type": (m.get("mechanism") or {}).get("type"), "value": (m.get("mechanism") or {}).get("value"), "desc": (m.get("mechanism") or {}).get("desc")}} for m in (u.get("mechanism") or [])],
        "weapons": [{"sort": w.get("sort"), "weapon": slim_weapon(w.get("weapon"))} for w in (u.get("weapons") or [])],
        "ssp_config": slim_ssp_config(u.get("ssp_config")),
        "link": {"character_id": (u.get("link") or {}).get("character_id")} if u.get("link") else None,
        "gacha": {"bonus": {"character_id": (((u.get("gacha") or {}).get("bonus") or {}).get("character_id"))}} if u.get("gacha") else None,
    }

def slim_char_skill_pack(sk):
    if not sk:
        return None
    trait_set = []
    for entry in (sk.get("trait_set") or []):
        t = entry.get("trait") or {}
        trait_set.append({"trait": {"trait_type": t.get("trait_type"), "trait_value": t.get("trait_value"), "name": t.get("name"), "desc": t.get("desc"), "id": t.get("id"), "target_tag_id": t.get("target_tag_id"), "target_unit_role": t.get("target_unit_role")}})
    return {"id": sk.get("id"), "name": sk.get("name"), "desc": sk.get("desc"), "trait_set": trait_set}

def slim_character(c):
    return {
        "id": c.get("id"), "name": c.get("name"), "icon": c.get("icon"),
        "rarity": c.get("rarity"), "role": c.get("role"), "is_playable": c.get("is_playable"),
        "stats": c.get("stats"),
        "tags": slim_tags(c.get("tags")),
        "series_set": [{"series_id": s.get("series_id")} for s in (c.get("series_set") or [])],
        "abilities": [slim_ability_wrapper(a, is_char=True) for a in (c.get("abilities") or [])],
        "skills": [{"skill": slim_char_skill_pack(s.get("skill")), "skill_sp": slim_char_skill_pack(s.get("skill_sp"))} for s in (c.get("skills") or [])],
    }

def slim_supporter(s):
    lb_skills = []
    for lb in (s.get("lb_skills") or []):
        leader = lb.get("leader_skill") or {}
        skills = []
        for sk in (leader.get("skills") or []):
            tv = (sk.get("trait_content") or {}).get("trait_value") or {}
            skills.append({
                "desc": sk.get("desc"),
                "supporter_leader_skill_content_set_id": sk.get("supporter_leader_skill_content_set_id"),
                "trait_condition": [slim_cond(c) for c in (sk.get("trait_condition") or [])],
                "trait_content": {"trait_value": {"id": tv.get("id"), "trait_type": tv.get("trait_type"), "value": tv.get("value")}},
            })
        lb_skills.append({"limit_break_step": lb.get("limit_break_step"), "leader_skill": {"skills": skills}})
    return {
        "id": s.get("id"), "name": s.get("name"), "icon": s.get("icon"), "rarity": s.get("rarity"),
        "max_hp_addition_value": s.get("max_hp_addition_value"), "max_attack_addition_value": s.get("max_attack_addition_value"),
        "lb_skills": lb_skills,
    }

def slim_mod(m):
    return {
        "id": m.get("id"), "name": m.get("name"), "icon": m.get("icon"), "rarity": m.get("rarity"),
        "series_id": m.get("series_id") or 0,
        "set": [{"trait": slim_trait(e.get("trait"))} for e in (m.get("set") or [])],
        "tags": slim_tags(m.get("tags")),
    }

def main():
    details_raw = load("units_detail.json")
    details = details_raw if isinstance(details_raw, list) else list(details_raw.values())
    out = {
        "units": [slim_unit(u) for u in details],
        "characters": [slim_character(c) for c in load("characters.json")],
        "supporters": [slim_supporter(s) for s in load("supporters.json")],
        "supporter_growth": load("supporter_growth.json"),
        "mods": [slim_mod(m) for m in load("mods.json")],
        "factions": [{"id": f.get("id"), "name": f.get("name")} for f in load("factions.json")],
        "series": [{"id": s.get("id"), "name": s.get("name")} for s in load("series.json")],
    }
    dest = os.path.join(BASEDIR, "data", "slim.json")
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("slim units:", len(out["units"]), "chars:", len(out["characters"]), "size MB:", round(os.path.getsize(dest)/1e6, 1))
    print("release keys seen:", sorted(REL_KEYS))

if __name__ == "__main__":
    main()

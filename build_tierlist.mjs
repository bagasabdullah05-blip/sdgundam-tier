import * as E from "./engine.js";
import { readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const HERE = dirname(fileURLToPath(import.meta.url));
const RAW = join(HERE, "data", "raw");
const unitsRaw = JSON.parse(readFileSync(join(RAW, "units_detail.json"), "utf8"));
const units = Array.isArray(unitsRaw) ? unitsRaw : Object.values(unitsRaw);
const charsAll = JSON.parse(readFileSync(join(RAW, "characters.json"), "utf8"));
const playable = charsAll.filter(c => c.is_playable !== false);
console.log(`units=${units.length} playablePilots=${playable.length}`);

function statVal(c, t) {
  const s = c.stats || {};
  return (c.rarity < 5 ? s[`sp_max_${t}`] : s[`max_${t}`]) ?? 0;
}
const topByType = {};
for (const t of ["ranged", "melee", "awaken"]) {
  topByType[t] = [...playable].sort((a, b) => statVal(b, t) - statVal(a, t)).slice(0, 30);
}

function dummyChar() {
  const z = {ranged:100,melee:100,defense:1000,reaction:100,awaken:100,max_ranged:500,max_melee:500,max_defense:1000,max_reaction:500,max_awaken:500,sp_ranged:100,sp_melee:100,sp_defense:1000,sp_reaction:100,sp_awaken:100,sp_max_ranged:500,sp_max_melee:500,sp_max_defense:1000,sp_max_reaction:500,sp_max_awaken:500};
  return {id:0, rarity:5, role:0, name:"Dummy Pilot", stats:z, abilities:[], skills:[], tags:[], series_set:[]};
}
function dummyUnit() {
  const st = {hp:999999,en:100,attack:0,defense:7143,mobility:600,movement:5,max_hp:999999,max_en:100,max_attack:0,max_defense:7143,max_mobility:6000,max_movement:5,sp_hp:999999,sp_en:100,sp_attack:0,sp_defense:7143,sp_mobility:600,sp_movement:5,sp_max_hp:999999,sp_max_en:100,sp_max_attack:0,sp_max_defense:7143,sp_max_mobility:6000,sp_max_movement:5};
  return {id:0, rarity:5, role:0, body_type:0, name:"Dummy", stats:st, abilities:[], skills:[], tags:[], series_set:[], mechanism:[]};
}
const DEF_CHAR = dummyChar();
const DEF_UNIT = dummyUnit();
const TERRAIN = "ground";
const WEAPON_LEVEL = 5;

const rows = [];
let skippedUnusable = 0;
const t0 = Date.now();
let unitCount = 0;

for (const unit of units) {
  unitCount++;
  if (unitCount % 200 === 0) console.log(`...${unitCount}/${units.length} rows=${rows.length} elapsed=${((Date.now()-t0)/1000).toFixed(0)}s`);
  const weapons = E.attackerWeaponsOf(unit);
  if (!weapons.length) continue;
  const statsCache = new Map();
  const getUnitStats = (pilot) => {
    const key = pilot.id;
    if (!statsCache.has(key)) {
      statsCache.set(key, E.attackerUnitStats(unit, {
        limitBreak: "3", spMode: true, applyConditionalPassive: false, character: pilot,
        statBuffPercent: 0, statBuffFlat: 0, sspMode: true, statModifiers: [], isNpc: false, applySkills: false,
      }));
    }
    return statsCache.get(key);
  };
  for (const weapon of weapons) {
    if (!E.isWeaponUsable(weapon, TERRAIN)) { skippedUnusable++; continue; }
    const weaponStats = E.weaponPower(weapon, WEAPON_LEVEL, true, false, 0, true, unit.ssp_config);
    if (weaponStats.power === null) continue;
    const defVigorEff = E.effectiveVigor(DEF_CHAR, DEF_UNIT, "defender", {applySkills:false, spMode:true, applyConditionalPassive:false, battleAction:undefined, selectedVigor:"default"});
    const defStats = E.defenderStats({
      character: DEF_CHAR, unit: DEF_UNIT, spMode: true, limitBreak: "3", applyConditionalPassive: false,
      battleAction: undefined, statBuffPercent: 0, statBuffFlat: 0, sspMode: true, applySkills: false,
      attackerWeapon: weapon, weaponLevel: WEAPON_LEVEL, applyConditionalWeaponEffect: true,
      mod: null, statModifiers: [], isNpc: false, attackerSspConfig: unit.ssp_config,
      defenderVigor: defVigorEff, multiPhaseBuff: false,
    });
    const types = E.ATTACK_TYPES[weapon.attack_attr] || [];
    const candMap = new Map();
    for (const t of types) for (const c of topByType[t] || []) candMap.set(c.id, c);
    const candidates = [...candMap.values()];
    const terrainMult = E.terrainMultiplier(weapon, TERRAIN);
    const runScenario = (pilot, unitStats, isCritical, atkVigorEff) => E.scenarioDamage({
      character: pilot, attackerWeapon: weapon, attackerUnit: unit, attackerUnitStats: unitStats, weaponStats,
      defenderStats: defStats, defenderCharacter: DEF_CHAR, defenderUnit: DEF_UNIT,
      selectedVigor: atkVigorEff, isCritical, targetDamageCorrectionRate: 0,
      selectedAttributes: {physical:false, beam:false, special:false}, weaponLevel: WEAPON_LEVEL,
      isDefending: false, battleAction: undefined, applyConditionalPassive: false, applySkills: false,
      selectedMod: null, selectedDefenderMod: null, attackerStatModifiers: [], defenderStatModifiers: [],
      isAttackerNpc: false, terrainMultiplier: terrainMult, spMode: true,
      multiPhaseBuff: E.hasMultiPhaseBuff(pilot.abilities, pilot, true),
      defenderMultiPhaseBuff: false, defenderVigor: defVigorEff,
    });
    const scored = [];
    for (const pilot of candidates) {
      const unitStats = getUnitStats(pilot);
      const atkVigorEff = E.effectiveVigor(pilot, unit, "attacker", {applySkills:false, spMode:true, applyConditionalPassive:false, battleAction:undefined, selectedVigor:"default"});
      const nc = runScenario(pilot, unitStats, false, atkVigorEff);
      if (!nc.damage) continue;
      scored.push({pilot, unitStats, atkVigorEff, nc});
    }
    if (!scored.length) continue;
    scored.sort((a,b) => (b.nc.damage||0) - (a.nc.damage||0));
    let best = null;
    for (const cand of scored.slice(0, 5)) {
      const cr = runScenario(cand.pilot, cand.unitStats, true, cand.atkVigorEff);
      const critRate = cand.nc.critRate ?? 0;
      const expected = (cand.nc.damage||0) * (1 - critRate/100) + (cr.damage||0) * (critRate/100);
      if (!best || expected > best.expected) best = {...cand, cr, expected};
    }
    if (!best) continue;
    const isMap = !!(weapon.weapon_status?.map_weapon_shooting_range || weapon.weapon_status?.map_weapon_effect_range);
    rows.push({
      unitId: unit.id, unitName: unit.name, rarity: unit.rarity, icon: unit.icon,
      weaponId: weapon.id, weaponName: weapon.name, weaponType: weapon.type,
      isMap, attackAttr: weapon.attack_attr, weaponAttr: weapon.weapon_attr,
      weaponPower: weaponStats.power, critBonus: weaponStats.critBonus,
      pilotId: best.pilot.id, pilotName: best.pilot.name,
      stat: best.nc.stat, statName: E.ATTACK_INDEX_NAME[best.nc.stat] || "", statValue: best.nc.statValue,
      damage: best.nc.damage, critDamage: best.cr?.damage ?? null, expected: Math.round(best.expected),
      hitRate: best.nc.hitRate, critRate: best.nc.critRate, vigor: best.nc.effectiveVigor,
      terrainMult, scheduleId: unit.schedule_id,
    });
  }
}
rows.sort((a,b) => b.expected - a.expected);
rows.forEach((r,i) => r.rank = i+1);
console.log(`done rows=${rows.length} skippedUnusable=${skippedUnusable} elapsed=${((Date.now()-t0)/1000).toFixed(1)}s`);
console.log("TOP20:");
for (const r of rows.slice(0,20)) console.log(`#${r.rank} ${r.unitName} | ${r.weaponName} | exp ${r.expected} | noncrit ${r.damage} crit ${r.critDamage} | pilot ${r.pilotName} | pow ${r.weaponPower}`);

const ATTR_NAMES = {1:"Physical",2:"Beam",3:"Special"};
const atkNames = (a) => (E.ATTACK_TYPES[a]||[]).join("+");
const wpNames = (a) => (E.ATTR_MAP[a]||[]).map(x=>ATTR_NAMES[x]).join("+");
const csvEsc = (v) => `"${String(v ?? "").replace(/"/g,'""')}"`;
const csv = [
  ["rank","unit_id","unit","rarity","weapon_id","weapon","weapon_type","is_map","attack_attr","weapon_attr","weapon_power_lv5","crit_bonus_pct","pilot_id","pilot","stat_type","stat_value","damage_noncrit","damage_crit","expected_damage","hit_rate","crit_rate","vigor","terrain_mult_pct","schedule_id"].join(","),
  ...rows.map(r => [r.rank,r.unitId,csvEsc(r.unitName),r.rarity,r.weaponId,csvEsc(r.weaponName),r.weaponType,r.isMap?1:0,csvEsc(atkNames(r.attackAttr)),csvEsc(wpNames(r.weaponAttr)),r.weaponPower,r.critBonus,r.pilotId,csvEsc(r.pilotName),csvEsc(r.statName),r.statValue,r.damage,r.critDamage,r.expected,r.hitRate,r.critRate,csvEsc(r.vigor),r.terrainMult,r.scheduleId].join(",")),
].join("\n");
writeFileSync(join(HERE, "tierlist_damage.csv"), csv, "utf8");

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const img = (icon) => icon ? `<img class="th" src="https://img.kusoge.xyz/ggenet/thumb/thum_${icon}.webp" alt="" loading="lazy">` : "";
const trs = rows.map(r => `<tr>
  <td class="num">${r.rank}</td>
  <td><div class="cell">${img(r.icon)}<span><b>${esc(r.unitName)}</b> <span class="mut">★${r.rarity}</span></span></div></td>
  <td>${esc(r.weaponName)} ${r.isMap?'<span class="pill">MAP</span>':''} ${r.weaponType===2?'<span class="pill">EX</span>':''}</td>
  <td class="num">${r.weaponPower}</td>
  <td>${esc(atkNames(r.attackAttr))} / ${esc(wpNames(r.weaponAttr))}</td>
  <td>${esc(r.pilotName)}</td>
  <td class="num">${r.statValue ?? "—"}</td>
  <td class="num"><b>${r.expected.toLocaleString("id-ID")}</b></td>
  <td class="num">${(r.damage??0).toLocaleString("id-ID")}</td>
  <td class="num">${(r.critDamage??0).toLocaleString("id-ID")}</td>
  <td class="num">${r.hitRate}%</td>
  <td class="num">${r.critRate}%</td></tr>`).join("\n");
const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tier List Damage — SD Gundam G Generation Eternal</title>
<style>
:root{--bg:#0c1222;--panel:#141b31;--line:#2a3557;--txt:#e8ecf7;--mut:#93a0c3;--acc:#ffb300;--acc2:#57c7ff}
*{box-sizing:border-box}body{margin:0;font:14px/1.45 system-ui,Segoe UI,Arial,sans-serif;background:var(--bg);color:var(--txt)}
header{padding:16px 20px;border-bottom:1px solid var(--line)}h1{margin:0 0 6px;font-size:19px}
.wrap{max-width:1500px;margin:auto;padding:14px 20px 30px}
.mut{color:var(--mut)} .pill{border:1px solid var(--line);border-radius:999px;padding:1px 7px;font-size:11px;color:var(--acc2)}
table{width:100%;border-collapse:collapse;background:var(--panel);border:1px solid var(--line);border-radius:10px;overflow:hidden}
th,td{border-bottom:1px solid var(--line);padding:7px 9px;text-align:left;vertical-align:middle}
th{position:sticky;top:0;background:#1a2340;z-index:1}
.num{text-align:right;font-variant-numeric:tabular-nums}
.th{width:38px;height:38px;object-fit:contain;vertical-align:middle;margin-right:8px;background:#0a0f1e;border-radius:7px;border:1px solid var(--line)}
.cell{display:flex;align-items:center;gap:4px}
input[type=text]{width:min(420px,100%);background:#0d1428;color:var(--txt);border:1px solid var(--line);border-radius:8px;padding:8px 10px}
a{color:var(--acc2)}
</style></head><body>
<header><h1>Tier List Damage — SD Gundam G Generation ETERNAL</h1>
<div class="mut" style="max-width:980px">Skenario (transparan, sama seperti default kalkulator Soshage): weapon Lv5, limit break unit Lv3 (“3”), SP + SSP aktif, skill &amp; conditional passive nonaktif, conditional weapon effect aktif, vigor default dari MP, terrain <b>Ground</b>, tanpa supporter/mod/buff manual. Defender dummy: Char DEF 1000 / Unit DEF 10000, tanpa trait. Pilot tiap senjata = terbaik dari 30 kandidat stat tertinggi per tipe serangan (dihitung ulang 5 finalis dengan crit). Expected = non-crit × (1−crit%) + crit × crit%. Data: API fansite Soshage, © Bandai Namco — untuk referensi/pribadi. <a href="./calculator.html">Buka kalkulator →</a></div>
<div style="margin-top:10px"><input id="q" type="text" placeholder="Cari unit / senjata / pilot…"> <span class="mut" id="count"></span></div>
</header>
<div class="wrap"><table>
<thead><tr><th class="num">Rank</th><th>Unit</th><th>Weapon</th><th class="num">Power Lv5</th><th>Attack / Attr</th><th>Pilot Terbaik</th><th class="num">Stat</th><th class="num">Expected</th><th class="num">Non-Crit</th><th class="num">Crit</th><th class="num">Hit</th><th class="num">Crit%</th></tr></thead>
<tbody id="tbody">
${trs}
</tbody></table>
<p class="mut">Total ${rows.length} senjata dari ${units.length} unit. Senjata yang tidak bisa dipakai di Ground dilewati (${skippedUnusable}). File data: tierlist_damage.csv</p>
</div>
<script>
const q=document.getElementById('q'),rows=[...document.querySelectorAll('#tbody tr')],cnt=document.getElementById('count');
function f(){const s=q.value.toLowerCase();let n=0;for(const r of rows){const show=!s||r.textContent.toLowerCase().includes(s);r.style.display=show?'':'none';if(show)n++}cnt.textContent=n+' baris'}
q.addEventListener('input',f);f();
</script>
</body></html>`;
writeFileSync(join(HERE, "tierlist.html"), html, "utf8");
writeFileSync(join(HERE, "tierlist_damage.json"), JSON.stringify(rows), "utf8");
console.log("wrote tierlist.html, tierlist_damage.csv, tierlist_damage.json rows=" + rows.length);

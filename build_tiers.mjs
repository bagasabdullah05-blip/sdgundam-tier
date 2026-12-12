import * as E from "./engine.js";
import { readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const HERE = dirname(fileURLToPath(import.meta.url));
const RAW = join(HERE, "data", "raw");
const unitsRaw = JSON.parse(readFileSync(join(RAW, "units_detail.json"), "utf8"));
const units = Array.isArray(unitsRaw) ? unitsRaw : Object.values(unitsRaw);
const unitById = new Map(units.map(u => [u.id, u]));
const charsAll = JSON.parse(readFileSync(join(RAW, "characters.json"), "utf8"));
const charById = new Map(charsAll.map(c => [c.id, c]));
const weaponRows = JSON.parse(readFileSync(join(HERE, "tierlist_damage.json"), "utf8"));
console.log(`weaponRows=${weaponRows.length} units=${units.length} chars=${charsAll.length}`);

// ---- Tier Unit: best weapon row per unit ----
const bestByUnit = new Map();
for (const r of weaponRows) {
  const cur = bestByUnit.get(r.unitId);
  if (!cur || r.expected > cur.expected) bestByUnit.set(r.unitId, r);
}
const unitTier = [...bestByUnit.values()]
  .map(r => ({...r, hasSsp: !!unitById.get(r.unitId)?.ssp_config}))
  .sort((a,b) => b.expected - a.expected)
  .map((r,i) => ({rank:i+1, ...r}));
console.log(`unitTier rows=${unitTier.length}`);

// ---- Tier Pilot: derived from weapon-row winners ----
const pilotAgg = new Map();
for (const r of weaponRows) {
  let a = pilotAgg.get(r.pilotId);
  if (!a) {
    const ch = charById.get(r.pilotId);
    a = {pilotId:r.pilotId, pilotName:r.pilotName, icon:ch?.icon||"", rarity:ch?.rarity??0,
         stats:ch?.stats||null, wins:0, unitIds:new Set(), maxExpected:0, sumExpected:0, bestRow:null};
    pilotAgg.set(r.pilotId, a);
  }
  a.wins++;
  a.unitIds.add(r.unitId);
  a.sumExpected += r.expected;
  if (r.expected > a.maxExpected) { a.maxExpected = r.expected; a.bestRow = r; }
}
const pilotTier = [...pilotAgg.values()]
  .map(a => ({pilotId:a.pilotId, pilotName:a.pilotName, icon:a.icon, rarity:a.rarity, stats:a.stats,
              wins:a.wins, unitsCovered:a.unitIds.size, maxExpected:a.maxExpected,
              avgExpected: a.wins ? Math.round(a.sumExpected/a.wins) : 0,
              bestUnit:a.bestRow?.unitName||"", bestWeapon:a.bestRow?.weaponName||""}))
  .sort((a,b) => (b.wins - a.wins) || (b.maxExpected - a.maxExpected))
  .map((r,i) => ({rank:i+1, ...r}));
console.log(`pilotTier rows=${pilotTier.length}`);

// ---- Tier SSP: expected damage gain (SSP on vs SSP off) per unit-best weapon/pilot ----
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

function expectedForMode(unit, pilot, weapon, sspMode) {
  const unitStats = E.attackerUnitStats(unit, {
    limitBreak: "3", spMode: true, applyConditionalPassive: false, character: pilot,
    statBuffPercent: 0, statBuffFlat: 0, sspMode, statModifiers: [], isNpc: false, applySkills: false,
  });
  const weaponStats = E.weaponPower(weapon, WEAPON_LEVEL, true, false, 0, sspMode, unit.ssp_config);
  if (weaponStats.power === null) return null;
  const defVigorEff = E.effectiveVigor(DEF_CHAR, DEF_UNIT, "defender", {applySkills:false, spMode:true, applyConditionalPassive:false, battleAction:undefined, selectedVigor:"default"});
  const defStats = E.defenderStats({
    character: DEF_CHAR, unit: DEF_UNIT, spMode: true, limitBreak: "3", applyConditionalPassive: false,
    battleAction: undefined, statBuffPercent: 0, statBuffFlat: 0, sspMode, applySkills: false,
    attackerWeapon: weapon, weaponLevel: WEAPON_LEVEL, applyConditionalWeaponEffect: true,
    mod: null, statModifiers: [], isNpc: false, attackerSspConfig: unit.ssp_config,
    defenderVigor: defVigorEff, multiPhaseBuff: false,
  });
  const atkVigorEff = E.effectiveVigor(pilot, unit, "attacker", {applySkills:false, spMode:true, applyConditionalPassive:false, battleAction:undefined, selectedVigor:"default"});
  const terrainMult = E.terrainMultiplier(weapon, TERRAIN);
  const run = (isCritical) => E.scenarioDamage({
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
  const nc = run(false);
  if (!nc.damage) return null;
  const cr = run(true);
  const critRate = nc.critRate ?? 0;
  return Math.round((nc.damage||0) * (1 - critRate/100) + (cr.damage||0) * (critRate/100));
}

const t0 = Date.now();
const sspTier = [];
let maxOnDiff = 0;
let idx = 0;
for (const r of unitTier) {
  idx++;
  if (idx % 300 === 0) console.log(`...ssp ${idx}/${unitTier.length} elapsed=${((Date.now()-t0)/1000).toFixed(0)}s`);
  const unit = unitById.get(r.unitId);
  const pilot = charById.get(r.pilotId);
  const weapon = E.attackerWeaponsOf(unit).find(w => w.id === r.weaponId);
  if (!unit || !pilot || !weapon) continue;
  const expOn = expectedForMode(unit, pilot, weapon, true);
  const expOff = expectedForMode(unit, pilot, weapon, false);
  if (expOn === null || expOff === null) continue;
  maxOnDiff = Math.max(maxOnDiff, Math.abs(expOn - r.expected));
  const delta = expOn - expOff;
  sspTier.push({
    unitId: r.unitId, unitName: r.unitName, rarity: r.rarity, icon: r.icon,
    weaponId: r.weaponId, weaponName: r.weaponName, weaponType: r.weaponType, isMap: r.isMap,
    pilotId: r.pilotId, pilotName: r.pilotName,
    hasSsp: !!unit.ssp_config,
    expectedSspOn: expOn, expectedSspOff: expOff, delta,
    deltaPct: expOff ? Math.round(delta / expOff * 1000) / 10 : 0,
  });
}
sspTier.sort((a,b) => b.delta - a.delta);
sspTier.forEach((r,i) => r.rank = i+1);
console.log(`sspTier rows=${sspTier.length} elapsed=${((Date.now()-t0)/1000).toFixed(1)}s maxOnDiffVsTier=${maxOnDiff}`);
console.log("SSP TOP10:");
for (const r of sspTier.slice(0,10)) console.log(`#${r.rank} ${r.unitName} | ${r.weaponName} | +${r.delta} (+${r.deltaPct}%) | on ${r.expectedSspOn} off ${r.expectedSspOff} | hasSsp=${r.hasSsp}`);

writeFileSync(join(HERE, "tiers.json"), JSON.stringify({unitTier, pilotTier, sspTier}), "utf8");
console.log(`wrote tiers.json unit=${unitTier.length} pilot=${pilotTier.length} ssp=${sspTier.length}`);

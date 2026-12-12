import * as E from "./engine.js";
import { readFileSync } from "fs";

// 1) Manual calculator defaults from Soshage node46 Rl component:
// power5000 crit=false charAtk1000 unitAtk10000 targetDef1000 targetUnitDef10000 terrain100 vigor mid rates0 defending false
const manual = E.coreDamage({
  InputPower: 5000, InputCriticalType: 0, characterAtk: 1000, unitAtk: 10000,
  targetDef: 1000, targetUnitDef: 10000, terrainTypeEnum: 1, isPhysical: true,
  attackerDamageGivenCorrectionValue: 0, attackerCriticalDamageGivenCorrectionValue: 0,
  attackerDamageGivenCorrectionRate: 0, attackerCriticalDamageGivenCorrectionRate: 0,
  attackerWeaponCorrectionsGetDamageCorrectionRate: 0, attackerGetTensionDamageCorrectionRate: 0,
  targetGetDamageTakenCorrectionValue: 0, targetGetDamageTakenCorrectionRateUp: 0, targetGetDamageTakenCorrectionRateDown: 0,
  targetDamageNegationValue: 0, calcWeaponEffectResult: 0, calcMapEffectResult: 0,
  calcDefensiveCorrectionResult: 1, calcCriticalCorrectionResult: 0, terrainCorrectionResult: 100,
  attackerMobility: 120, targetMobility: 120, attackerCharacterAttack: 1000,
  targetCharacterReaction: 100, attackerCharacterReaction: 100,
  baseHitRateValue: 100, targetTraitEvasionRate: 0, attackerTraitHitRate: 0,
  isEvading: false, isSureHit: false,
});
console.log("MANUAL_DEFAULTS:", JSON.stringify(manual));

// 2) Real matchup: Todesritter (EX) HADES EX vs dummy defender, defaults (sp+ssp on, skills/conditional off, Lv5)
const RAW = new URL("./data/raw/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const details = JSON.parse(readFileSync(`${RAW}/units_detail.json`, "utf8"));
const items = Array.isArray(details) ? details : Object.values(details);
const byId = new Map(items.map(u => [u.id, u]));
const chars = JSON.parse(readFileSync(`${RAW}/characters.json`, "utf8"));
const charById = new Map(chars.map(c => [c.id, c]));
const growth = JSON.parse(readFileSync(`${RAW}/supporter_growth.json`, "utf8"));

const unit = byId.get(1029000750);
const weapons = E.attackerWeaponsOf(unit);
console.log("Todesritter weapons:", weapons.map(w => `${w.name} (type ${w.type}, atk_attr ${w.attack_attr}, wp_attr ${w.weapon_attr}, pow ${w.weapon_status?.power})`));
const weapon = weapons.find(w => w.type === 2) || weapons[0];
const pilot = charById.get(1001000100); // Amuro Ray

function dummyChar() {
  const z = {ranged:100,melee:100,defense:1000,reaction:100,awaken:100,max_ranged:500,max_melee:500,max_defense:1000,max_reaction:500,max_awaken:500,sp_ranged:100,sp_melee:100,sp_defense:1000,sp_reaction:100,sp_awaken:100,sp_max_ranged:500,sp_max_melee:500,sp_max_defense:1000,sp_max_reaction:500,sp_max_awaken:500};
  return {id:0, rarity:5, role:0, name:"Dummy Pilot", stats:z, abilities:[], skills:[], tags:[], series_set:[]};
}
function dummyUnit() {
  const st = {hp:999999,en:100,attack:0,defense:7143,mobility:600,movement:5,max_hp:999999,max_en:100,max_attack:0,max_defense:7143,max_mobility:6000,max_movement:5,sp_hp:999999,sp_en:100,sp_attack:0,sp_defense:7143,sp_mobility:600,sp_movement:5,sp_max_hp:999999,sp_max_en:100,sp_max_attack:0,sp_max_defense:7143,sp_max_mobility:6000,sp_max_movement:5};
  return {id:0, rarity:5, role:0, body_type:0, name:"Dummy", stats:st, abilities:[], skills:[], tags:[], series_set:[], mechanism:[]};
}

const res = E.calculateDamage({
  attackerUnit: unit, attackerPilot: pilot, weapon,
  defenderUnit: dummyUnit(), defenderPilot: dummyChar(),
  supporterGrowth: growth,
  terrain: "ground",
});
console.log("weaponStats:", JSON.stringify(res.weaponStats));
console.log("attackerUnitStats:", JSON.stringify(res.attackerUnitStats));
console.log("defenderStats:", JSON.stringify(res.defenderStats));
console.log("nonCrit:", JSON.stringify(res.nonCrit));
console.log("crit:", JSON.stringify(res.crit));
console.log("applied:", res.appliedEffects.length, "skipped:", res.skippedEffects.length);
console.log("applied sample:", JSON.stringify(res.appliedEffects.slice(0, 6)));
console.log("effectiveVigor:", res.nonCrit.effectiveVigor, "vigorMP:", res.nonCrit.vigorMP);

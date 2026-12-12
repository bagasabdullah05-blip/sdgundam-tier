import { readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const HERE = dirname(fileURLToPath(import.meta.url));
const RAW = join(HERE, "data", "raw");
const unitsRaw = JSON.parse(readFileSync(join(RAW, "units_detail.json"), "utf8"));
const units = Array.isArray(unitsRaw) ? unitsRaw : Object.values(unitsRaw);
const unitById = new Map(units.map(u => [u.id, u]));
const tiers = JSON.parse(readFileSync(join(HERE, "tiers.json"), "utf8"));
const unitTier = tiers.unitTier || [];
console.log(`unitTier=${unitTier.length}`);

const UTILITY_TRAIT_TYPES = new Set([3,5,13,14,17,19,39,46,51,52,62,85,86,87,94]);

function utilityPoints(u) {
  let pts = 0;
  const mechCount = (u.mechanism || []).length;
  pts += Math.min(6, mechCount * 2);
  const weapons = u.weapons || [];
  const hasMap = weapons.some(w => {
    const ws = w.weapon?.weapon_status || {};
    const a = ws.map_weapon_shooting_range, b = ws.map_weapon_effect_range;
    return (typeof a === "string" && a !== "") || (typeof b === "string" && b !== "");
  });
  if (hasMap) pts += 3;
  if (weapons.some(w => w.weapon?.type === 2)) pts += 2;
  if (u.defend) pts += 2;
  if (u.evade) pts += 2;
  const seen = new Set();
  for (const w of u.abilities || []) {
    for (const pack of [w.ability, w.ability_sp]) {
      for (const tw of pack?.traits || []) {
        const tt = tw.trait?.trait_type;
        if (UTILITY_TRAIT_TYPES.has(tt)) seen.add(tt);
      }
    }
  }
  pts += Math.min(12, seen.size);
  const terr = u.terrain || {};
  let cov = 0;
  for (const k of ["space","atmospheric","ground","surface","underwater"]) if ((terr[k] ?? 0) >= 2) cov++;
  pts += cov;
  return {pts, utilityTraitTypes: [...seen].sort((a,b)=>a-b), terrainCoverage: cov, hasMap};
}

function pctRanks(values) {
  // values: array aligned with rows; returns percentile 0..100 (higher value -> higher pct)
  const sorted = [...values].sort((a,b) => b - a);
  const rankOf = new Map();
  sorted.forEach((v,i) => { if (!rankOf.has(v)) rankOf.set(v, i); });
  const n = values.length;
  return values.map(v => n <= 1 ? 100 : Math.round((1 - rankOf.get(v) / n) * 1000) / 10);
}

const rows = unitTier.map(r => {
  const u = unitById.get(r.unitId) || {};
  const st = u.stats || {};
  const hpMax = u.rarity < 5 ? (st.sp_max_hp ?? st.max_hp ?? 0) : (st.max_hp ?? 0);
  const defMax = u.rarity < 5 ? (st.sp_max_defense ?? st.max_defense ?? 0) : (st.max_defense ?? 0);
  const mobMax = u.rarity < 5 ? (st.sp_max_mobility ?? st.max_mobility ?? 0) : (st.max_mobility ?? 0);
  const ehp = Math.round(hpMax * (1 + defMax / 5000));
  const terr = u.terrain || {};
  const terrainScore = ["space","atmospheric","ground","surface","underwater"].reduce((acc,k)=>acc+(terr[k]??0),0);
  const util = utilityPoints(u);
  return {
    ...r,
    role: u.role,
    ehp,
    mobilityMax: mobMax,
    terrainScore,
    utilityPoints: util.pts,
    utilityTraitTypes: util.utilityTraitTypes,
    terrainCoverage: util.terrainCoverage,
    hasMapWeapon: util.hasMap,
  };
});

const dmgPct = pctRanks(rows.map(r => r.expected || 0));
const survPct = pctRanks(rows.map(r => r.ehp || 0));
const utilPct = pctRanks(rows.map(r => r.utilityPoints || 0));
const mobPct = pctRanks(rows.map(r => r.mobilityMax || 0));
const terrPct = pctRanks(rows.map(r => r.terrainScore || 0));
rows.forEach((r,i) => {
  r.damagePct = dmgPct[i];
  r.survivePct = survPct[i];
  r.utilityPct = utilPct[i];
  r.mobilityPct = mobPct[i];
  r.terrainPct = terrPct[i];
  r.usefulnessScore = Math.round(0.45*dmgPct[i] + 0.20*survPct[i] + 0.15*utilPct[i] + 0.10*mobPct[i] + 0.10*terrPct[i]);
});
const usefulnessTier = [...rows].sort((a,b) => b.usefulnessScore - a.usefulnessScore || b.expected - a.expected)
  .map((r,i) => ({rank:i+1, ...r}));
const usefulnessRankByUnit = new Map(usefulnessTier.map(r => [r.unitId, r.rank]));

// per-role rank by usefulness
const byRole = new Map();
for (const r of usefulnessTier) {
  if (!byRole.has(r.role)) byRole.set(r.role, []);
  byRole.get(r.role).push(r);
}
const roleRankByUnit = new Map();
for (const [, arr] of byRole) arr.forEach((r,i) => roleRankByUnit.set(r.unitId, i+1));

const enrichedUnitTier = unitTier.map(r => {
  const full = rows.find(x => x.unitId === r.unitId);
  return {
    ...r,
    role: full?.role,
    ehp: full?.ehp, mobilityMax: full?.mobilityMax, terrainScore: full?.terrainScore,
    utilityPoints: full?.utilityPoints, usefulnessScore: full?.usefulnessScore,
    usefulnessRank: usefulnessRankByUnit.get(r.unitId),
    roleRank: roleRankByUnit.get(r.unitId),
  };
});

tiers.unitTier = enrichedUnitTier;
tiers.usefulnessTier = usefulnessTier;
writeFileSync(join(HERE, "tiers.json"), JSON.stringify(tiers), "utf8");
console.log(`wrote tiers.json usefulness=${usefulnessTier.length}`);
console.log("TOP10 USEFULNESS:");
for (const r of usefulnessTier.slice(0,10)) console.log(`#${r.rank} ${r.unitName} (role ${r.role}) score ${r.usefulnessScore} | exp ${r.expected} | ehp ${r.ehp} | util ${r.utilityPoints} | mob ${r.mobilityMax} | terr ${r.terrainScore}`);
console.log("roles:", [...byRole.entries()].map(([k,v])=>`${k}:${v.length}`).join(" "));

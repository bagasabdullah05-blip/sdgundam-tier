// SD Gundam G Generation ETERNAL damage engine.
// Ported 1:1 (logic-wise) from Soshage wiki calculator chunks:
//  - BF720UQY2: condition matcher, trait appliers, level interpolation curve
//  - CATZIyZ-2 : conditional-trait detectors
//  - DC0PA-wb2 : vigor table/lookup, crit-damage & weapon-def modifiers
//  - DGgnq1em2 : unit stats calculator (L), SSP transforms (F/I), trait collector (H/U/W)
//  - DmcMXsaz2 : character ability aggregator (p)
//  - DHxa5-D42 : supporter growth (m)
//  - DqyRWwcW  : rarity -> max level (Ia)
//  - 2UCe_jlu2 : core damage (z), hit rate (R), weapon power (A), stats (de/he), scenario (ve/Ve)
//  - node46 wrapper defaults: sp/ssp on, skills off, conditional off, weapon Lv5, vigor default, terrain ground.

export const ATTR_MAP = {1:[1],2:[2],3:[3],4:[1,2],5:[1,3],6:[2,3],7:[1,2,3]};
export const ATTACK_TYPES = {1:['ranged'],2:['melee'],3:['awaken'],4:['ranged','melee'],5:['ranged','awaken'],6:['melee','awaken'],7:['ranged','melee','awaken']};
export const STAT_INDEX = {ranged:1, melee:2, awaken:3};
export const ATTACK_INDEX_NAME = {1:'ranged',2:'melee',3:'awaken'};

// ---- BF720UQY2 ----
const CURVE = [0,102,204,306,408,510,612,714,816,918,1020,1122,1224,1326,1428,1530,1632,1734,1836,1938,2040,2142,2244,2346,2448,2550,2652,2754,2856,2958,3060,3162,3264,3366,3468,3570,3672,3774,3876,3978,4080,4181,4282,4383,4484,4585,4686,4787,4888,4989,5090,5191,5292,5393,5494,5595,5696,5797,5898,6000,6100,6200,6300,6400,6500,6600,6700,6800,6900,7000,7100,7200,7300,7400,7500,7600,7700,7800,7900,8000,8100,8200,8300,8400,8500,8600,8700,8800,8900,9000,9100,9200,9300,9400,9500,9600,9700,9800,9900,10000];
export function interp(base, max, ref) {
  const i = Math.max(0, Math.min(ref - 1, CURVE.length - 1));
  const a = CURVE[CURVE.length - 1];
  if (a === 0) return base;
  return Math.floor(base + (max - base) * CURVE[i] / a);
}
export function applyCharTrait(obj, type, val) {
  switch (type) {
    case 1: obj.hitRate.percent += val; break;
    case 2: obj.evasionRate.percent += val; break;
    case 21: obj.ranged.percent += val; break;
    case 22: obj.ranged.flat += val; break;
    case 23: obj.melee.percent += val; break;
    case 24: obj.melee.flat += val; break;
    case 25: obj.defense.percent += val; break;
    case 26: obj.defense.flat += val; break;
    case 27: obj.reaction.percent += val; break;
    case 28: obj.reaction.flat += val; break;
    case 29: obj.awaken.percent += val; break;
    case 30: obj.awaken.flat += val; break;
  }
}
export function applyUnitTrait(obj, type, val) {
  switch (type) {
    case 31: obj.hp.percent += val; break;
    case 32: obj.hp.flat += val; break;
    case 33: obj.en.percent += val; break;
    case 34: obj.en.flat += val; break;
    case 7: obj.attack.percent += val; break;
    case 8: obj.attack.flat += val; break;
    case 9: obj.defense.percent += val; break;
    case 10: obj.defense.flat += val; break;
    case 11: obj.mobility.percent += val; break;
    case 12: obj.mobility.flat += val; break;
    case 1: obj.damageGiven.percent += val; break;
    case 70: obj.movement.flat += val; break;
    case 103: obj.awaken.floor = Math.max(obj.awaken.floor || 0, val); break;
  }
}
export const parseCsvInts = (s) => s ? s.split(',').map(x => parseInt(x.trim())).filter(x => !isNaN(x)) : [];
export const parseCsvStrs = (s) => s ? s.split(',').map(x => x.trim()).filter(Boolean) : [];
export function hasTag(tags, ids) { return tags?.some(t => ids.includes(t.tag_id ?? t.id ?? 0)) ?? false; }
export const VIGOR_ORDER = {default:0, mid:1, high:2, max:3, supercharged:4};
export function tensionAtLeast(condStr, vigor) {
  if (!vigor || vigor === 'default') return false;
  if (condStr === 'Supercharged') return VIGOR_ORDER[vigor] >= VIGOR_ORDER.supercharged;
  if (condStr === 'SuperHigh') return VIGOR_ORDER[vigor] >= VIGOR_ORDER.max;
  if (condStr === 'High') return VIGOR_ORDER[vigor] >= VIGOR_ORDER.high;
  if (condStr === 'Normal') return VIGOR_ORDER[vigor] >= VIGOR_ORDER.mid;
  return false;
}
export function weaponAttrName(attr) {
  const t = attr === void 0 ? void 0 : ATTR_MAP[attr]?.[0];
  return t === 1 ? 'Physical' : t === 2 ? 'Beam' : t === 3 ? 'Special' : '';
}
function condFail(reason) { return {matched:false, reason}; }
export function conditionMatch(cond, {unit, character, weapon, battleAction, vigor, includeCharacterConditions = true, includeWeaponAttribute = false, ignoreMissingBattleAction = false} = {}) {
  if (!cond) return {matched:true};
  const h = cond;
  if (includeCharacterConditions && character) {
    if (h.character_ids && !parseCsvInts(h.character_ids).includes(character.id)) return condFail('character-id');
    if (h.character_tags_id) { if (!hasTag(character.tags, parseCsvInts(h.character_tags_id))) return condFail('character-tag'); }
    if (h.character_series_id) { if (!(character.series_set?.some(t => parseCsvInts(h.character_series_id).includes(t.series_id)) ?? false)) return condFail('character-series'); }
  }
  if (unit) {
    if (h.unit_ids && !parseCsvInts(h.unit_ids).includes(unit.id)) return condFail('unit-id');
    if (h.unit_tags) { if (!hasTag(unit.tags, parseCsvInts(h.unit_tags))) return condFail('unit-tag'); }
    if (h.unit_role && unit.role !== parseInt(h.unit_role)) return condFail('unit-role');
    if (h.unit_series) { if (!(unit.series_set?.some(t => parseCsvInts(h.unit_series).includes(t.series_id)) ?? false)) return condFail('unit-series'); }
    if (h.unit_size && unit.body_type !== parseInt(h.unit_size)) return condFail('unit-size');
  }
  if (includeWeaponAttribute && h.weapon_attribute && weaponAttrName(weapon?.weapon_attr) !== h.weapon_attribute) return condFail('weapon-attribute');
  if (h.map_battle_action) {
    const list = parseCsvStrs(h.map_battle_action);
    if (!battleAction) return ignoreMissingBattleAction ? {matched:true} : condFail('battle-action');
    if (!list.some(x => battleAction.includes(x))) return condFail('battle-action');
  }
  return (h.tension && !parseCsvStrs(h.tension).some(x => tensionAtLeast(x, vigor))) ? condFail('vigor') : {matched:true};
}
export const conditionBool = (cond, opts) => conditionMatch(cond, opts).matched;
export function conditionIgnoreMissing({condition, unit, character, battleAction}) {
  return conditionBool(condition, {unit, character, battleAction, ignoreMissingBattleAction:true});
}
export function supporterUnitCondition({condition, unit}) {
  if (!unit) return true;
  let r = true;
  if (condition?.unit_tags) { const ids = parseCsvInts(condition.unit_tags); r = r && hasTag(unit.tags, ids); }
  if (condition?.unit_series) { const ids = parseCsvInts(condition.unit_series); r = r && (unit.series_set?.some(t => ids.includes(t.series_id)) ?? false); }
  return r;
}

// ---- CATZIyZ-2 ----
export function hasCondFields(c) {
  return !!(c && (c.tension || c.hp_rate_lte_threshold > 0 || c.hp_rate_gte_threshold > 0 || c.en_rate_lte_threshold > 0 || c.en_rate_gte_threshold > 0 || c.en_value_lte_threshold > 0 || c.en_value_gte_threshold > 0 || c.use_hp_rate_lte_threshold || c.attack_distance_gte_threshold > 0 || c.attack_distance_lte_threshold > 0 || c.turn_number > 0 || c.is_in_chance_step || c.is_in_one_on_one));
}
export function isConditionalTrait(trait) {
  return !!(trait.action_timing > 1 || hasCondFields(trait.active_condition) || hasCondFields(trait.target_condition));
}
export function cnTrait(trait) {
  const t = trait.active_condition;
  return !t || !(t.standby_terrain || t.weapon_attribute || t.weapon_attack_attribute || t.hp_type || t.hp_rate_lte_threshold > 0 || t.hp_rate_gte_threshold > 0 || t.en_rate_lte_threshold > 0 || t.en_rate_gte_threshold > 0 || t.en_value_lte_threshold > 0 || t.en_value_gte_threshold > 0 || t.use_hp_rate_lte_threshold || t.attack_distance_gte_threshold > 0 || t.attack_distance_lte_threshold > 0 || t.turn_number > 0 || t.is_in_chance_step || t.is_in_one_on_one);
}

// ---- DqyRWwcW (Ia) ----
export function maxLevelByRarity(r) {
  switch (r) { case 1: return 60; case 2: return 70; case 3: return 80; case 4: return 90; case 5: return 100; default: return 100; }
}

// ---- DC0PA-wb2 ----
export function weaponGrowth(w) { return w?.weapon_status?.growth ?? w?.growth; }
export function critDamageFromAbilities(abilities, weapon, applyConditional = true) {
  let r = 0;
  if (abilities) {
    for (const a of abilities) {
      if (a.ability?.traits) for (const e of a.ability.traits) {
        if (e.trait && e.trait.trait_type === 39 && (applyConditional || !isConditionalTrait(e.trait))) r += e.trait.trait_value;
      }
    }
  }
  const g = weaponGrowth(weapon);
  const o = g?.traits ?? g?.wtc;
  if (o) for (const e of o) {
    const t = e.trait;
    if (t && (t.weapon_trait_type === 39 || t.trait_type === 39)) r += t.target_value ?? t.trait_value ?? 0;
  }
  return r;
}
function sspReleases(sspConfig) {
  if (!sspConfig) return [];
  return [...(sspConfig.initial_release ? [sspConfig.initial_release] : []), ...(sspConfig.cores?.flatMap(c => c.releases || []) || [])];
}
export function weaponDefModifiers(weapon, level, sspMode = false, sspConfig) {
  const out = {unitDefPercent:0, unitDefFlat:0, charDefPercent:0, charDefFlat:0};
  const g = weaponGrowth(weapon);
  const list = [...(g?.traits ?? g?.wtc ?? [])];
  if (sspMode && sspConfig) {
    for (const rel of sspReleases(sspConfig)) {
      if (rel.weapon_effect && rel.weapon_effect.target_weapon_id === weapon.id && rel.weapon_effect.weapon_trait) {
        list.push({current_weapon_level: level, level, trait: rel.weapon_effect.weapon_trait});
      }
    }
  }
  for (const e of list) {
    if ((e.current_weapon_level ?? e.level) === level && e.trait) {
      const t = e.trait;
      if (t.weapon_trait_type === 3 || t.trait_type === 3) {
        const inner = t.trait ?? t;
        switch (inner.trait_type) {
          case 9: out.unitDefPercent += inner.trait_value ?? 0; break;
          case 10: out.unitDefFlat += inner.trait_value ?? 0; break;
          case 25: out.charDefPercent += inner.trait_value ?? 0; break;
          case 26: out.charDefFlat += inner.trait_value ?? 0; break;
        }
      }
    }
  }
  return out;
}
export const VIGOR_TABLE = [
  {value:'default', tensionRate:0, criticalCorrection:10},
  {value:'mid', tensionRate:0, criticalCorrection:10},
  {value:'high', tensionRate:10, criticalCorrection:20},
  {value:'max', tensionRate:20, criticalCorrection:20},
  {value:'supercharged', tensionRate:30, criticalCorrection:30},
];
export function mpToVigor(mp) { return mp >= 12 ? 'supercharged' : mp >= 8 ? 'max' : mp >= 4 ? 'high' : 'mid'; }
export function vigorLookup(vigor, isCrit) {
  const n = VIGOR_TABLE.find(t => t.value === vigor) ?? VIGOR_TABLE[0];
  return {tensionRate: n.tensionRate, criticalCorrection: isCrit ? n.criticalCorrection : 0};
}

// ---- DHxa5-D42 ----
export function supporterGrowthValue(value, level, lbStep, growthTable) {
  const row = (growthTable || []).find(e => e.level === level && e.limit_break === lbStep)
    || (growthTable || []).find(e => e.level === level && e.limit_break === 0)
    || (growthTable || [])[0] || {correction_rate: 1000};
  return Math.floor(value * (row.correction_rate / 10000));
}

// ---- DGgnq1em2 ----
export function sspAbilitiesTransform(abilities, sspConfig) {
  const list = (abilities || []).map(e => ({...e}));
  if (!sspConfig) return list;
  const releases = sspReleases(sspConfig);
  for (const rel of releases) {
    if (rel.ability_change?.ability) {
      const ch = rel.ability_change;
      if (ch.before_ability_id === 0) {
        list.push({unit_id:0, ability_id: ch.after_ability_id, ability: ch.ability, isSsp:true});
      } else {
        const idx = list.findIndex(e => e.ability_id === ch.before_ability_id);
        if (idx !== -1) list[idx] = {...list[idx], ability_id: ch.after_ability_id, ability: ch.ability, isSsp:true};
      }
    }
  }
  const sspAbilities = sspConfig.abilities;
  if (Array.isArray(sspAbilities)) {
    for (const entry of sspAbilities) {
      const idx = list.findIndex(t => {
        if (entry.before_ability_id) return t.ability_id === entry.before_ability_id;
        if (t.ability && entry.ability) {
          const n1 = t.ability.detail?.name?.replace(/ LV \d+$/, '');
          const n2 = entry.ability.detail?.name?.replace(/ LV \d+$/, '');
          return n1 && n2 && n1 === n2;
        }
        return false;
      });
      if (idx === -1) list.push({...entry, isSsp:true});
      else list[idx] = {...entry, isSsp:true};
    }
  }
  return list;
}
export function sspStatsTransform(unit) {
  if (!unit?.stats) return undefined;
  const t = {...unit.stats};
  for (const rel of sspReleases(unit.ssp_config)) {
    const su = rel.status_up;
    if (!su) continue;
    switch (su.unit_status_type_index) {
      case 1: t.ssp_hp = (t.ssp_hp ?? 0) + su.effect_value; t.ssp_max_hp = (t.ssp_max_hp ?? 0) + su.effect_value; break;
      case 2: t.ssp_en = (t.ssp_en ?? 0) + su.effect_value; t.ssp_max_en = (t.ssp_max_en ?? 0) + su.effect_value; break;
      case 3: t.ssp_attack = (t.ssp_attack ?? 0) + su.effect_value; t.ssp_max_attack = (t.ssp_max_attack ?? 0) + su.effect_value; break;
      case 4: t.ssp_defense = (t.ssp_defense ?? 0) + su.effect_value; t.ssp_max_defense = (t.ssp_max_defense ?? 0) + su.effect_value; break;
      case 5: t.ssp_mobility = (t.ssp_mobility ?? 0) + su.effect_value; t.ssp_max_mobility = (t.ssp_max_mobility ?? 0) + su.effect_value; break;
    }
  }
  return t;
}
const TENSION_ORDER_DG = {None:0, Timid:1, Normal:2, High:3, SuperHigh:4, Supercharged:5};
export function tensionMaxValue(str) {
  if (!str) return TENSION_ORDER_DG.None;
  let n = TENSION_ORDER_DG.None;
  for (const part of str.split(',').map(x => x.trim())) {
    let v = TENSION_ORDER_DG.None;
    switch (part) {
      case 'Timid': v = TENSION_ORDER_DG.Timid; break;
      case 'Normal': v = TENSION_ORDER_DG.Normal; break;
      case 'High': v = TENSION_ORDER_DG.High; break;
      case 'SuperHigh': v = TENSION_ORDER_DG.SuperHigh; break;
      case 'Supercharged': v = TENSION_ORDER_DG.Supercharged; break;
    }
    if (v > n) n = v;
  }
  return n;
}
export function isBroadConditional(trait) {
  const t = trait.active_condition;
  if (!t) return isConditionalTrait(trait);
  return !!(trait.active_condition_set_id > 0 || (t.target && t.target !== 'Owner') || t.unit_tags || t.unit_role || t.unit_series || t.unit_size || t.tension || t.standby_terrain || t.weapon_attribute || t.weapon_attack_attribute || t.map_battle_action || t.hp_type > 0 || t.hp_rate_lte_threshold > 0 || t.hp_rate_gte_threshold > 0 || t.en_rate_lte_threshold > 0 || t.en_rate_gte_threshold > 0 || t.en_value_lte_threshold > 0 || t.en_value_gte_threshold > 0 || t.use_hp_rate_lte_threshold || t.attack_distance_gte_threshold > 0 || t.attack_distance_lte_threshold > 0 || t.turn_number > 0 || t.is_in_chance_step || t.is_in_one_on_one || t.unit_ids || t.character_ids || t.character_tags_id || t.character_series_id || t.tags?.length || t.series || t.character_tags?.length || t.character_series?.length || isConditionalTrait(trait));
}
function applyUnitTraitConditional(trait, agg, applyConditional, character, unit, battleAction) {
  let matched = true;
  if (!applyConditional && isBroadConditional(trait)) matched = false;
  else if (!applyConditional && trait.active_condition !== null) matched = conditionIgnoreMissing({condition: trait.active_condition, unit, character, battleAction});
  if (!matched) return;
  let val = trait.trait_value ?? 0;
  if (trait.trait_boost) {
    if (applyConditional) val *= 5;
    else if (unit && !supporterUnitCondition({condition: trait.trait_boost, unit})) val = 0;
  }
  if (trait.trait_type === 13) {
    if (applyConditional && trait.granted_trait_set) {
      for (const g of trait.granted_trait_set) {
        const gt = g.trait;
        if (gt) applyUnitTrait(agg, gt.trait_type, (gt.trait_value ?? 0) * (trait.tlimit ?? 1));
      }
    }
  } else {
    applyUnitTrait(agg, trait.trait_type, val);
  }
}
export function collectUnitTraitAgg(abilities, applyConditional, character, unit, battleAction) {
  const agg = {hp:{percent:0,flat:0}, en:{percent:0,flat:0}, attack:{percent:0,flat:0}, defense:{percent:0,flat:0}, mobility:{percent:0,flat:0}, movement:{percent:0,flat:0}, damageGiven:{percent:0,flat:0}, awaken:{floor:0}};
  if (abilities?.length) {
    for (const entry of abilities) {
      const traits = entry.ability?.traits ?? entry.traits;
      if (!traits) continue;
      const tensionTraits = [], normalTraits = [];
      for (const tw of traits) {
        const tr = tw.trait ?? tw;
        if (!tr) continue;
        if (tr.active_condition?.tension) tensionTraits.push({trait: tr, tensionValue: tensionMaxValue(tr.active_condition.tension)});
        else normalTraits.push(tr);
      }
      if (tensionTraits.length) {
        const maxV = Math.max(...tensionTraits.map(x => x.tensionValue));
        for (const {trait, tensionValue} of tensionTraits) if (tensionValue === maxV) applyUnitTraitConditional(trait, agg, applyConditional, character, unit, battleAction);
      }
      for (const tr of normalTraits) applyUnitTraitConditional(tr, agg, applyConditional, character, unit, battleAction);
    }
  }
  return agg;
}
function limitBreakMul(a) { switch (a) { case '1': return 1.2; case '2': return 1.3; case '3': return 1.4; default: return 1; } }
function sspMid(a, b) { const x = a ?? 0, y = b ?? 0; return x + Math.floor(5000 * (y - x) / 10000); }
export function calculateUnitStats({stats, abilities, level, limitBreak, rarity, spFlag, applyConditional, character, unit, sspStats, movementFlatExtra = 0, battleAction, buffPercent = 0, buffFlat = 0, defPercentExtra = 0, defFlatExtra = 0, atkPercentExtra = 0, atkFlatExtra = 0, mobPercentExtra = 0, mobFlatExtra = 0, isNpc = false, hpPercentExtra = 0, hpFlatExtra = 0}) {
  const T = {hp:0, en:0, attack:0, defense:0, mobility:0, movement:0, baseAttack:0};
  if (!stats || typeof rarity !== 'number') return T;
  const E = spFlag ? 100 : maxLevelByRarity(rarity);
  const D = Math.min(level, E);
  const O = spFlag && rarity < 5;
  const S = isNpc;
  const baseOf = (key, spKey, maxKey, spMaxKey) => S
    ? (O ? stats[spKey] : stats[key]) ?? 0
    : interp((O ? stats[spKey] : stats[key]) ?? 0, (O ? stats[spMaxKey] : stats[maxKey]) ?? 0, D);
  let kHp = baseOf('hp','sp_hp','max_hp','sp_max_hp');
  let kEn = baseOf('en','sp_en','max_en','sp_max_en');
  let kMov = S ? (O ? stats.sp_movement : stats.movement) ?? (O ? stats.sp_max_movement : stats.max_movement) ?? 0
    : interp((O ? stats.sp_movement : stats.movement) ?? (O ? stats.sp_max_movement : stats.max_movement) ?? 0, (O ? stats.sp_max_movement : stats.max_movement) ?? 0, D);
  let kAtk = baseOf('attack','sp_attack','max_attack','sp_max_attack');
  let kDef = baseOf('defense','sp_defense','max_defense','sp_max_defense');
  let kMob = baseOf('mobility','sp_mobility','max_mobility','sp_max_mobility');
  let fHp = 0, fEn = 0, fAtk = 0, fDef = 0, fMob = 0;
  if (sspStats) {
    fHp = sspMid(sspStats.ssp_hp, sspStats.ssp_max_hp);
    fEn = sspMid(sspStats.ssp_en, sspStats.ssp_max_en);
    fAtk = sspMid(sspStats.ssp_attack, sspStats.ssp_max_attack);
    fDef = sspMid(sspStats.ssp_defense, sspStats.ssp_max_defense);
    fMob = sspMid(sspStats.ssp_mobility, sspStats.ssp_max_mobility);
  }
  const U = movementFlatExtra || 0;
  let W = kHp + fHp, G = kEn + fEn, K = kAtk + fAtk, Q0 = kDef + fDef, J = kMob + fMob, Y = kMov + U;
  const X = S ? 1 : limitBreakMul(limitBreak);
  const applyLB = limitBreak !== '0' && !S;
  const Z = applyLB ? Math.floor(W * X) : W;
  const EE = applyLB ? Math.floor(G * X) : G;
  const Q = applyLB ? Math.floor(K * X) : K;
  const TE = applyLB ? Math.floor(Q0 * X) : Q0;
  const NE = applyLB ? Math.floor(J * X) : J;
  const $ = collectUnitTraitAgg(abilities, applyConditional, character, unit, battleAction);
  if (buffPercent) { $.hp.percent += buffPercent; $.en.percent += buffPercent; $.attack.percent += buffPercent; $.defense.percent += buffPercent; $.mobility.percent += buffPercent; }
  if (buffFlat) { $.hp.flat += buffFlat; $.en.flat += buffFlat; $.attack.flat += buffFlat; $.defense.flat += buffFlat; $.mobility.flat += buffFlat; }
  if (defPercentExtra) $.defense.percent += defPercentExtra;
  if (defFlatExtra) $.defense.flat += defFlatExtra;
  if (atkPercentExtra) $.attack.percent += atkPercentExtra;
  if (atkFlatExtra) $.attack.flat += atkFlatExtra;
  if (mobPercentExtra) $.mobility.percent += mobPercentExtra;
  if (mobFlatExtra) $.mobility.flat += mobFlatExtra;
  if (hpPercentExtra) $.hp.percent += hpPercentExtra;
  if (hpFlatExtra) $.hp.flat += hpFlatExtra;
  return {
    hp: Math.floor(Z * (1 + ($.hp.percent ?? 0) / 100)) + ($.hp.flat ?? 0),
    en: Math.floor(EE * (1 + ($.en.percent ?? 0) / 100)) + ($.en.flat ?? 0),
    attack: Math.floor(Q * (1 + ($.attack.percent ?? 0) / 100)) + ($.attack.flat ?? 0),
    defense: Math.floor(TE * (1 + ($.defense.percent ?? 0) / 100)) + ($.defense.flat ?? 0),
    mobility: Math.floor(NE * (1 + ($.mobility.percent ?? 0) / 100)) + ($.mobility.flat ?? 0),
    movement: Math.floor(Y * (1 + ($.movement.percent ?? 0) / 100)) + ($.movement.flat ?? 0),
    baseAttack: Q,
    damageGiven: $.damageGiven.percent,
    awakenFloor: $.awaken.floor,
  };
}

// ---- DmcMXsaz2 (character ability aggregator, export t) ----
export function characterAbilityAgg(abilities, characterStub, unitStub, battleAction, applyConditional = false, spFlag = false) {
  const u = {ranged:{percent:0,flat:0}, melee:{percent:0,flat:0}, defense:{percent:0,flat:0}, reaction:{percent:0,flat:0}, awaken:{percent:0,flat:0}, hitRate:{percent:0,flat:0}, evasionRate:{percent:0,flat:0}};
  if (abilities?.length) {
    for (const wrapper of abilities) {
      const pack = spFlag ? wrapper.ability_sp : wrapper.ability;
      if (pack?.traits) {
        for (const tw of pack.traits) {
          const trait = tw.trait;
          if (!trait) continue;
          let matched = true;
          if (!applyConditional && isConditionalTrait(trait)) matched = false;
          else if (trait.active_condition !== null) matched = conditionIgnoreMissing({condition: trait.active_condition, unit: unitStub, character: characterStub, battleAction});
          if (!matched) continue;
          let val = trait.trait_value ?? 0;
          if (trait.trait_boost) {
            if (applyConditional) val *= 5;
            else if (unitStub && !supporterUnitCondition({condition: trait.trait_boost, unit: unitStub})) val = 0;
          }
          applyCharTrait(u, trait.trait_type, val);
        }
      }
    }
  }
  return u;
}

// ---- 2UCe_jlu2 ----
const TENSION_ORDER = {None:0, Timid:1, Normal:2, High:3, SuperHigh:4, Supercharged:5};
export function tensionMaxStr(str) {
  if (!str) return TENSION_ORDER.None;
  let n = TENSION_ORDER.None;
  for (const part of str.split(',').map(x => x.trim())) {
    const v = TENSION_ORDER[part] ?? TENSION_ORDER.None;
    if (v > n) n = v;
  }
  return n;
}
const CHAR_SKILL_TRAITS = {MpBoost:4, DamageRateBoost:8, RangedRateBoost:9, MeleeRateBoost:10, AwakenRateBoost:11, DamageRateReduction:17, DamageRateReductionCount:18, PhysicalDamageRateBoost:19, BeamDamageRateBoost:20, SpecialDamageRateBoost:21, CriticalRateBoost:12};
const UNIT_SKILL_TRAITS = {DamageRateReduction:1, AttackChangeRate:2, DefenseChangeRate:3, Barrier:6};
export function unitSkillAgg(unit) {
  const t = {attack:0, defense:0, damageReduction:0, barrierHpPercent:0};
  if (!unit?.skills) return t;
  for (const wrap of unit.skills) {
    const sk = wrap.skill;
    if (sk?.traits) for (const tr of sk.traits) {
      switch (tr.trait_type_index) {
        case UNIT_SKILL_TRAITS.DamageRateReduction: t.damageReduction += tr.trait_value; break;
        case UNIT_SKILL_TRAITS.AttackChangeRate: t.attack += tr.trait_value; break;
        case UNIT_SKILL_TRAITS.DefenseChangeRate: t.defense += tr.trait_value; break;
        case UNIT_SKILL_TRAITS.Barrier: t.barrierHpPercent += tr.trait_value; break;
      }
    }
  }
  return t;
}
export function characterSkillAgg(character, isAttacker, weapon, spMode = false) {
  const i = {damageBuff:0, reductionBuff:0, statPercentBoosts:{ranged:0, melee:0, defense:0, reaction:0, awaken:0}, mpBoost:0, critRateBoost:0};
  if (!character?.skills) return i;
  const useSp = spMode && character.rarity < 5;
  for (const wrap of character.skills) {
    const sk = useSp ? wrap.skill_sp : wrap.skill;
    if (sk?.trait_set) for (const entry of sk.trait_set) {
      const tr = entry.trait;
      if (!tr) continue;
      switch (tr.trait_type) {
        case CHAR_SKILL_TRAITS.MpBoost: i.mpBoost += tr.trait_value; break;
        case CHAR_SKILL_TRAITS.DamageRateBoost: if (isAttacker) i.damageBuff += tr.trait_value; break;
        case CHAR_SKILL_TRAITS.RangedRateBoost: if (isAttacker) i.statPercentBoosts.ranged += tr.trait_value; break;
        case CHAR_SKILL_TRAITS.MeleeRateBoost: if (isAttacker) i.statPercentBoosts.melee += tr.trait_value; break;
        case CHAR_SKILL_TRAITS.AwakenRateBoost: if (isAttacker) i.statPercentBoosts.awaken += tr.trait_value; break;
        case CHAR_SKILL_TRAITS.DamageRateReduction:
        case CHAR_SKILL_TRAITS.DamageRateReductionCount: if (!isAttacker) i.reductionBuff += tr.trait_value; break;
        case CHAR_SKILL_TRAITS.PhysicalDamageRateBoost: if (isAttacker && weapon?.weapon_attr && ATTR_MAP[weapon.weapon_attr]?.includes(1)) i.damageBuff += tr.trait_value; break;
        case CHAR_SKILL_TRAITS.BeamDamageRateBoost: if (isAttacker && weapon?.weapon_attr && ATTR_MAP[weapon.weapon_attr]?.includes(2)) i.damageBuff += tr.trait_value; break;
        case CHAR_SKILL_TRAITS.SpecialDamageRateBoost: if (isAttacker && weapon?.weapon_attr && ATTR_MAP[weapon.weapon_attr]?.includes(3)) i.damageBuff += tr.trait_value; break;
        case CHAR_SKILL_TRAITS.CriticalRateBoost: if (isAttacker) i.critRateBoost += tr.trait_value; break;
      }
    }
  }
  return i;
}
function normalizeWeaponTrait(raw) {
  const t = raw?.trait ?? raw;
  if (t && typeof t.trait_type === 'number' && typeof t.trait_value === 'number') {
    return {trait_type: t.trait_type, trait_value: t.trait_value, active_condition: t.active_condition};
  }
  return null;
}
export function weaponPower(weapon, level, applyConditionalWeaponEffect = true, isNpc = false, vigorOrder = 0, sspMode = false, sspConfig = undefined) {
  const s = weapon?.weapon_status?.power ?? null;
  if (s === null) return {power:null, critBonus:0};
  const growth = weapon?.weapon_status?.growth;
  if (!growth?.stats_change) return {power:s, critBonus:0};
  const change = growth.stats_change.find(e => e.weapon_level === level);
  if (!change) return {power:s, critBonus:0};
  const corr = isNpc ? 100 : (change.power_correction_rate || 100);
  let add = weapon.weapon_status?.ssp_power_add || 0;
  const sspTraits = [];
  if (sspMode && sspConfig) {
    add = 0;
    for (const rel of sspReleases(sspConfig)) {
      if (rel.weapon_enhance && rel.weapon_enhance.target_weapon_id === weapon.id && rel.weapon_enhance.weapon_enhance_type_index === 1) add += rel.weapon_enhance.effect_value;
      if (rel.weapon_effect && rel.weapon_effect.target_weapon_id === weapon.id && rel.weapon_effect.weapon_trait?.trait) sspTraits.push(rel.weapon_effect.weapon_trait.trait);
    }
  }
  let power = Math.floor(corr / 100 * s) + add;
  let critBonus = 0;
  if (applyConditionalWeaponEffect) {
    let csum = 0;
    const process = (nt) => {
      if (!nt) return;
      const tension = nt.active_condition?.tension;
      if (tension && vigorOrder < tensionMaxStr(tension)) return;
      if ([44,45,81,82,91,92].includes(nt.trait_type)) csum += nt.trait_value;
      if (nt.trait_type === 39) critBonus += nt.trait_value;
    };
    const POWER_TYPES = [44,45,81,82,91,92];
    const process2 = (nt) => {
      if (!nt) return;
      const tension = nt.active_condition?.tension;
      if (tension && vigorOrder < tensionMaxStr(tension)) return;
      if (POWER_TYPES.includes(nt.trait_type)) csum += nt.trait_value;
      if (nt.trait_type === 39) critBonus += nt.trait_value;
    };
    void process;
    for (const e of (growth.traits || [])) {
      if ((e.current_weapon_level ?? e.level) === level && e.trait) {
        if (sspMode && sspConfig && e.trait.isSsp) continue;
        const nt = normalizeWeaponTrait(e.trait);
        if (nt) process2(nt);
      }
    }
    for (const raw of sspTraits) {
      const nt = normalizeWeaponTrait(raw) || raw;
      if (nt && typeof nt.trait_type === 'number') process2(nt);
    }
    power = Math.floor(power * (1 + csum / 100));
  }
  return {power, critBonus};
}
export function isAbsoluteHit(weapon, level) {
  const traits = weapon?.weapon_status?.growth?.traits;
  if (!traits) return false;
  return traits.some(e => e.current_weapon_level === level && e.trait?.weapon_trait_type === 5);
}
export function hitRateCalc(e) {
  const t = e.isEvading ? 0.8 : 1;
  if (e.isSureHit) return 100;
  const n = Math.ceil(e.attackerMobility / 10 - e.targetMobility / 10);
  const r = e.attackerCharacterAttack - e.targetCharacterReaction;
  const i = 1 * (120 - e.attackerMobility) / 1e4;
  const a = Math.exp(i) + 1;
  const o = 1 * (10 - e.attackerCharacterReaction) / 1e4;
  const s = Math.exp(o) + 1;
  const c = a * n / 2500;
  const l = s * r / 5e3;
  const u = -e.targetTraitEvasionRate + e.attackerTraitHitRate;
  const d = Math.floor((c + l) * 100) + u + (e.mapEffect ?? 0);
  const f = Math.floor(t * (e.baseHitRateValue + d));
  return Math.max(10, Math.min(100, f));
}
export function coreDamage(e) {
  const M = 5000, N = 25, P = 5000, NE = 250, RE = 5000, IE = 10000, F = 30, I = 5000, AE = -4000, L = 3;
  const t = Math.max(0, e.characterAtk - e.targetDef) / P;
  const n = Math.max(0, Math.ceil(e.unitAtk / 10 - e.targetUnitDef / 10)) / M;
  const r = NE * (e.targetDef - e.characterAtk) / 1e5;
  const i = 1 / (Math.exp(r) + 1);
  const a = N * (e.targetUnitDef - e.unitAtk) / 1e5;
  const o = 1 / (Math.exp(a) + 1);
  const s = Math.ceil((t + n + i + o) * e.InputPower);
  const c = Math.ceil((e.unitAtk + 2 * e.characterAtk) / 10);
  const l = Math.ceil((e.targetUnitDef + 2 * e.targetDef) / 10);
  const u = (RE - c) * F / 1e5;
  const d = (I - l) * L / 1e5;
  const f = (IE / 100 / (Math.exp(u) + 1) + AE / 100 / (Math.exp(d) + 1)) * s;
  const p = e.calcWeaponEffectResult;
  const m = e.calcMapEffectResult;
  const h = e.terrainCorrectionResult / 100;
  const g = Math.ceil((s + p + m + f) * h);
  const crit = e.InputCriticalType !== 0;
  const v = e.attackerDamageGivenCorrectionValue;
  const y = crit ? e.attackerCriticalDamageGivenCorrectionValue : 0;
  const b = e.attackerDamageGivenCorrectionRate;
  const x = crit ? e.attackerCriticalDamageGivenCorrectionRate : 0;
  const S = e.attackerWeaponCorrectionsGetDamageCorrectionRate;
  const C = e.attackerGetTensionDamageCorrectionRate;
  const w = e.targetGetDamageTakenCorrectionValue;
  const T = e.targetGetDamageTakenCorrectionRateUp;
  const E = e.targetGetDamageTakenCorrectionRateDown;
  const D = e.targetDamageNegationValue;
  const O = e.calcDefensiveCorrectionResult;
  const k = e.calcCriticalCorrectionResult;
  const ee = b + x + S + C + T - E;
  const te = Math.ceil(ee * g / 100);
  const A = g + v + y - w + te;
  const j = A * O;
  const zPre = Math.ceil(j * ((k + 100) / 100));
  const B = Math.max(0, zPre);
  return {
    BaseDamage: s, BattleDamage: g, FinalDamage: B <= D ? 0 : B,
    characterCorrection: t, unitCorrection: n, characterAdjustedValue: i, unitAdjustedValue: o,
    attackerCombinedStat: c, targetCombinedStat: l, damageCorrectionValue: f,
    totalRateModifierPercent: ee, scaledDamage: te, totalValueBonus: A, combinedDamage: j,
    preNegationDamage: zPre, clampedDamage: B, hitRate: hitRateCalc(e),
  };
}
const B13 = 13, V18 = 18;
function spCheck(character, spMode) { return spMode && character?.rarity < 5; }
function abilityTraitsOf(wrapper, character, spMode) {
  return (spCheck(character, spMode) ? wrapper?.ability_sp : wrapper?.ability)?.traits ?? [];
}
function isSuperchargedTrait(t) { return t.trait_type === B13 && t.action_timing === V18 && t.active_condition?.tension === 'Supercharged'; }
function superchargedConditionOk(trait, character, unit, vigor) {
  return vigor === 'supercharged' ? (!trait.active_condition || conditionMatch(trait.active_condition, {character, unit, vigor}).matched) : false;
}
function grantedTraits(trait) { return (trait.granted_trait_set ?? []).map(x => x.trait).filter(Boolean); }
function expandGranted(trait, depth) {
  const g = grantedTraits(trait);
  return depth === 1 ? g.filter(x => x.trait_type !== B13) : g.filter(x => x.trait_type === B13).flatMap(x => grantedTraits(x)).filter(x => x.trait_type !== B13);
}
export function exTraits(abilities, character, unit, spMode, vigor, depth) {
  if (vigor !== 'supercharged') return [];
  return (abilities ?? []).flatMap(w => abilityTraitsOf(w, character, spMode).map(x => x.trait).filter(Boolean).filter(tr => isSuperchargedTrait(tr) && superchargedConditionOk(tr, character, unit, vigor)).flatMap(tr => expandGranted(tr, depth)));
}
export function hasMultiPhaseBuff(abilities, character, spMode) {
  if (!character) return false;
  return (abilities ?? []).some(w => abilityTraitsOf(w, character, spMode).map(x => x.trait).filter(Boolean).some(tr => isSuperchargedTrait(tr) && grantedTraits(tr).some(g => g.trait_type === B13 && !!g.granted_trait_set?.length)));
}
function tagIdOf(tag) { return tag.tag_id ?? tag.id; }
export function skipConditional(trait, applyConditional) {
  return !applyConditional && isConditionalTrait(trait) && !cnTrait(trait);
}
export function defenderCondition(trait, character, unit, {battleAction, attackerWeapon, vigor, includeCharacterConditions = true, includeWeaponAttribute = false} = {}) {
  return conditionBool(trait.active_condition, {character, unit, weapon: attackerWeapon, battleAction, vigor, includeCharacterConditions, includeWeaponAttribute});
}
export function attackerCondition(trait, character, unit, battleAction) {
  return conditionBool(trait.active_condition, {character, unit, battleAction});
}
function charStubOf(k) { return k ? {id:k.id, role:k.role, tags:[], series_set:k.series_set} : undefined; }
function unitStubOf(u) { return u ? {id:u.id, role:u.role, body_type:u.body_type ?? 0, tags:u.tags, series_set:u.series_set} : undefined; }

export function defenderStats({character, unit, spMode, limitBreak, applyConditionalPassive, battleAction, statBuffPercent, statBuffFlat, sspMode = false, applySkills = false, attackerWeapon, weaponLevel, applyConditionalWeaponEffect = true, mod, statModifiers = [], isNpc = false, attackerSspConfig, defenderVigor = 'mid', multiPhaseBuff = false}) {
  const k = character, A = unit;
  const j = applySkills ? unitSkillAgg(A) : {attack:0, defense:0, damageReduction:0, barrierHpPercent:0};
  const M = (applyConditionalWeaponEffect && attackerWeapon && weaponLevel !== undefined)
    ? weaponDefModifiers(attackerWeapon, weaponLevel, sspMode, attackerSspConfig)
    : {unitDefPercent:0, unitDefFlat:0, charDefPercent:0, charDefFlat:0};
  const N = spMode && k.rarity < 5;
  const P = characterAbilityAgg(k.abilities || [], charStubOf(k), unitStubOf(A), battleAction, applyConditionalPassive, N);
  for (const t of exTraits(k.abilities, k, A, spMode, defenderVigor, multiPhaseBuff ? 2 : 1)) {
    if (t.trait_type === 25) P.defense.percent += t.trait_value;
    else if (t.trait_type === 27) P.reaction.percent += t.trait_value;
  }
  const ne = N ? 100 : maxLevelByRarity(k.rarity);
  const reDef = isNpc ? (N ? k.stats.sp_defense : k.stats.defense) : interp((N ? k.stats.sp_defense : k.stats.defense) ?? 0, (N ? k.stats.sp_max_defense : k.stats.max_defense) ?? 0, ne);
  const ieReact = isNpc ? (N ? k.stats.sp_reaction : k.stats.reaction) : interp((N ? k.stats.sp_reaction : k.stats.reaction) ?? 0, (N ? k.stats.sp_max_reaction : k.stats.max_reaction) ?? 0, ne);
  const F = {...P.defense};
  const I = {...P.reaction};
  if (applySkills) {
    const sk = characterSkillAgg(k, false, undefined, spMode);
    F.percent = F.percent + (sk.statPercentBoosts.defense || 0) + M.charDefPercent;
    F.flat += M.charDefFlat;
    I.percent = I.percent + (sk.statPercentBoosts.reaction || 0);
  } else {
    F.percent += M.charDefPercent;
    F.flat += M.charDefFlat;
  }
  const charDef = Math.floor(reDef * (1 + F.percent / 100)) + F.flat;
  const reaction = Math.floor(ieReact * (1 + I.percent / 100)) + I.flat;
  const Rmod = {hp:0, atk:0, mobility:0, def:0};
  const zFlat = {hp:0, atk:0, mobility:0, def:0};
  for (const m of (statModifiers || [])) {
    if (m.type === 'hp') Rmod.hp += m.value;
    else if (m.type === 'atk') Rmod.atk += m.value;
    else if (m.type === 'mobility') Rmod.mobility += m.value;
    else if (m.type === 'def') Rmod.def += m.value;
  }
  const B = {percent:0, flat:0};
  if (mod?.set) for (const entry of mod.set) {
    const t = entry.trait;
    if (t && (applyConditionalPassive || !isConditionalTrait(t)) && (t.trait_type === 31 || t.trait_type === 32) && defenderCondition(t, k, A, {battleAction})) {
      if (t.trait_type === 31) B.percent += t.trait_value; else B.flat += t.trait_value;
    }
  }
  const V = (spMode || sspMode) ? 100 : maxLevelByRarity(unit.rarity);
  const Hh = unit.ult ? '0' : (sspMode && unit.rarity < 5 ? '3' : limitBreak);
  const Ustats = calculateUnitStats({
    stats: unit.stats,
    abilities: (sspMode && unit.ssp_config) ? sspAbilitiesTransform(unit.abilities || [], unit.ssp_config) : (unit.abilities || []),
    level: V, limitBreak: Hh, rarity: unit.rarity, spFlag: spMode || sspMode,
    applyConditional: applyConditionalPassive,
    character: charStubOf(k), unit: unitStubOf(A),
    sspStats: undefined, movementFlatExtra: 0, battleAction,
    buffPercent: statBuffPercent, buffFlat: statBuffFlat,
    defPercentExtra: (M.unitDefPercent || 0) + Rmod.def + j.defense, defFlatExtra: (M.unitDefFlat || 0) + zFlat.def,
    atkPercentExtra: Rmod.atk + j.attack, atkFlatExtra: zFlat.atk,
    mobPercentExtra: Rmod.mobility, mobFlatExtra: zFlat.mobility,
    isNpc, hpPercentExtra: Rmod.hp + B.percent, hpFlatExtra: zFlat.hp + B.flat,
  });
  let W = Ustats.defense;
  const oe = Ustats.mobility;
  const G = {percent:0, flat:0};
  if (k.abilities) {
    for (const wrap of k.abilities) {
      if (!wrap.ability?.traits) continue;
      for (const tw of wrap.ability.traits) {
        const t = tw.trait;
        if (!t) continue;
        if (skipConditional(t, applyConditionalPassive)) continue;
        if (!defenderCondition(t, k, A, {battleAction, vigor: defenderVigor})) continue;
        if (t.trait_type === 9) G.percent += t.trait_value;
        else if (t.trait_type === 10) G.flat += t.trait_value;
      }
    }
  }
  if (mod?.set) for (const entry of mod.set) {
    const t = entry.trait;
    if (!t) continue;
    if (skipConditional(t, applyConditionalPassive)) continue;
    if (!defenderCondition(t, k, A, {battleAction, vigor: defenderVigor})) continue;
    if (t.trait_type === 9) G.percent += t.trait_value;
    else if (t.trait_type === 10) G.flat += t.trait_value;
  }
  W = Math.floor(W * (1 + G.percent / 100)) + G.flat;
  return {characterDef: charDef, unitDef: W, mobility: oe, reaction, evasionRate: P.evasionRate.percent, hp: Ustats.hp};
}
export function defenderReduction14(defChar, defUnit, weapon, isAbsolute, defMod, battleAction, applyConditional = true) {
  if (isAbsolute) return 0;
  let s = 0;
  const loop = (abilities) => {
    if (!abilities) return;
    for (const wrap of abilities) {
      if (!wrap.ability?.traits) continue;
      for (const tw of wrap.ability.traits) {
        const t = tw.trait;
        if (!t) continue;
        if (!applyConditional && isConditionalTrait(t)) continue;
        if (t.trait_type === 14 && defenderCondition(t, defChar, defUnit, {battleAction, attackerWeapon: weapon, includeCharacterConditions:false, includeWeaponAttribute:true})) s += t.trait_value;
      }
    }
  };
  loop(defChar?.abilities);
  loop(defUnit?.abilities);
  if (defMod?.set) for (const entry of defMod.set) {
    const t = entry.trait;
    if (t && (applyConditional || !isConditionalTrait(t)) && t.trait_type === 14 && defenderCondition(t, defChar, defUnit, {battleAction, attackerWeapon: weapon, includeCharacterConditions:false, includeWeaponAttribute:true})) s += t.trait_value;
  }
  return s;
}
export function vigorMP(character, unit, battleAction, spMode = false, applyConditional = true) {
  let a = 0;
  const useSp = spMode && character?.rarity < 5;
  if (character?.abilities) for (const wrap of character.abilities) {
    const pack = useSp ? wrap.ability_sp : wrap.ability;
    if (pack?.traits) for (const tw of pack.traits) {
      const t = tw.trait;
      if (t?.trait_type === 46) {
        if (!applyConditional && isConditionalTrait(t)) continue;
        if (attackerCondition(t, character, unit, battleAction)) a += t.trait_value;
      }
    }
  }
  if (unit?.abilities) for (const wrap of unit.abilities) {
    if (wrap.ability?.traits) for (const tw of wrap.ability.traits) {
      const t = tw.trait;
      if (t?.trait_type === 46) {
        if (!applyConditional && isConditionalTrait(t)) continue;
        if (attackerCondition(t, character, unit, battleAction)) a += t.trait_value;
      }
    }
  }
  return a;
}
export function attackerUnitStats(unit, {limitBreak, spMode, applyConditionalPassive, character, statBuffPercent = 0, statBuffFlat = 0, sspMode = false, statModifiers = [], isNpc = false, applySkills = false}) {
  const m = applySkills ? unitSkillAgg(unit) : {attack:0, defense:0, damageReduction:0, barrierHpPercent:0};
  const h = unit.ult ? '0' : (sspMode && unit.rarity < 5 ? '3' : limitBreak);
  const g = (spMode || sspMode) ? 100 : maxLevelByRarity(unit.rarity);
  const pct = {hp:0, atk:0, mobility:0, def:0};
  const flat = {hp:0, atk:0, mobility:0, def:0};
  for (const mod of (statModifiers || [])) {
    if (mod.type === 'hp') pct.hp += mod.value;
    else if (mod.type === 'atk') pct.atk += mod.value;
    else if (mod.type === 'mobility') pct.mobility += mod.value;
    else if (mod.type === 'def') pct.def += mod.value;
  }
  const y = calculateUnitStats({
    stats: unit.stats,
    abilities: (sspMode && unit.ssp_config) ? sspAbilitiesTransform(unit.abilities || [], unit.ssp_config) : (unit.abilities || []),
    level: g, limitBreak: h, rarity: unit.rarity, spFlag: spMode || sspMode,
    applyConditional: applyConditionalPassive,
    character: character ? charStubOf(character) : undefined,
    unit: unitStubOf(unit),
    sspStats: sspMode ? unit.ssp_config?.stats : undefined,
    movementFlatExtra: 0, battleAction: undefined,
    buffPercent: statBuffPercent, buffFlat: statBuffFlat,
    defPercentExtra: pct.def + m.defense, defFlatExtra: flat.def,
    atkPercentExtra: pct.atk + m.attack, atkFlatExtra: flat.atk,
    mobPercentExtra: pct.mobility, mobFlatExtra: flat.mobility,
    isNpc, hpPercentExtra: pct.hp, hpFlatExtra: flat.hp,
  });
  return {...y, attack: y.attack, mobility: y.mobility, defense: y.defense};
}
function emptyScenarioResult(effectiveVigor, weaponPower, extra = {}) {
  return {damage:null, stat:null, statValue:null, correctionRate:0, defenderDamageReduction:0, unitAtk:0, attackerDamageBuff:0, attackerCritDamageBuff:0, vigorTensionRate:0, targetDamageCorrectionRateUp:0, skillDamageBuff:0, skillReductionBuff:0, unitSkillBarrierPercent:0, unitSkillBarrierValue:0, skillVigorMP:0, skillStatBoosts:{}, hitRate:0, vigorMP:0, critRate:0, weaponPower, vigorCritCorrection:0, BaseDamage:0, BattleDamage:0, damageCorrectionValue:0, effectiveVigor, ...extra};
}
export function scenarioDamage({character, attackerWeapon, attackerUnit, attackerUnitStats:unitStats, weaponStats, defenderStats:defStats, defenderCharacter, defenderUnit, selectedVigor, isCritical, targetDamageCorrectionRate = 0, selectedAttributes = {physical:false, beam:false, special:false}, weaponLevel, isDefending = false, battleAction, applyConditionalPassive = true, applySkills = false, selectedMod, selectedDefenderMod, attackerStatModifiers = [], defenderStatModifiers = [], isAttackerNpc = false, terrainMultiplier = 100, spMode = false, multiPhaseBuff = false, defenderMultiPhaseBuff = false, defenderVigor = 'mid'}) {
  const weapon = attackerWeapon;
  if (weaponStats.power === null) return emptyScenarioResult(selectedVigor, null);
  let critRateBase = weapon.weapon_status?.critical_rate ?? 0;
  let sureCrit = false;
  let Latk = unitStats.attack;
  let R = 0, B = 0, V = 0;
  if (character.abilities) {
    for (const wrap of character.abilities) {
      if (!wrap.ability?.traits) continue;
      for (const tw of wrap.ability.traits) {
        const t = tw.trait;
        if (!t) continue;
        if (!((applyConditionalPassive || !isConditionalTrait(t)) && attackerCondition(t, character, attackerUnit, battleAction))) continue;
        if (t.trait_type === 17) R += t.trait_value;
        else if (t.trait_type === 7) B += t.trait_value;
        else if (t.trait_type === 8) V += t.trait_value;
        else if (t.trait_type === 62) critRateBase += t.trait_value;
        else if (t.trait_type === 94) sureCrit = true;
      }
    }
  }
  let Hmp = vigorMP(character, attackerUnit, battleAction, spMode, applyConditionalPassive);
  if (selectedMod?.set) for (const entry of selectedMod.set) {
    const t = entry.trait;
    if (!t) continue;
    if (!((applyConditionalPassive || !isConditionalTrait(t)) && attackerCondition(t, character, attackerUnit, battleAction))) continue;
    if (t.trait_type === 17) R += t.trait_value;
    else if (t.trait_type === 7) B += t.trait_value;
    else if (t.trait_type === 8) V += t.trait_value;
    else if (t.trait_type === 46) Hmp += t.trait_value;
    else if (t.trait_type === 62) critRateBase += t.trait_value;
    else if (t.trait_type === 94) sureCrit = true;
  }
  let U = 0, W = 0, oe = 0, Gbarrier = 0, se = 0, K = {};
  if (applySkills) {
    const t = characterSkillAgg(character, true, weapon, spMode);
    U = t.damageBuff; se = t.mpBoost; K = t.statPercentBoosts; critRateBase += t.critRateBoost;
    W = characterSkillAgg(defenderCharacter, false, undefined, spMode).reductionBuff;
    const r = unitSkillAgg(defenderUnit);
    W += r.damageReduction; oe = r.barrierHpPercent; Gbarrier = Math.floor(defStats.hp * oe / 100);
  }
  R += U; Hmp += se;
  const le = mpToVigor(Hmp);
  const q = selectedVigor === 'default' ? le : selectedVigor;
  const ex = exTraits(character.abilities, character, attackerUnit, spMode, q, multiPhaseBuff ? 2 : 1);
  for (const t of ex) {
    if (t.trait_type === 17) R += t.trait_value;
    else if (t.trait_type === 7) B += t.trait_value;
    else if (t.trait_type === 8) V += t.trait_value;
    else if (t.trait_type === 62) critRateBase += t.trait_value;
    else if (t.trait_type === 94) sureCrit = true;
  }
  Latk = Latk + Math.floor(unitStats.baseAttack * (B / 100)) + V;
  const critRate = sureCrit ? 100 : Math.max(0, Math.min(100, critRateBase));
  let deUp = 0;
  for (const attr of (ATTR_MAP[weapon.weapon_attr] || [])) {
    if ((attr === 1 && selectedAttributes.physical) || (attr === 2 && selectedAttributes.beam) || (attr === 3 && selectedAttributes.special)) {
      deUp += targetDamageCorrectionRate;
      for (const mod of defenderStatModifiers) {
        if ((attr === 1 && mod.type === 'phys') || (attr === 2 && mod.type === 'beam') || (attr === 3 && mod.type === 'special')) deUp -= mod.value;
      }
    }
  }
  const absHit = isAbsoluteHit(weapon, weaponLevel);
  let heRed = defenderReduction14(defenderCharacter, defenderUnit, weapon, absHit, selectedDefenderMod, isDefending ? 'SupportDefense' : undefined, applyConditionalPassive);
  for (const t of exTraits(defenderCharacter.abilities, defenderCharacter, defenderUnit, spMode, defenderVigor, defenderMultiPhaseBuff ? 2 : 1)) {
    if (t.trait_type === 14) heRed += t.trait_value;
  }
  const veRed = absHit ? 0 : heRed + W;
  const Yv = vigorLookup(q, isCritical);
  const ye = critDamageFromAbilities(attackerUnit.abilities, weapon, applyConditionalPassive);
  const be = ATTACK_TYPES[weapon.attack_attr] || [];
  if (be.length === 0) {
    return emptyScenarioResult(q, weaponStats.power, {correctionRate: R - veRed, attackerDamageBuff: R, defenderDamageReduction: veRed, unitAtk: Latk, skillDamageBuff: U, skillReductionBuff: W, skillVigorMP: se, skillStatBoosts: K, vigorMP: Hmp, critRate});
  }
  const X = spMode && character.rarity < 5;
  const xe = X ? 100 : maxLevelByRarity(character.rarity);
  const Z = characterAbilityAgg(character.abilities || [], charStubOf(character), unitStubOf(attackerUnit), undefined, applyConditionalPassive, X);
  for (const t of ex) {
    if (t.trait_type === 21) Z.ranged.percent += t.trait_value;
    else if (t.trait_type === 23) Z.melee.percent += t.trait_value;
    else if (t.trait_type === 27) Z.reaction.percent += t.trait_value;
    else if (t.trait_type === 29) Z.awaken.percent += t.trait_value;
  }
  const reactBase = isAttackerNpc ? (X ? character.stats.sp_reaction : character.stats.reaction) : interp((X ? character.stats.sp_reaction : character.stats.reaction) ?? 0, (X ? character.stats.sp_max_reaction : character.stats.max_reaction) ?? 0, xe);
  const Qreact = Math.floor(reactBase * (1 + Z.reaction.percent / 100)) + Z.reaction.flat;
  let bestDmg = 0, bestType = null, bestStatValue = null, bestHit = 0, bestFull = null;
  const shield = defenderUnit.mechanism?.some(m => m.mechanism_id === 1) || false;
  for (const type of be) {
    const r0 = isAttackerNpc ? (X ? character.stats[`sp_${type}`] : character.stats[type]) : interp((X ? character.stats[`sp_${type}`] : character.stats[type]) ?? 0, (X ? character.stats[`sp_max_${type}`] : character.stats[`max_${type}`]) ?? 0, xe);
    const pctObj = Z[type];
    const a1 = r0 * pctObj.percent / 100;
    const o1 = Math.floor(r0 + a1) + pctObj.flat;
    let dFloor = 0;
    if (type === 'awaken' && unitStats.awakenFloor) dFloor = Math.max(0, unitStats.awakenFloor - o1);
    const fskill = (applySkills && K[type]) ? K[type] : 0;
    const pskill = r0 * fskill / 100;
    const hAtk = Math.floor(r0 + a1 + pskill) + pctObj.flat + dFloor;
    const v = coreDamage({
      InputPower: weaponStats.power, InputCriticalType: isCritical ? 1 : 0,
      characterAtk: hAtk, unitAtk: Latk, targetDef: defStats.characterDef, targetUnitDef: defStats.unitDef,
      terrainTypeEnum: 1, isPhysical: true,
      attackerDamageGivenCorrectionValue: 0, attackerCriticalDamageGivenCorrectionValue: 0,
      attackerDamageGivenCorrectionRate: R, attackerCriticalDamageGivenCorrectionRate: ye + weaponStats.critBonus,
      attackerWeaponCorrectionsGetDamageCorrectionRate: 0, attackerGetTensionDamageCorrectionRate: Yv.tensionRate,
      targetGetDamageTakenCorrectionValue: 0, targetGetDamageTakenCorrectionRateUp: deUp, targetGetDamageTakenCorrectionRateDown: veRed,
      targetDamageNegationValue: 0, calcWeaponEffectResult: 0, calcMapEffectResult: 0,
      calcDefensiveCorrectionResult: isDefending ? (shield ? 0.6 : 0.8) : 1,
      calcCriticalCorrectionResult: Yv.criticalCorrection, terrainCorrectionResult: terrainMultiplier,
      attackerMobility: unitStats.mobility, targetMobility: defStats.mobility,
      attackerCharacterAttack: hAtk, targetCharacterReaction: defStats.reaction, attackerCharacterReaction: Qreact,
      baseHitRateValue: weapon.weapon_status.hit_rate || 100,
      targetTraitEvasionRate: defStats.evasionRate,
      attackerTraitHitRate: Z.hitRate.percent + attackerStatModifiers.reduce((acc, m) => acc + (m.type === 'accuracy' ? m.value : 0), 0) - defenderStatModifiers.reduce((acc, m) => acc + (m.type === 'accuracy' ? m.value : 0), 0),
      isEvading: isDefending, isSureHit: absHit,
    });
    const yDmg = Math.max(0, v.FinalDamage - Gbarrier);
    if (yDmg > bestDmg || bestFull === null) { bestDmg = yDmg; bestType = type; bestStatValue = hAtk; bestHit = v.hitRate; bestFull = v; }
  }
  const De = isCritical ? ye + weaponStats.critBonus : 0;
  return {
    damage: bestDmg > 0 ? bestDmg : null, stat: bestType ? STAT_INDEX[bestType] : null, statValue: bestStatValue,
    correctionRate: R + De + Yv.tensionRate + deUp - veRed, attackerDamageBuff: R, attackerCritDamageBuff: De,
    vigorTensionRate: Yv.tensionRate, targetDamageCorrectionRateUp: deUp, defenderDamageReduction: veRed,
    unitAtk: Latk, skillDamageBuff: U, skillReductionBuff: W, unitSkillBarrierPercent: oe, unitSkillBarrierValue: Gbarrier,
    skillVigorMP: se, skillStatBoosts: K, hitRate: bestHit, vigorMP: Hmp, critRate,
    weaponPower: weaponStats.power, vigorCritCorrection: Yv.criticalCorrection,
    BaseDamage: bestFull?.BaseDamage ?? 0, BattleDamage: bestFull?.BattleDamage ?? 0, damageCorrectionValue: bestFull?.damageCorrectionValue ?? 0,
    effectiveVigor: q,
  };
}
// ---- reporting (applied/skipped effects) ----
export function supporterConditionList(conditions, unit) {
  if (!conditions?.length) return true;
  return conditions.every(cond => {
    let n = true;
    if (cond.unit_tags) { const ids = parseCsvInts(cond.unit_tags); n = n && (unit.tags?.some(t => ids.includes(t.tag_id)) ?? false); }
    if (cond.unit_series) { const ids = parseCsvInts(cond.unit_series); n = n && (unit.series_set?.some(t => ids.includes(t.series_id)) ?? false); }
    if (cond.unit_role) n = n && (unit.role === parseInt(cond.unit_role));
    if (cond.unit_size) n = n && (unit.body_type === parseInt(cond.unit_size));
    if (cond.unit_ids) { const ids = parseCsvInts(cond.unit_ids); n = n && ids.includes(unit.id); }
    return n;
  });
}
const YE_MAP = {7:'unitAtkPercent', 8:'unitAtkFlat', 17:'damageRate', 46:'vigorMp', 62:'critRate', 94:'critRate'};
const BE_MAP = {...YE_MAP, 14:'defenseReduction', 21:'statPercent', 23:'statPercent', 27:'statPercent', 29:'statPercent', 39:'critDamageRate'};
function mkId(prefix, n, trait) { return `${prefix}:${trait.id ?? 'unknown'}:${trait.trait_type}:${n}`; }
function pushEffect(list, skipped, e) { if (e) ('field' in e ? list : skipped).push(e); }
function CeReport(trait, {id, source, sourceVariant, character, attackerUnit, battleAction, applyConditionalPassive}) {
  const field = YE_MAP[trait.trait_type];
  if (!field) return null;
  const base = {id, source, side:'attacker', sourceVariant, traitType: trait.trait_type, value: trait.trait_value};
  if (!applyConditionalPassive && isConditionalTrait(trait)) return {...base, reason:'conditional-passive-disabled'};
  const f = conditionMatch(trait.active_condition, {character, unit: attackerUnit, battleAction});
  return f.matched ? {...base, field, description: trait.desc} : {...base, reason: f.reason};
}
function weReport(trait, {id, source, sourceVariant, character, attackerUnit, battleAction, applyConditionalPassive}) {
  if (trait.trait_type !== 46) return null;
  const base = {id, source, side:'attacker', sourceVariant, traitType: trait.trait_type, value: trait.trait_value};
  if (!applyConditionalPassive && isConditionalTrait(trait)) return {...base, reason:'conditional-passive-disabled'};
  const f = conditionMatch(trait.active_condition, {character, unit: attackerUnit, battleAction});
  return f.matched ? {...base, field:'vigorMp', description: trait.desc} : {...base, reason: f.reason};
}
function TeReport(trait, {id, source, sourceVariant, defenderCharacter, defenderUnit, attackerWeapon, battleAction, applyConditionalPassive, bypassDefenderReduction}) {
  if (trait.trait_type !== 14) return null;
  const base = {id, source, side:'defender', sourceVariant, traitType: trait.trait_type, value: trait.trait_value};
  if (bypassDefenderReduction) return {...base, reason:'absolute-hit-bypassed'};
  if (!applyConditionalPassive && isConditionalTrait(trait)) return {...base, reason:'conditional-passive-disabled'};
  const f = conditionMatch(trait.active_condition, {character: defenderCharacter, unit: defenderUnit, weapon: attackerWeapon, battleAction, includeCharacterConditions:false, includeWeaponAttribute:true});
  return f.matched ? {...base, field:'defenseReduction', description: trait.desc} : {...base, reason: f.reason};
}
export function effectsAttackerChar({character, attackerUnit, battleAction, spMode = false, applyConditionalPassive = true, selectedMod}) {
  const applied = [], skipped = [];
  const useSp = spMode && character.rarity < 5;
  const variant = useSp ? 'sp' : 'base';
  let n = 0;
  for (const wrap of character.abilities ?? []) {
    const pack = useSp ? wrap.ability_sp : wrap.ability;
    for (const tw of pack?.traits ?? []) {
      const a = tw.trait;
      if (a) pushEffect(applied, skipped, CeReport(a, {id: mkId('character-ability', n++, a), source:'character-ability', sourceVariant: variant, character, attackerUnit, battleAction, applyConditionalPassive}));
    }
  }
  if (selectedMod?.set) for (const entry of selectedMod.set) {
    const a = entry.trait;
    if (a) pushEffect(applied, skipped, CeReport(a, {id: mkId('mod', n++, a), source:'mod', sourceVariant: undefined, character, attackerUnit, battleAction, applyConditionalPassive}));
  }
  return {appliedEffects: applied, skippedEffects: skipped};
}
export function effectsExTraits({character, unit, side, spMode = false, effectiveVigor = 'mid', multiPhaseBuff = false}) {
  const applied = [], skipped = [];
  let n = 0;
  for (const t of exTraits(character.abilities, character, unit, spMode, effectiveVigor, multiPhaseBuff ? 2 : 1)) {
    const field = BE_MAP[t.trait_type];
    const base = {id: mkId('ex-trait', n++, t), source:'ex-trait', side, traitType: t.trait_type, value: t.trait_value};
    if (!field) { skipped.push({...base, reason:'unsupported-trait'}); continue; }
    applied.push({...base, field, description: t.desc});
  }
  return {appliedEffects: applied, skippedEffects: skipped};
}
export function effectsVigorMp({character, attackerUnit, battleAction, spMode = false, applyConditionalPassive = true}) {
  const applied = [], skipped = [];
  const useSp = spMode && character.rarity < 5;
  let n = 0;
  for (const wrap of character.abilities ?? []) {
    const pack = useSp ? wrap.ability_sp : wrap.ability;
    for (const tw of pack?.traits ?? []) {
      const s = tw.trait;
      if (s) pushEffect(applied, skipped, weReport(s, {id: mkId('character-ability', n++, s), source:'character-ability', sourceVariant: useSp ? 'sp' : 'base', character, attackerUnit, battleAction, applyConditionalPassive}));
    }
  }
  for (const wrap of attackerUnit.abilities ?? []) for (const tw of wrap.ability?.traits ?? []) {
    const r = tw.trait;
    if (r) pushEffect(applied, skipped, weReport(r, {id: mkId('unit-ability', n++, r), source:'unit-ability', sourceVariant:'raw', character, attackerUnit, battleAction, applyConditionalPassive}));
  }
  return {appliedEffects: applied, skippedEffects: skipped};
}
export function effectsDefenderReduction({defenderCharacter, defenderUnit, attackerWeapon, bypassDefenderReduction = false, selectedMod, battleAction, applyConditionalPassive = true, spMode = false}) {
  const applied = [], skipped = [];
  const useSp = spMode && defenderCharacter.rarity < 5;
  let n = 0;
  for (const wrap of defenderCharacter.abilities ?? []) {
    const pack = useSp ? wrap.ability_sp : wrap.ability;
    for (const tw of pack?.traits ?? []) {
      const s = tw.trait;
      if (s) pushEffect(applied, skipped, TeReport(s, {id: mkId('character-ability', n++, s), source:'character-ability', sourceVariant: useSp ? 'sp' : 'base', defenderCharacter, defenderUnit, attackerWeapon, battleAction, applyConditionalPassive, bypassDefenderReduction}));
    }
  }
  for (const wrap of defenderUnit.abilities ?? []) for (const tw of wrap.ability?.traits ?? []) {
    const r = tw.trait;
    if (r) pushEffect(applied, skipped, TeReport(r, {id: mkId('unit-ability', n++, r), source:'unit-ability', sourceVariant:'raw', defenderCharacter, defenderUnit, attackerWeapon, battleAction, applyConditionalPassive, bypassDefenderReduction}));
  }
  if (selectedMod?.set) for (const entry of selectedMod.set) {
    const s = entry.trait;
    if (s) pushEffect(applied, skipped, TeReport(s, {id: mkId('mod', n++, s), source:'mod', sourceVariant: undefined, defenderCharacter, defenderUnit, attackerWeapon, battleAction, applyConditionalPassive, bypassDefenderReduction}));
  }
  return {appliedEffects: applied, skippedEffects: skipped};
}
export function supporterEffects({supporter, lbStep, unit, side, supporterGrowth}) {
  const applied = [], skipped = [];
  if (!supporter) return {appliedEffects: applied, skippedEffects: skipped};
  const lb = supporter.lb_skills.find(e => e.limit_break_step === lbStep) || supporter.lb_skills[0];
  let counter = 0;
  for (const sk of lb?.leader_skill?.skills ?? []) {
    const tv = sk.trait_content?.trait_value;
    if (!tv || tv.trait_type !== 9) continue;
    const base = {id:`supporter:${sk.supporter_leader_skill_content_set_id}:${tv.id}:${counter++}`, source:'supporter', side, traitType: tv.trait_type, value: tv.value, description: sk.desc};
    if (supporterConditionList(sk.trait_condition, unit)) applied.push({...base, field:'statPercent'});
    else skipped.push({...base, reason:'supporter-condition-unmet'});
  }
  const lvl = maxLevelByRarity(supporter.rarity);
  const hpFlat = supporterGrowthValue(supporter.max_hp_addition_value, lvl, lbStep, supporterGrowth);
  const atkFlat = supporterGrowthValue(supporter.max_attack_addition_value, lvl, lbStep, supporterGrowth);
  applied.push({id:`supporter-flat:${supporter.id}:hp:${lbStep}`, source:'supporter', side, traitType:10001, value:hpFlat, field:'statFlat', name: supporter.name, description:'Supporter HP addition'});
  applied.push({id:`supporter-flat:${supporter.id}:atk:${lbStep}`, source:'supporter', side, traitType:10002, value:atkFlat, field:'statFlat', name: supporter.name, description:'Supporter attack addition'});
  return {appliedEffects: applied, skippedEffects: skipped};
}
function skillFieldForTrait(trait, isAttacker, weapon) {
  switch (trait.trait_type) {
    case 4: return 'vigorMp';
    case 8: return isAttacker ? 'damageRate' : null;
    case 9: case 10: case 11: return isAttacker ? 'statPercent' : null;
    case 12: return isAttacker ? 'critRate' : null;
    case 17: case 18: return isAttacker ? null : 'defenseReduction';
    case 19: return isAttacker && weapon?.weapon_attr && ATTR_MAP[weapon.weapon_attr]?.includes(1) ? 'damageRate' : 'weapon-attribute';
    case 20: return isAttacker && weapon?.weapon_attr && ATTR_MAP[weapon.weapon_attr]?.includes(2) ? 'damageRate' : 'weapon-attribute';
    case 21: return isAttacker && weapon?.weapon_attr && ATTR_MAP[weapon.weapon_attr]?.includes(3) ? 'damageRate' : 'weapon-attribute';
    default: return null;
  }
}
export function effectsSkills({character, defenderCharacter, defenderUnit, attackerWeapon, spMode = false, applySkills = false}) {
  const applied = [], skipped = [];
  if (!applySkills) return {appliedEffects: applied, skippedEffects: skipped};
  let counter = 0;
  const pushSkill = (trait, side, variant) => {
    const field = skillFieldForTrait(trait, side === 'attacker', attackerWeapon);
    if (!field) return;
    const base = {id:`skill:${trait.id ?? 'unknown'}:${trait.trait_type}:${counter++}`, source:'skill', side, sourceVariant: variant, traitType: trait.trait_type, value: trait.trait_value};
    if (field === 'weapon-attribute') skipped.push({...base, reason:'weapon-attribute'});
    else applied.push({...base, field, name: trait.name, description: trait.desc});
  };
  const useSpA = spMode && character.rarity < 5;
  for (const wrap of character.skills ?? []) {
    const sk = useSpA ? wrap.skill_sp : wrap.skill;
    for (const entry of sk?.trait_set ?? []) if (entry.trait) pushSkill(entry.trait, 'attacker', useSpA ? 'sp' : 'base');
  }
  const useSpD = spMode && defenderCharacter.rarity < 5;
  for (const wrap of defenderCharacter.skills ?? []) {
    const sk = useSpD ? wrap.skill_sp : wrap.skill;
    for (const entry of sk?.trait_set ?? []) if (entry.trait) pushSkill(entry.trait, 'defender', useSpD ? 'sp' : 'base');
  }
  for (const wrap of defenderUnit.skills ?? []) for (const tr of wrap.skill?.traits ?? []) {
    const base = {id:`skill:${tr.id ?? 'unknown'}:${tr.trait_type_index}:${counter++}`, source:'skill', side:'defender', sourceVariant:'raw', traitType: tr.trait_type_index, value: tr.trait_value};
    if (tr.trait_type_index === 1) applied.push({...base, field:'defenseReduction', name: tr.name, description: tr.desc});
    else if (tr.trait_type_index === 6) applied.push({...base, field:'barrier', name: tr.name, description: tr.desc});
    else if (tr.trait_type_index === 2 || tr.trait_type_index === 3) skipped.push({...base, reason:'unsupported-trait'});
  }
  return {appliedEffects: applied, skippedEffects: skipped};
}
function weaponGrowthTraitsList(weapon) { return weapon?.weapon_status?.growth?.traits ?? weapon?.weapon_status?.wtc ?? []; }
function weaponCritPassiveEffects(weapon, startIdx) {
  const out = [];
  let n = startIdx;
  for (const entry of weaponGrowthTraitsList(weapon)) {
    const t = entry.trait;
    if (t && (t.weapon_trait_type === 39 || t.trait_type === 39)) {
      out.push({id:`weapon-crit-passive:${t.id ?? 'unknown'}:${n++}`, source:'weapon', side:'attacker', traitType:39, value: t.target_value ?? t.trait_value ?? 0, field:'critDamageRate', name: t.name, description: t.desc});
    }
  }
  return out;
}
function weaponStatsCritEffects(weapon, level, startIdx) {
  const out = [];
  if (!weapon?.weapon_status?.growth?.stats_change?.find(e => e.weapon_level === level)) return out;
  let n = startIdx;
  for (const entry of weaponGrowthTraitsList(weapon)) {
    const lvl = entry.current_weapon_level ?? entry.level;
    const raw = entry.trait;
    const o = raw?.trait ?? raw;
    if (lvl === level && o?.trait_type === 39) out.push({id:`weapon-stats-crit:${o.id ?? 'unknown'}:${n++}`, source:'weapon', side:'attacker', traitType:39, value: o.trait_value ?? 0, field:'critDamageRate', description: o.desc});
  }
  return out;
}
export function effectsCritDamage({attackerUnit, attackerWeapon, weaponLevel = 1, applyConditionalPassive = true}) {
  const applied = [], skipped = [];
  let n = 0;
  for (const wrap of attackerUnit.abilities ?? []) for (const tw of wrap.ability?.traits ?? []) {
    const t = tw.trait;
    if (!t || t.trait_type !== 39) continue;
    const base = {id: mkId('unit-ability', n++, t), source:'unit-ability', side:'attacker', sourceVariant:'raw', traitType: t.trait_type, value: t.trait_value};
    if (!applyConditionalPassive && isConditionalTrait(t)) skipped.push({...base, reason:'conditional-passive-disabled'});
    else applied.push({...base, field:'critDamageRate', description: t.desc});
  }
  const fe = weaponCritPassiveEffects(attackerWeapon, n);
  applied.push(...fe);
  n += fe.length;
  applied.push(...weaponStatsCritEffects(attackerWeapon, weaponLevel, n));
  return {appliedEffects: applied, skippedEffects: skipped};
}
function wrapResult(res, effects) {
  return {
    damage: res.damage, selectedStat: res.stat, selectedStatValue: res.statValue, hitRate: res.hitRate, critRate: res.critRate,
    effectiveVigor: res.effectiveVigor, weaponPower: res.weaponPower, vigorMP: res.vigorMP, correctionRate: res.correctionRate,
    vigorCritCorrection: res.vigorCritCorrection,
    breakdown: {
      baseDamage: res.BaseDamage, battleDamage: res.BattleDamage, damageCorrectionValue: res.damageCorrectionValue,
      unitAtk: res.unitAtk, attackerDamageBuff: res.attackerDamageBuff, attackerCritDamageBuff: res.attackerCritDamageBuff,
      vigorTensionRate: res.vigorTensionRate, targetDamageCorrectionRateUp: res.targetDamageCorrectionRateUp,
      defenderDamageReduction: res.defenderDamageReduction, skillDamageBuff: res.skillDamageBuff, skillReductionBuff: res.skillReductionBuff,
      barrierValue: res.unitSkillBarrierValue, barrierPercent: res.unitSkillBarrierPercent, skillVigorMP: res.skillVigorMP, skillStatBoosts: res.skillStatBoosts,
    },
    appliedEffects: effects.appliedEffects, skippedEffects: effects.skippedEffects, calculationVersion: 'damage-v2',
  };
}
export function flattenResult(e) {
  return {
    damage: e.damage, stat: e.selectedStat, statValue: e.selectedStatValue, correctionRate: e.correctionRate,
    attackerDamageBuff: e.breakdown.attackerDamageBuff, attackerCritDamageBuff: e.breakdown.attackerCritDamageBuff,
    vigorTensionRate: e.breakdown.vigorTensionRate, targetDamageCorrectionRateUp: e.breakdown.targetDamageCorrectionRateUp,
    defenderDamageReduction: e.breakdown.defenderDamageReduction, unitAtk: e.breakdown.unitAtk,
    skillDamageBuff: e.breakdown.skillDamageBuff, skillReductionBuff: e.breakdown.skillReductionBuff,
    unitSkillBarrierPercent: e.breakdown.barrierPercent, unitSkillBarrierValue: e.breakdown.barrierValue,
    skillVigorMP: e.breakdown.skillVigorMP, skillStatBoosts: e.breakdown.skillStatBoosts,
    hitRate: e.hitRate, vigorMP: e.vigorMP, critRate: e.critRate, weaponPower: e.weaponPower,
    vigorCritCorrection: e.vigorCritCorrection, BaseDamage: e.breakdown.baseDamage, BattleDamage: e.breakdown.battleDamage,
    damageCorrectionValue: e.breakdown.damageCorrectionValue, effectiveVigor: e.effectiveVigor,
  };
}
export function scenarioWithEffects(opts) {
  const res = scenarioDamage(opts);
  const atkEff = effectsAttackerChar({character: opts.character, attackerUnit: opts.attackerUnit, battleAction: opts.battleAction, spMode: opts.spMode, applyConditionalPassive: opts.applyConditionalPassive, selectedMod: opts.selectedMod});
  atkEff.appliedEffects = atkEff.appliedEffects.filter(e => !(e.field === 'vigorMp' && e.source !== 'mod'));
  const parts = [
    atkEff,
    effectsVigorMp({character: opts.character, attackerUnit: opts.attackerUnit, battleAction: opts.battleAction, spMode: opts.spMode, applyConditionalPassive: opts.applyConditionalPassive}),
    effectsCritDamage({attackerUnit: opts.attackerUnit, attackerWeapon: opts.attackerWeapon, weaponLevel: opts.weaponLevel, applyConditionalPassive: opts.applyConditionalPassive}),
    effectsExTraits({character: opts.character, unit: opts.attackerUnit, side:'attacker', spMode: opts.spMode, effectiveVigor: res.effectiveVigor, multiPhaseBuff: opts.multiPhaseBuff}),
    effectsSkills({character: opts.character, defenderCharacter: opts.defenderCharacter, defenderUnit: opts.defenderUnit, attackerWeapon: opts.attackerWeapon, spMode: opts.spMode, applySkills: opts.applySkills}),
    effectsDefenderReduction({defenderCharacter: opts.defenderCharacter, defenderUnit: opts.defenderUnit, attackerWeapon: opts.attackerWeapon, bypassDefenderReduction: isAbsoluteHit(opts.attackerWeapon, opts.weaponLevel), selectedMod: opts.selectedDefenderMod, battleAction: opts.isDefending ? 'SupportDefense' : undefined, applyConditionalPassive: opts.applyConditionalPassive, spMode: opts.spMode}),
    effectsExTraits({character: opts.defenderCharacter, unit: opts.defenderUnit, side:'defender', spMode: opts.spMode, effectiveVigor: opts.defenderVigor ?? 'mid', multiPhaseBuff: opts.defenderMultiPhaseBuff}),
  ];
  const merged = {
    appliedEffects: parts.flatMap(x => x.appliedEffects),
    skippedEffects: parts.flatMap(x => x.skippedEffects),
  };
  return wrapResult(res, merged);
}
// ---- node46 wrapper helpers ----
export function effectiveVigor(character, unit, side, {applySkills = false, spMode = false, applyConditionalPassive = true, battleAction, selectedVigor = 'default'}) {
  if (!character || !unit) return 'mid';
  const c = applySkills ? characterSkillAgg(character, side === 'attacker', undefined, spMode).mpBoost : 0;
  const l = mpToVigor(vigorMP(character, unit, battleAction, spMode, applyConditionalPassive) + c);
  return selectedVigor === 'default' ? l : selectedVigor;
}
export function supporterBonuses(supporter, lbStep, unit, supporterGrowth) {
  if (!supporter || !unit) return {hpFlat:0, atkFlat:0, statPercent:0};
  const lb = supporter.lb_skills.find(e => e.limit_break_step === lbStep) || supporter.lb_skills[0];
  let statPercent = 0;
  if (lb?.leader_skill) for (const sk of lb.leader_skill.skills || []) {
    const tv = sk.trait_content?.trait_value;
    if (supporterConditionList(sk.trait_condition, unit) && tv?.trait_type === 9) statPercent += tv.value;
  }
  const lvl = maxLevelByRarity(supporter.rarity);
  return {
    hpFlat: supporterGrowthValue(supporter.max_hp_addition_value, lvl, lbStep, supporterGrowth),
    atkFlat: supporterGrowthValue(supporter.max_attack_addition_value, lvl, lbStep, supporterGrowth),
    statPercent,
  };
}
export function hasSupportTrait(character, type) {
  return character?.abilities?.some(w => [w.ability, w.ability_sp].some(a => a?.traits?.some(x => x.trait?.trait_type === type))) ?? false;
}
export function terrainMultiplier(weapon, terrain) {
  if (!weapon?.capability) return 100;
  const c = weapon.capability;
  switch (terrain) {
    case 'space': return c.damage_space;
    case 'ground': return c.damage_ground;
    case 'atmospheric': return c.damage_atmospheric;
    case 'underwater': return c.damage_underwater;
    case 'surface': return c.damage_surface;
    default: return 100;
  }
}
export function isWeaponUsable(weapon, terrain) {
  if (!weapon?.capability) return true;
  const c = weapon.capability;
  switch (terrain) {
    case 'space': return c.in_space;
    case 'ground': return c.in_ground;
    case 'atmospheric': return c.in_atmospheric;
    case 'underwater': return c.in_underwater;
    case 'surface': return c.in_surface;
    default: return true;
  }
}
export function attackerWeaponsOf(unit) {
  return (unit?.weapons || []).map(e => ({...e.weapon, unit: {...e, unit}}));
}
export function defaultWeaponId(unit) {
  const t = unit?.weapons ?? [];
  const ex = t.find(e => e.weapon?.type === 2);
  if (ex) return String(ex.weapon_id);
  const best = t.filter(e => e.weapon?.type !== 3).reduce((acc, e) => (acc ? ((e.weapon?.weapon_status?.power ?? 0) > (acc.weapon?.weapon_status?.power ?? 0) ? e : acc) : e), null);
  return best ? String(best.weapon_id) : '';
}
export function calculateDamage(opts) {
  const {
    attackerUnit, attackerPilot, weapon, defenderUnit, defenderPilot,
    attackerSupporter = null, defenderSupporter = null, attackerSupporterLb = 3, defenderSupporterLb = 3,
    attackerMod = null, defenderMod = null, supporterGrowth = [],
    terrain = 'ground', weaponLevel = 5,
    spMode = true, sspMode = true, applySkills = false, applyConditionalPassive = false, applyConditionalWeaponEffect = true,
    weaponLimitBreak = '3', defenderLimitBreak = '3',
    selectedVigor = 'default', selectedDefenderVigor = 'default',
    isDefending = false, isSupportDefending = false, isSupportAttacking = false,
    manualAttackerBuffPercent = 0, manualAttackerBuffFlat = 0, manualDefenderBuffPercent = 0, manualDefenderBuffFlat = 0,
    targetDamageCorrectionRate = 0, selectedAttributes = {physical:false, beam:false, special:false},
    attackerStatModifiers = [], defenderStatModifiers = [],
  } = opts;
  if (!attackerUnit || !attackerPilot || !weapon || !defenderUnit || !defenderPilot) return null;
  if (!isWeaponUsable(weapon, terrain)) return {kind:'unusable'};
  const atkSup = supporterBonuses(attackerSupporter, attackerSupporterLb, attackerUnit, supporterGrowth);
  const defSup = supporterBonuses(defenderSupporter, defenderSupporterLb, defenderUnit, supporterGrowth);
  const unitStats = attackerUnitStats(attackerUnit, {
    limitBreak: weaponLimitBreak, spMode, applyConditionalPassive, character: attackerPilot,
    statBuffPercent: manualAttackerBuffPercent + atkSup.statPercent,
    statBuffFlat: manualAttackerBuffFlat + atkSup.atkFlat,
    sspMode, statModifiers: attackerStatModifiers, isNpc: false, applySkills,
  });
  const weaponStats = weaponPower(weapon, weaponLevel, applyConditionalWeaponEffect, false, 0, sspMode, attackerUnit.ssp_config);
  const defVigorEff = effectiveVigor(defenderPilot, defenderUnit, 'defender', {applySkills, spMode, applyConditionalPassive, battleAction: isSupportDefending ? 'SupportDefense' : undefined, selectedVigor: selectedDefenderVigor});
  const defStats = defenderStats({
    character: defenderPilot, unit: defenderUnit, spMode, limitBreak: defenderLimitBreak, applyConditionalPassive,
    battleAction: isSupportDefending ? 'SupportDefense' : undefined,
    statBuffPercent: manualDefenderBuffPercent + defSup.statPercent, statBuffFlat: manualDefenderBuffFlat,
    sspMode, applySkills, attackerWeapon: weapon, weaponLevel, applyConditionalWeaponEffect,
    mod: defenderMod, statModifiers: defenderStatModifiers, isNpc: false,
    attackerSspConfig: attackerUnit.ssp_config, defenderVigor: defVigorEff,
    multiPhaseBuff: hasMultiPhaseBuff(defenderPilot.abilities, defenderPilot, spMode),
  });
  const atkVigorEff = effectiveVigor(attackerPilot, attackerUnit, 'attacker', {applySkills, spMode, applyConditionalPassive, battleAction: isSupportAttacking ? 'SupportAttack' : undefined, selectedVigor});
  const run = (isCritical) => scenarioWithEffects({
    character: attackerPilot, attackerWeapon: weapon, attackerUnit, attackerUnitStats: unitStats, weaponStats,
    defenderStats: defStats, defenderCharacter: defenderPilot, defenderUnit,
    selectedVigor: atkVigorEff, isCritical, targetDamageCorrectionRate, selectedAttributes, weaponLevel,
    isDefending: isDefending || isSupportDefending, battleAction: isSupportAttacking ? 'SupportAttack' : undefined,
    applyConditionalPassive, applySkills, selectedMod: attackerMod, selectedDefenderMod: defenderMod,
    attackerStatModifiers, defenderStatModifiers, isAttackerNpc: false,
    terrainMultiplier: terrainMultiplier(weapon, terrain), spMode,
    multiPhaseBuff: hasMultiPhaseBuff(attackerPilot.abilities, attackerPilot, spMode),
    defenderMultiPhaseBuff: hasMultiPhaseBuff(defenderPilot.abilities, defenderPilot, spMode),
    defenderVigor: defVigorEff,
  });
  const nonCritRaw = run(false);
  const critRaw = run(true);
  const atkSupEff = supporterEffects({supporter: attackerSupporter, lbStep: attackerSupporterLb, unit: attackerUnit, side:'attacker', supporterGrowth});
  const defSupEff = supporterEffects({supporter: defenderSupporter, lbStep: defenderSupporterLb, unit: defenderUnit, side:'defender', supporterGrowth});
  return {
    kind:'computed',
    nonCrit: flattenResult(nonCritRaw),
    crit: flattenResult(critRaw),
    rawNonCrit: nonCritRaw,
    rawCrit: critRaw,
    appliedEffects: [...nonCritRaw.appliedEffects, ...atkSupEff.appliedEffects, ...defSupEff.appliedEffects],
    skippedEffects: [...nonCritRaw.skippedEffects, ...atkSupEff.skippedEffects, ...defSupEff.skippedEffects],
    effectiveVigor: atkVigorEff,
    defenderEffectiveVigor: defVigorEff,
    isDefaultVigor: selectedVigor === 'default',
    terrainMultiplier: terrainMultiplier(weapon, terrain),
    weaponStats, attackerUnitStats: unitStats, defenderStats: defStats,
    supporterBonuses: {attacker: atkSup, defender: defSup},
  };
}

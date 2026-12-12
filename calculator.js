import * as E from "./engine.js";

const $ = (id) => document.getElementById(id);
const els = {
  status: $("status"),
  atkUnit: $("atkUnit"), atkPilot: $("atkPilot"), atkWeapon: $("atkWeapon"),
  atkSupporter: $("atkSupporter"), atkSupporterLb: $("atkSupporterLb"), atkMod: $("atkMod"),
  atkUnitFilter: $("atkUnitFilter"), atkUnitImg: $("atkUnitImg"), atkUnitName: $("atkUnitName"), atkUnitMeta: $("atkUnitMeta"),
  defUnit: $("defUnit"), defPilot: $("defPilot"), defSupporter: $("defSupporter"), defSupporterLb: $("defSupporterLb"), defMod: $("defMod"),
  defUnitFilter: $("defUnitFilter"), defUnitImg: $("defUnitImg"), defUnitName: $("defUnitName"), defUnitMeta: $("defUnitMeta"),
  terrain: $("terrain"), weaponLevel: $("weaponLevel"), weaponLimitBreak: $("weaponLimitBreak"), defenderLimitBreak: $("defenderLimitBreak"),
  vigor: $("vigor"), defVigor: $("defVigor"),
  chkSp: $("chkSp"), chkSsp: $("chkSsp"), chkSkills: $("chkSkills"), chkCond: $("chkCond"), chkCondWeap: $("chkCondWeap"),
  chkDefending: $("chkDefending"), chkSupAtk: $("chkSupAtk"), chkSupDef: $("chkSupDef"),
  buffPctAtk: $("buffPctAtk"), buffFlatAtk: $("buffFlatAtk"), buffPctDef: $("buffPctDef"), buffFlatDef: $("buffFlatDef"),
  accAtk: $("accAtk"), accDef: $("accDef"), targetRate: $("targetRate"),
  attrPhys: $("attrPhys"), attrBeam: $("attrBeam"), attrSpec: $("attrSpec"),
  takenPhys: $("takenPhys"), takenBeam: $("takenBeam"), takenSpec: $("takenSpec"),
  result: $("result"), btnCalc: $("btnCalc"),
};

let DATA = null;
let unitsById = new Map(), charsById = new Map(), supById = new Map(), modsById = new Map();

function fmt(n) { return (n === null || n === undefined || Number.isNaN(n)) ? "—" : Number(n).toLocaleString("en-US"); }
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function iconUrl(icon) { return icon ? `https://img.kusoge.xyz/ggenet/thumb/thum_${icon}.webp` : ""; }
function rarityStars(r) { return "★".repeat(r || 0); }
function unitLabel(u) { return `${u.name} (${u.models || ""}) ${rarityStars(u.rarity)}`; }
function pilotLabel(c) { return `${c.name} ${rarityStars(c.rarity)}`; }
function weaponLabel(w) {
  const a = {1:"Ranged",2:"Melee",3:"Awaken",4:"Ranged+Melee",5:"Ranged+Awaken",6:"Melee+Awaken",7:"All"}[w.attack_attr] || String(w.attack_attr);
  const at = {1:"Physical",2:"Beam",3:"Special",4:"Phys+Beam",5:"Phys+Spec",6:"Beam+Spec",7:"All"}[w.weapon_attr] || String(w.weapon_attr);
  return `${w.name} — ${a}/${at} pow ${w.weapon_status?.power ?? "?"}`;
}
function defaultPilotId(unit) {
  return unit?.link?.character_id || unit?.gacha?.bonus?.character_id || 0;
}
function fillPilots(sel, preferredId) {
  sel.innerHTML = "";
  const playable = DATA.characters.filter(c => c.is_playable !== false);
  for (const c of playable) {
    const o = document.createElement("option");
    o.value = c.id; o.textContent = pilotLabel(c);
    sel.appendChild(o);
  }
  if (preferredId && charsById.has(Number(preferredId))) sel.value = String(preferredId);
}
function fillWeapons(sel, unit, keepId) {
  sel.innerHTML = "";
  const list = E.attackerWeaponsOf(unit);
  for (const w of list) {
    const o = document.createElement("option");
    o.value = w.id; o.textContent = weaponLabel(w);
    sel.appendChild(o);
  }
  const defId = keepId && list.some(w => String(w.id) === String(keepId)) ? String(keepId) : E.defaultWeaponId(unit);
  if (defId) sel.value = defId;
  return list.find(w => String(w.id) === sel.value) || list[0] || null;
}
function fillSupporters(sel) {
  sel.innerHTML = '<option value="">— tidak ada —</option>';
  for (const s of DATA.supporters) {
    const o = document.createElement("option");
    o.value = s.id; o.textContent = `${s.name} ${rarityStars(s.rarity)}`;
    sel.appendChild(o);
  }
}
function fillMods(sel) {
  sel.innerHTML = '<option value="">— tidak ada —</option>';
  for (const m of DATA.mods) {
    const o = document.createElement("option");
    o.value = m.id; o.textContent = `${m.name} (${m.rarity}★)`;
    sel.appendChild(o);
  }
}
function fillUnits(sel, filterText, preferredId) {
  const q = (filterText || "").trim().toLowerCase();
  const list = DATA.units.filter(u => !q || u.name.toLowerCase().includes(q) || (u.models || "").toLowerCase().includes(q) || String(u.id).includes(q));
  sel.innerHTML = "";
  for (const u of list) {
    const o = document.createElement("option");
    o.value = u.id; o.textContent = unitLabel(u);
    sel.appendChild(o);
  }
  if (preferredId && list.some(u => String(u.id) === String(preferredId))) sel.value = String(preferredId);
  return list;
}
function syncUnitHead(unit, imgEl, nameEl, metaEl) {
  if (!unit) { nameEl.textContent = "—"; metaEl.textContent = ""; imgEl.removeAttribute("src"); return; }
  nameEl.textContent = unit.name;
  metaEl.textContent = `${unit.models || ""} · ${rarityStars(unit.rarity)} · role ${unit.role} · schedule ${unit.schedule_id ?? ""}`;
  const url = iconUrl(unit.icon);
  if (url) imgEl.src = url; else imgEl.removeAttribute("src");
}
function num(el, def = 0) { const v = parseFloat(el.value); return Number.isFinite(v) ? v : def; }
function intVal(el, def = 0) { const v = parseInt(el.value, 10); return Number.isFinite(v) ? v : def; }
function selectedUnit(selId) { return unitsById.get(parseInt($(selId).value, 10)) || null; }
function selectedChar(selId) { return charsById.get(parseInt($(selId).value, 10)) || null; }

function onAttackerUnitChanged(keepWeapon = false) {
  const unit = selectedUnit("atkUnit");
  fillPilots(els.atkPilot, defaultPilotId(unit));
  fillWeapons(els.atkWeapon, unit, keepWeapon ? els.atkWeapon.value : null);
  syncUnitHead(unit, els.atkUnitImg, els.atkUnitName, els.atkUnitMeta);
  updateSupportToggles();
}
function onDefenderUnitChanged() {
  const unit = selectedUnit("defUnit");
  fillPilots(els.defPilot, defaultPilotId(unit));
  syncUnitHead(unit, els.defUnitImg, els.defUnitName, els.defUnitMeta);
  updateSupportToggles();
}
function updateSupportToggles() {
  const atkPilot = charsById.get(parseInt(els.atkPilot.value, 10));
  const defPilot = charsById.get(parseInt(els.defPilot.value, 10));
  els.chkSupAtk.disabled = !E.hasSupportTrait(atkPilot, 51);
  if (els.chkSupAtk.disabled) els.chkSupAtk.checked = false;
  els.chkSupDef.disabled = !E.hasSupportTrait(defPilot, 52);
  if (els.chkSupDef.disabled) els.chkSupDef.checked = false;
}

function effectsTable(list) {
  if (!list?.length) return '<p class="mut">—</p>';
  let h = '<table><tr><th>Source</th><th>Field</th><th>Value</th><th>Deskripsi</th></tr>';
  for (const e of list) {
    h += `<tr><td>${esc(e.source)}<br><span class="mut">${esc(e.side || "")} t${e.traitType}</span></td><td>${esc(e.field || e.reason || "-")}</td><td class="num">${esc(e.value ?? "")}</td><td>${esc(e.description || e.name || "")}</td></tr>`;
  }
  return h + "</table>";
}

function calculate() {
  const attackerUnit = selectedUnit("atkUnit");
  const defenderUnit = selectedUnit("defUnit");
  const attackerPilot = selectedChar("atkPilot");
  const defenderPilot = selectedChar("defPilot");
  const weapon = attackerUnit ? E.attackerWeaponsOf(attackerUnit).find(w => String(w.id) === els.atkWeapon.value) : null;
  if (!attackerUnit || !defenderUnit || !attackerPilot || !defenderPilot || !weapon) {
    els.result.innerHTML = '<span class="warn">Pilih attacker, pilot, senjata, dan defender dulu.</span>';
    return;
  }
  const defMods = [];
  const tp = num(els.takenPhys), tb = num(els.takenBeam), ts = num(els.takenSpec);
  if (tp) defMods.push({type:"phys", value:tp});
  if (tb) defMods.push({type:"beam", value:tb});
  if (ts) defMods.push({type:"special", value:ts});
  const atkMods = [];
  const accA = num(els.accAtk), accD = num(els.accDef);
  if (accA) atkMods.push({type:"accuracy", value:accA});
  if (accD) defMods.push({type:"accuracy", value:-accD});
  let res;
  try {
    res = E.calculateDamage({
      attackerUnit, attackerPilot, weapon, defenderUnit, defenderPilot,
      attackerSupporter: els.atkSupporter.value ? supById.get(parseInt(els.atkSupporter.value, 10)) : null,
      defenderSupporter: els.defSupporter.value ? supById.get(parseInt(els.defSupporter.value, 10)) : null,
      attackerSupporterLb: intVal(els.atkSupporterLb, 3), defenderSupporterLb: intVal(els.defSupporterLb, 3),
      attackerMod: els.atkMod.value ? modsById.get(parseInt(els.atkMod.value, 10)) : null,
      defenderMod: els.defMod.value ? modsById.get(parseInt(els.defMod.value, 10)) : null,
      supporterGrowth: DATA.supporterGrowth,
      terrain: els.terrain.value, weaponLevel: intVal(els.weaponLevel, 5),
      spMode: els.chkSp.checked, sspMode: els.chkSsp.checked,
      applySkills: els.chkSkills.checked, applyConditionalPassive: els.chkCond.checked,
      applyConditionalWeaponEffect: els.chkCondWeap.checked,
      weaponLimitBreak: $("weaponLimitBreak").value, defenderLimitBreak: $("defenderLimitBreak").value,
      selectedVigor: els.vigor.value, selectedDefenderVigor: els.defVigor.value,
      isDefending: els.chkDefending.checked, isSupportDefending: els.chkSupDef.checked, isSupportAttacking: els.chkSupAtk.checked,
      manualAttackerBuffPercent: num(els.buffPctAtk), manualAttackerBuffFlat: num(els.buffFlatAtk),
      manualDefenderBuffPercent: num(els.buffPctDef), manualDefenderBuffFlat: num(els.buffFlatDef),
      targetDamageCorrectionRate: num(els.targetRate),
      selectedAttributes: {physical: els.attrPhys.checked, beam: els.attrBeam.checked, special: els.attrSpec.checked},
      attackerStatModifiers: atkMods, defenderStatModifiers: defMods,
    });
  } catch (err) {
    els.result.innerHTML = `<span class="warn">Error hitung: ${esc(err.message)}</span>`;
    return;
  }
  if (!res || res.kind === "unusable") {
    els.result.innerHTML = '<span class="warn">Senjata tidak bisa dipakai di terrain ini (capability).</span>';
    return;
  }
  const nc = res.nonCrit, cr = res.crit;
  const critRate = nc.critRate ?? 0;
  const expected = (nc.damage ?? 0) * (1 - critRate/100) + (cr.damage ?? 0) * (critRate/100);
  const statName = {1:"Ranged",2:"Melee",3:"Awaken"}[nc.stat] || "-";
  els.result.innerHTML = `
    <div class="grid2">
      <div><div class="mut">Damage (non-crit)</div><div class="big">${fmt(nc.damage)}</div></div>
      <div><div class="mut">Damage (crit)</div><div class="big" style="color:var(--warn)">${fmt(cr.damage)}</div>
      <div class="mut">Expected (crit ${critRate}%): <b style="color:var(--txt)">${fmt(Math.round(expected))}</b></div></div>
    </div>
    <p class="mut" style="margin:10px 0 0">
      ${esc(attackerUnit.name)} / ${esc(attackerPilot.name)} — ${esc(weapon.name)} Lv${els.weaponLevel.value}
      vs ${esc(defenderUnit.name)} / ${esc(defenderPilot.name)} · Terrain ${esc(els.terrain.value)} (×${fmt(res.terrainMultiplier)}%)
      · Stat terpakai: ${statName} ${fmt(nc.statValue)} · Vigor efektif: ${esc(res.effectiveVigor)} (MP ${fmt(nc.vigorMP)})
    </p>
    <table style="margin-top:10px">
      <tr><td>Weapon Power (Lv${els.weaponLevel.value})</td><td class="num">${fmt(nc.weaponPower)}</td></tr>
      <tr><td>Unit ATK attacker</td><td class="num">${fmt(nc.unitAtk)}</td></tr>
      <tr><td>Stat pilot terpilih</td><td class="num">${fmt(nc.statValue)} (${statName})</td></tr>
      <tr><td>Crit Rate / Hit Rate</td><td class="num">${critRate}% / ${fmt(nc.hitRate)}%</td></tr>
      <tr><td>Correction Rate</td><td class="num">${fmt(nc.correctionRate)}% (crit: ${fmt(cr.correctionRate)}%)</td></tr>
      <tr><td>Base Damage</td><td class="num">${fmt(nc.BaseDamage)}</td></tr>
      <tr><td>Battle Damage</td><td class="num">${fmt(nc.BattleDamage)}</td></tr>
      <tr><td>Damage Correction</td><td class="num">${fmt(Math.round(nc.damageCorrectionValue))}</td></tr>
      <tr><td>Defender Char DEF / Unit DEF</td><td class="num">${fmt(res.defenderStats.characterDef)} / ${fmt(res.defenderStats.unitDef)}</td></tr>
      <tr><td>Attacker Unit Stats</td><td class="num">HP ${fmt(res.attackerUnitStats.hp)} · ATK ${fmt(res.attackerUnitStats.attack)} · DEF ${fmt(res.attackerUnitStats.defense)} · MOB ${fmt(res.attackerUnitStats.mobility)}</td></tr>
    </table>
    <h3 style="margin:14px 0 6px;font-size:13px;color:var(--acc)">Effects Terpakai (${res.appliedEffects.length})</h3>
    <div class="effects">${effectsTable(res.appliedEffects)}</div>
    <h3 style="margin:14px 0 6px;font-size:13px;color:var(--acc)">Effects Dilewati (${res.skippedEffects.length})</h3>
    <div class="effects">${effectsTable(res.skippedEffects)}</div>`;
}

async function init() {
  try {
    const resp = await fetch("./data/slim.json");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    DATA = await resp.json();
  } catch (err) {
    els.status.textContent = "Gagal memuat data/slim.json — jalankan lewat server lokal, contoh: python -m http.server di folder ini.";
    els.result.innerHTML = `<span class="warn">Gagal memuat data: ${esc(err.message)}. Jalankan server lokal dulu (jangan buka file:// langsung).</span>`;
    return;
  }
  unitsById = new Map(DATA.units.map(u => [u.id, u]));
  charsById = new Map(DATA.characters.map(c => [c.id, c]));
  supById = new Map(DATA.supporters.map(s => [s.id, s]));
  modsById = new Map(DATA.mods.map(m => [m.id, m]));
  DATA.units = [...DATA.units].sort((a,b) => (b.rarity - a.rarity) || a.name.localeCompare(b.name));
  fillUnits(els.atkUnit, "", 1029000750);
  fillUnits(els.defUnit, "", 1001000150);
  fillSupporters(els.atkSupporter); fillSupporters(els.defSupporter);
  fillMods(els.atkMod); fillMods(els.defMod);
  onAttackerUnitChanged(false);
  onDefenderUnitChanged();
  els.status.textContent = `Data siap: ${DATA.units.length} unit, ${DATA.characters.length} pilot.`;
  calculate();
}

els.atkUnitFilter.addEventListener("input", () => { fillUnits(els.atkUnit, els.atkUnitFilter.value, els.atkUnit.value); onAttackerUnitChanged(true); });
els.defUnitFilter.addEventListener("input", () => { fillUnits(els.defUnit, els.defUnitFilter.value, els.defUnit.value); onDefenderUnitChanged(); });
els.atkUnit.addEventListener("change", () => { onAttackerUnitChanged(false); calculate(); });
els.defUnit.addEventListener("change", () => { onDefenderUnitChanged(); calculate(); });
els.atkPilot.addEventListener("change", () => { updateSupportToggles(); calculate(); });
els.defPilot.addEventListener("change", () => { updateSupportToggles(); calculate(); });
els.atkWeapon.addEventListener("change", calculate);
els.btnCalc.addEventListener("click", calculate);
for (const el of document.querySelectorAll("select,input")) {
  if (["atkUnit","defUnit","atkPilot","defPilot","atkWeapon","atkUnitFilter","defUnitFilter"].includes(el.id)) continue;
  el.addEventListener("change", calculate);
}
init();

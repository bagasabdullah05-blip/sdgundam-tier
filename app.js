import * as E from "./engine.js";

const view = document.getElementById("view");
const errBox = document.getElementById("err");
const IMG = (icon) => icon ? `https://img.kusoge.xyz/ggenet/thumb/thum_${icon}.webp` : "";
const fmt = (n) => n === null || n === undefined || Number.isNaN(n) ? "—" : Number(n).toLocaleString("id-ID");
const RAR = {1:"N",2:"R",3:"SR",4:"SSR",5:"UR"};
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function imgTag(icon, cls="th") { return icon ? `<img class="${cls}" src="${IMG(icon)}" alt="" loading="lazy">` : ""; }
function stars(r) { return "★".repeat(r || 0); }
function pill(s) { return `<span class="pill">${esc(s)}</span>`; }
const ROLE_META = {
  1: {name:"Attack", aliases:["attack","attacker","serang"], svg:`<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.8 2.2l2 2-10.2 10.2-2.6.6.6-2.6z"/><path d="M10.4 10.4L3.2 17.6a2.2 2.2 0 1 0 3.1 3.1l7.2-7.2z"/></svg>`},
  2: {name:"Defend", aliases:["defend","defense","defender","durability","tank","tahan"], svg:`<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l8 2.8v6.1c0 5-3.3 9.3-8 11.1C7.3 20.2 4 15.9 4 10.9V4.8z"/></svg>`},
  3: {name:"Support", aliases:["support","supporter","dukungan"], svg:`<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1.8c2.8 2.5 4.2 5 4.2 7.7 0 1.9-.7 3.2-1.7 4.8h-5c-1-1.6-1.7-2.9-1.7-4.8 0-2.7 1.4-5.2 4.2-7.7z"/><rect x="7.8" y="15" width="8.4" height="6.5" rx="1.2"/></svg>`},
};
function roleName(role) { return ROLE_META[role]?.name || ("Role " + (role ?? "?")); }
function roleBadge(role) { const m = ROLE_META[role]; return m ? `<span class="rolebadge role${role}" title="${m.name}">${m.svg}<span>${m.name}</span></span>` : pill("Role " + (role ?? "?")); }
function roleMatchesSearch(role, q) { const m = ROLE_META[role]; return !!m && (m.name.toLowerCase().includes(q) || m.aliases.some(a=>a.includes(q) || q.includes(a))); }
function $(id) { return document.getElementById(id); }

let DATA = null, TIERS = null, DMG = null, ENEMIES = null;
let unitById = new Map(), charById = new Map(), supById = new Map(), modById = new Map();
let seriesName = new Map(), factionName = new Map();
let weaponNameById = new Map();
let usefulnessByUnit = new Map();
let EVENTS_DATA = null;

/* ===== Unit Saya: kepemilikan unit + aturan boost Grand Offensive ===== */
const OWNED_KEY = "sdgen_owned_v1";
const EVENT_RULES = {
  "240001": { title: "Grand Offensive Vol. 1", series: [10, 3000], tags: [1081, 1082], note: "Mobile Suit Gundam + SEED · One-Shot Killer + Lightning-Fast",
    rewards: ["SSR Character: Yzak Joule", "SSR Unit: Duel Gundam Assault Shroud", "SSR Supporter: Flay Allster & Archangel"] },
  "240002": { title: "Grand Offensive Vol. 2", series: [3700, 3750, 3760, 3780, 3790, 5000, 5010], tags: [1132, 1133], note: "Gundam 00 + Witch from Mercury · Shippujinrai + Tenacious",
    rewards: ["SSR Character: Lockon Stratos", "SSR Unit: Gundam Dynames", "SSR Supporter: Feldt Grace & Ptolemaios"] },
  "240003": { title: "Grand Offensive Vol. 3", series: [700, 800, 810, 820, 830, 3300, 3330, 3400], tags: [1082, 1134], note: "Z Gundam + SEED Destiny · One-Shot Killer + Heavy Hitter",
    rewards: ["SSR Character: Jerid Messa", "SSR Unit: Baund Doc", "SSR Supporter: Bask Om & Dogosse Giar"] },
};
let OWNED = new Set();
try {
  for (const x of JSON.parse(localStorage.getItem(OWNED_KEY) || "[]") || []) {
    const n = Number(x); if (Number.isFinite(n)) OWNED.add(n);
  }
} catch (e) { OWNED = new Set(); }
function saveOwned() { try { localStorage.setItem(OWNED_KEY, JSON.stringify([...OWNED])); } catch (e) {} }
function ownedEventRules(evId) { return evId && EVENT_RULES[String(evId)] ? EVENT_RULES[String(evId)] : null; }
function ownedScheduleLabel(sid) {
  const s = String(sid || "");
  if (s.length < 8) return "";
  const y = 2000 + Number(s.slice(0, 2)), m = Number(s.slice(2, 4)), d = Number(s.slice(4, 6));
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d) {
    return dt.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  }
  return "sched " + s.slice(0, 6);
}
function ownedAllEvents() {
  const live = ((EVENTS_DATA && EVENTS_DATA.events) || []).map(e => ({
    id: String(e.id),
    title: e.title || ("Event " + e.id),
    eventType: Number(e.eventType) || 0,
    scheduleId: String(e.scheduleId ?? ""),
    dateLabel: ownedScheduleLabel(e.scheduleId),
  }));
  if (live.length) return live.sort((a, b) => (Number(b.scheduleId) - Number(a.scheduleId)) || b.id.localeCompare(a.id));
  return Object.keys(EVENT_RULES).map(id => ({ id, title: EVENT_RULES[id].title, eventType: 4, scheduleId: "", dateLabel: "" }));
}
function ownedEventGroups() {
  const all = ownedAllEvents();
  const order = [
    ["Grand Offensive / Map Event", [4]],
    ["Story Event", [2, 7, 12]],
    ["Fierce Enemy Assault", [3, 11]],
    ["Generation Tower", [5]],
    ["Season / Master League", [6]],
    ["Special Stage", [8, 9]],
    ["E Simulator", [10]],
  ];
  const used = new Set();
  const groups = [];
  for (const [label, types] of order) {
    const items = all.filter(e => types.includes(e.eventType));
    if (items.length) { groups.push({ label, items }); items.forEach(e => used.add(e.id)); }
  }
  const rest = all.filter(e => !used.has(e.id));
  if (rest.length) groups.push({ label: "Lainnya", items: rest });
  return groups;
}
function ownedDerivedSeries(s) { return (parseInt(String(s.id).slice(0, 4), 10) - 1000) * 10; }
function ownedStatus(item, kind, evId) {
  const r = ownedEventRules(evId);
  if (!r) return { series: false, tag: false, both: false, any: false };
  if (kind === "ship") {
    const st = r.series.includes(ownedDerivedSeries(item));
    return { series: st, tag: false, both: false, any: st };
  }
  const ser = holderSeriesIds(item).some(id => r.series.includes(id));
  const tag = holderTagIds(item).some(id => r.tags.includes(id));
  return { series: ser, tag: tag, both: ser && tag, any: ser || tag };
}
function ownedBadges(item, kind, evId) {
  const r = ownedEventRules(evId);
  const st = ownedStatus(item, kind, evId);
  if (!r) return '<span class="mut">—</span>';
  let out = "";
  if (st.both) out += '<span class="ob ob-both">BOTH</span>';
  else if (st.any) out += '<span class="ob ob-any">BISA</span>';
  if (st.series) {
    const names = kind === "ship"
      ? [seriesName.get(ownedDerivedSeries(item)) || ("Series " + ownedDerivedSeries(item))]
      : r.series.filter(id => holderSeriesIds(item).includes(id)).map(id => seriesName.get(id) || ("Series " + id));
    out += [...new Set(names)].map(n => `<span class="ob ob-ser">${esc(n)}</span>`).join("");
  }
  if (kind === "unit") {
    out += r.tags.filter(id => holderTagIds(item).includes(id)).map(id => `<span class="ob ob-tag">${esc(factionName.get(id) || ("Tag " + id))}</span>`).join("");
  }
  return out || '<span class="mut">—</span>';
}

const TERRAIN_LABEL = {space:"Space", atmospheric:"Atmospheric", ground:"Ground", surface:"Surface", underwater:"Underwater"};
const TERRAIN_ICON = {3:"○",2:"△",1:"×"};
const ATTACK_NAMES = {1:"Ranged",2:"Melee",3:"Awaken",4:"Ranged+Melee",5:"Ranged+Awaken",6:"Melee+Awaken",7:"All"};
const ATTR_NAMES = {1:"Physical",2:"Beam",3:"Special"};
function attrNames(a) { return (E.ATTR_MAP[a] || []).map(x => ATTR_NAMES[x] || x).join("+") || String(a ?? "—"); }
function atkNames(a) { return ATTACK_NAMES[a] || String(a ?? "—"); }
function seriesLabel(unit) { return (unit.series_set || []).map(s => seriesName.get(s.series_id) || ("Series " + s.series_id)).join(", "); }
function tagNames(holder) { return (holder.tags || []).map(t => t.tag?.name || factionName.get(t.tag_id) || t.tag_id).filter(Boolean); }
function holderTagIds(holder) { return (holder?.tags || []).map(t => t.tag_id ?? t.tag?.id).filter(v => v !== undefined && v !== null); }
function holderSeriesIds(holder) { return (holder?.series_set || []).map(s => s.series_id).filter(v => v !== undefined && v !== null); }
function holderMatchesTagSeries(holder, tagId, seriesId) {
  if (tagId && !holderTagIds(holder).includes(Number(tagId))) return false;
  if (seriesId && !holderSeriesIds(holder).includes(Number(seriesId))) return false;
  return true;
}
function seriesOptions(selVal) {
  return `<option value="">Semua series</option>` + [...(DATA?.series || [])].sort((a,b)=>a.name.localeCompare(b.name)).map(s => `<option value="${s.id}" ${String(selVal)===String(s.id)?"selected":""}>${esc(s.name)}</option>`).join("");
}
function tagOptions(selVal) {
  return `<option value="">Semua tag</option>` + [...(DATA?.factions || [])].sort((a,b)=>a.name.localeCompare(b.name)).map(t => `<option value="${t.id}" ${String(selVal)===String(t.id)?"selected":""}>${esc(t.name)}</option>`).join("");
}
function rowTagSeriesAttrs(holder) {
  return `data-tagids="${holderTagIds(holder).join(",")}" data-seriesids="${holderSeriesIds(holder).join(",")}"`;
}
function rowMatchesTagSeries(tr, tagId, seriesId) {
  if (tagId && !(tr.dataset.tagids || "").split(",").includes(String(tagId))) return false;
  if (seriesId && !(tr.dataset.seriesids || "").split(",").includes(String(seriesId))) return false;
  return true;
}
function paginationState(key) {
  if (!window.__pageState) window.__pageState = {};
  if (!window.__pageState[key]) window.__pageState[key] = {page:1, size:50, sig:""};
  return window.__pageState[key];
}
function paginateList(list, key, sigObj, defaultSize = 50) {
  const st = paginationState(key);
  const sig = JSON.stringify(sigObj ?? {});
  if (st.sig !== sig) { st.sig = sig; st.page = 1; }
  if (!st.size) st.size = defaultSize;
  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / st.size));
  if (st.page > totalPages) st.page = totalPages;
  if (st.page < 1) st.page = 1;
  const start = (st.page - 1) * st.size;
  return {items: list.slice(start, start + st.size), total, totalPages, page: st.page, size: st.size, start};
}
function pagerHtml(key, info) {
  return `<div class="pager"><button type="button" class="pagerbtn" data-page-prev="${key}" ${info.page<=1?"disabled":""}>← Sebelumnya</button><span>Halaman <b>${info.page}</b> dari ${fmt(info.totalPages)} · ${fmt(info.total)} data</span><button type="button" class="pagerbtn" data-page-next="${key}" ${info.page>=info.totalPages?"disabled":""}>Berikutnya →</button><label class="pagelabel">Per halaman <select data-page-size="${key}">${[25,50,100].map(n=>`<option value="${n}" ${n===info.size?"selected":""}>${n}</option>`).join("")}</select></label></div>`;
}
function wireGlobalPagination() {
  if (window.__pagerWired) return;
  window.__pagerWired = true;
  document.addEventListener("click", (ev) => {
    const prev = ev.target.closest("[data-page-prev]"), next = ev.target.closest("[data-page-next]");
    if (!prev && !next) return;
    const btn = prev || next;
    const key = btn.dataset.pagePrev || btn.dataset.pageNext;
    paginationState(key).page += prev ? -1 : 1;
    route();
  });
  document.addEventListener("change", (ev) => {
    const sel = ev.target.closest("[data-page-size]");
    if (!sel) return;
    const st = paginationState(sel.dataset.pageSize);
    st.size = Number(sel.value) || 50;
    st.page = 1;
    route();
  });
}
function tierUnitMatches(r, state, extraOk) {
  const u = unitById.get(r.unitId);
  if (state?.tag && !holderTagIds(u).includes(Number(state.tag))) return false;
  if (state?.series && !holderSeriesIds(u).includes(Number(state.series))) return false;
  if (state?.q) {
    const hay = `${r.unitName} ${r.weaponName || ""} ${r.pilotName || ""} ${tagNames(u || {}).join(" ")} ${seriesLabel(u || {})} ${unitWeaponAttrNames(u).join(" ")} ${unitDebuffInfo(u).labels.join(" ")}`.toLowerCase();
    if (!hay.includes(state.q)) return false;
  }
  return !extraOk || extraOk(r, u);
}
function supporterDefaultUnitSearch() {
  const s = window.__teamSupId ? supById.get(Number(window.__teamSupId)) : null;
  if (!s) return null;
  const lb = parseInt(window.__teamSupLb || "3", 10) || 0;
  const lbRow = (s.lb_skills || []).find(x => x.limit_break_step === lb) || (s.lb_skills || [])[0];
  let skills = (lbRow?.leader_skill?.skills || []).filter(sk => sk.trait_content?.trait_value?.trait_type === 9);
  if (!skills.length) skills = lbRow?.leader_skill?.skills || [];
  for (const sk of skills) for (const c of sk.trait_condition || []) {
    const tIds = new Set(); parseIdList(c.unit_tags, tIds); parseIdList(c.tags, tIds);
    const sIds = new Set(); if (c.unit_series) parseIdList(c.unit_series, sIds); if (c.series?.id) sIds.add(Number(c.series.id));
    if (!tIds.size && !sIds.size) continue;
    return {supporter: s, tag: [...tIds].map(id => factionName.get(id) || ("Tag " + id))[0] || "", series: [...sIds].map(id => seriesName.get(id) || ("Series " + id))[0] || ""};
  }
  return {supporter: s, tag: "", series: ""};
}
function parseIdList(v, out) {
  if (v === null || v === undefined || v === "") return;
  if (Array.isArray(v)) { for (const x of v) parseIdList(x, out); return; }
  if (typeof v === "object") { const id = v.id ?? v.tag_id ?? v.series_id; if (id !== undefined && id !== null) out.add(Number(id)); return; }
  for (const part of String(v).split(",").map(x=>parseInt(x.trim(),10)).filter(Number.isFinite)) out.add(part);
}
function supporterTagIds(s) {
  const ids = new Set();
  for (const lb of s.lb_skills || []) for (const sk of lb.leader_skill?.skills || []) for (const c of sk.trait_condition || []) {
    parseIdList(c.unit_tags, ids);
    parseIdList(c.tags, ids);
    parseIdList(c.character_tags_id, ids);
    parseIdList(c.character_tags, ids);
  }
  return [...ids];
}
function supporterTagNames(s) { return supporterTagIds(s).map(id => factionName.get(id) || ("Tag " + id)); }
function supporterSeriesNames(s) { return supporterSeriesIds(s).map(id => seriesName.get(id) || ("Series " + id)); }
function supporterSeriesIds(s) {
  const ids = new Set();
  for (const lb of s.lb_skills || []) for (const sk of lb.leader_skill?.skills || []) for (const c of sk.trait_condition || []) {
    if (c.unit_series) for (const part of String(c.unit_series).split(",").map(x=>parseInt(x.trim(),10)).filter(Number.isFinite)) ids.add(part);
    if (c.series?.id) ids.add(c.series.id);
    else if (typeof c.series === "number") ids.add(c.series);
    if (c.series_id) ids.add(Number(c.series_id));
    parseIdList(c.character_series_id, ids);
    parseIdList(c.character_series, ids);
  }
  return [...ids];
}

function setNav(route) {
  document.querySelectorAll("#nav a[data-nav]").forEach(a => a.classList.toggle("on", a.dataset.nav === route));
}
function hosta(txt) { return `<div class="mut" style="margin-bottom:12px">${txt}</div>`; }

function route() {
  const hash = (location.hash || "#units").replace(/^#/, "");
  const [page, param] = hash.split("/");
  setNav(page);
  try {
    let r;
    if (page === "unit" && param) r = renderUnitDetail(Number(param));
    else if (page === "pilot" && param) r = renderPilotDetail(Number(param));
    else if (page === "supporter" && param) r = renderSupporterDetail(Number(param));
    else if (page === "mod" && param) r = renderModDetail(Number(param));
    else if (page === "pilots") r = renderPilots();
    else if (page === "supporters") r = renderSupporters();
    else if (page === "mods") r = renderMods();
    else if (page === "skills") r = renderSkills();
    else if (page === "abilities") r = renderAbilities();
    else if (page === "tier-damage") r = renderTierDamage();
    else if (page === "tier-unit" || page === "tier-usefulness" || page === "tier-pilot") r = renderTierDamage();
    else if (page === "tier-ssp" || page === "sp-ssp") r = renderTierSsp();
    else if (page === "team") r = renderTeam();
    else if (page === "collection") r = renderCollection();
    else if (page === "owned") r = renderOwned();
    else r = renderUnits();
    enhanceTables();
    return r;
  } catch (e) {
    view.innerHTML = `<div class="err" style="margin:0">Error render: ${esc(e.message)}</div>`;
    console.error(e);
  }
}

function statBoxes(title, rows) {
  return `<h3>${esc(title)}</h3><div class="detailgrid">${rows.map(([k,v]) => `<div class="statbox"><div class="k">${esc(k)}</div><div class="v">${esc(v ?? "—")}</div></div>`).join("")}</div>`;
}
function traitList(traits) {
  if (!traits?.length) return '<p class="mut">—</p>';
  return "<ul style='margin:4px 0 10px;padding-left:18px'>" + traits.map(t => {
    const val = t.trait_value ?? t.value ?? "";
    return `<li><b>${esc(t.name || t.desc || ("t" + (t.trait_type ?? t.trait_type_index)))}</b> <span class="mut">(${esc(val)})</span> — ${esc(t.desc || "")}</li>`;
  }).join("") + "</ul>";
}
function abilityList(abilities) {
  if (!abilities?.length) return '<p class="mut">—</p>';
  return abilities.map(w => {
    const ab = w.ability;
    if (!ab) return "";
    const name = ab.detail?.name || ("Ability " + ab.id);
    const traits = (ab.traits || []).map(x => x.trait).filter(Boolean);
    return `<div><b>${esc(name)}</b> <span class="mut">#${esc(ab.id)}</span>${traitList(traits)}</div>`;
  }).join("");
}
function weaponPowerLv5(w) {
  const ws = w.weapon_status || {};
  const change = (ws.growth?.stats_change || []).find(s => s.weapon_level === 5);
  const corr = change?.power_correction_rate || 100;
  return Math.floor(corr / 100 * (ws.power || 0)) + (ws.ssp_power_add || 0);
}
function weaponTraitsLv5(w) {
  const traits = w.weapon_status?.growth?.traits || [];
  return traits.filter(e => (e.current_weapon_level ?? e.level) === 5).map(e => e.trait).filter(Boolean);
}
function weaponDebuffs(w) {
  const items = [];
  let totalPct = 0, flat = 0;
  for (const t of weaponTraitsLv5(w)) {
    const desc = t.desc || "";
    let m;
    if ((m = desc.match(/(DEF|ATK|MOB|ACC) Down (\d+)%/i))) {
      const pct = Number(m[2]); totalPct += pct;
      items.push({label: `${m[1].toUpperCase()} Down ${pct}%`, kind: `${m[1].toUpperCase()} Down`, pct});
    } else if ((m = desc.match(/Decrease (beam|physical|special) weapon Power by (\d+)%/i))) {
      const pct = Number(m[2]); totalPct += pct;
      const cap = `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()}`;
      items.push({label: `${cap} Power Down ${pct}%`, kind: `${cap} Power Down`, pct});
    } else if ((m = desc.match(/Decrease enemy MP by (\d+)/i))) {
      flat += Number(m[1]); items.push({label: `MP Down ${m[1]}`, kind: "MP Down", flat: Number(m[1])});
    } else if ((m = desc.match(/MOV Down by (\d+)/i))) {
      flat += Number(m[1]); items.push({label: `MOV Down ${m[1]}`, kind: "MOV Down", flat: Number(m[1])});
    } else if ((m = desc.match(/(?:max range by|Max Range Down) (\d+)/i))) {
      flat += Number(m[1]); items.push({label: `Range Down ${m[1]}`, kind: "Range Down", flat: Number(m[1])});
    }
  }
  return {items, totalPct, flat, score: totalPct + flat * 10};
}
const debuffCache = new Map();
function unitDebuffInfo(unit) {
  if (!unit) return {weapon:null, score:0, totalPct:0, flat:0, labels:[]};
  if (debuffCache.has(unit.id)) return debuffCache.get(unit.id);
  let best = {weapon:null, score:0, totalPct:0, flat:0, labels:[]};
  for (const w of E.attackerWeaponsOf(unit)) {
    const d = weaponDebuffs(w);
    if (d.score > best.score) best = {weapon:w, score:d.score, totalPct:d.totalPct, flat:d.flat, labels:d.items.map(i=>i.label)};
  }
  debuffCache.set(unit.id, best);
  return best;
}
function unitWeaponAttrCodes(unit) {
  const codes = new Set();
  if (unit) for (const w of E.attackerWeaponsOf(unit)) for (const c of (E.ATTR_MAP[w.weapon_attr] || [])) codes.add(c);
  return [...codes].sort();
}
function unitWeaponAttrNames(unit) { return unitWeaponAttrCodes(unit).map(c => ATTR_NAMES[c] || c); }
const weaponDebuffCache = new Map();
function weaponDebuffsCached(w) {
  if (!w) return {items:[], totalPct:0, flat:0, score:0};
  if (w.id && weaponDebuffCache.has(w.id)) return weaponDebuffCache.get(w.id);
  const d = weaponDebuffs(w);
  if (w.id) weaponDebuffCache.set(w.id, d);
  return d;
}
function unitHasDebuffType(unit, type) {
  if (!unit || !type) return true;
  const needle = String(type).toLowerCase();
  return E.attackerWeaponsOf(unit).some(w => weaponDebuffsCached(w).items.some(i => i.label.toLowerCase().includes(needle)));
}
function modRequirement(mod) {
  if (mod?.series_id) return {type:"series", id: Number(mod.series_id), label: seriesName.get(Number(mod.series_id)) || ("Series " + mod.series_id)};
  const tids = holderTagIds(mod);
  if (tids.length) return {type:"tag", ids: tids, label: tids.map(id => factionName.get(id) || ("Tag " + id)).join(", ")};
  return {type:"bebas", label:"Semua unit"};
}
function modCompatible(unit, mod) {
  if (!unit || !mod) return false;
  const r = modRequirement(mod);
  if (r.type === "series") return holderSeriesIds(unit).includes(r.id);
  if (r.type === "tag") return holderTagIds(unit).some(id => r.ids.includes(id));
  return true;
}
function rarityOptions(selVal) {
  return `<option value="">Semua rarity</option>` + [5,4,3,2,1].map(r => `<option value="${r}" ${String(selVal)===String(r)?"selected":""}>${r}★ ${RAR[r]}</option>`).join("");
}

function renderUnits() {
  setNav("units");
  const f = window.__unitFilter || {};
  const rar = f.rarity || "";
  const role = f.role || "";
  const q = (f.q || "").toLowerCase();
  let list = DATA.units.filter(u => (!rar || String(u.rarity) === String(rar)) && (!role || String(u.role) === String(role)) && (!f.attr || unitWeaponAttrCodes(u).includes(Number(f.attr))) && (!f.sspOnly || u.ssp_config) && holderMatchesTagSeries(u, f.tag, f.series) && (!q || u.name.toLowerCase().includes(q) || (u.models||"").toLowerCase().includes(q) || String(u.id).includes(q) || roleMatchesSearch(u.role, q) || unitWeaponAttrNames(u).some(t=>t.toLowerCase().includes(q)) || unitDebuffInfo(u).labels.some(t=>t.toLowerCase().includes(q)) || tagNames(u).some(t => t.toLowerCase().includes(q)) || seriesLabel(u).toLowerCase().includes(q)));
  const sortMode = f.sort || "";
  if (sortMode === "debuff") list.sort((a,b) => (unitDebuffInfo(b).score - unitDebuffInfo(a).score) || ((usefulnessByUnit.get(b.id)?.expected ?? 0) - (usefulnessByUnit.get(a.id)?.expected ?? 0)) || a.name.localeCompare(b.name));
  else if (sortMode === "damage") list.sort((a,b) => ((usefulnessByUnit.get(b.id)?.expected ?? 0) - (usefulnessByUnit.get(a.id)?.expected ?? 0)) || a.name.localeCompare(b.name));
  else if (sortMode === "hp") list.sort((a,b) => ((b.stats?.max_hp || 0) - (a.stats?.max_hp || 0)) || a.name.localeCompare(b.name));
  else if (sortMode === "atk") list.sort((a,b) => ((b.stats?.max_attack || 0) - (a.stats?.max_attack || 0)) || a.name.localeCompare(b.name));
  else if (sortMode === "name") list.sort((a,b) => a.name.localeCompare(b.name));
  else list.sort((a,b) => (b.rarity - a.rarity) || a.name.localeCompare(b.name));
  const info = paginateList(list, "units", f, 50);
  view.innerHTML = `
    <h2>Database Unit (${list.length})</h2>
    ${hosta("Klik nama unit untuk detail (stats, senjata per level, ability, unit skill, mechanism, dan konfigurasi SSP). Saring Jenis Senjata (Physical/Beam/Special) di panel filter; gunakan dropdown <b>Urutkan</b> untuk urutan global (mis. Debuff Tertinggi), atau klik judul kolom untuk sortir halaman ini. Daftar dipecah per halaman (pagination) di bawah tabel agar ringan. Skor debuff = total % trait debuff senjata Lv5 terbaik unit + 10 per debuff flat MP/MOV/range.")}
    <div class="filters">
      <div><label>Cari</label><input type="text" id="fQ" value="${esc(f.q||"")}" placeholder="Nama / model / ID / jenis / debuff…"></div>
      <div><label>Rarity</label><select id="fRar">${rarityOptions(rar)}</select></div>
      <div><label>Kelas</label><select id="fRole"><option value="">Semua kelas</option>${[1,2,3].map(r=>`<option value="${r}" ${String(role)===String(r)?"selected":""}>${roleName(r)}</option>`).join("")}</select></div>
      <div><label>Jenis Senjata</label><select id="fAttr"><option value="">Semua jenis</option>${[[1,"Physical"],[2,"Beam"],[3,"Special"]].map(([v,n])=>`<option value="${v}" ${String(f.attr||"")===String(v)?"selected":""}>${n}</option>`).join("")}</select></div>
      <div><label>Tag</label><select id="fTag">${tagOptions(f.tag)}</select></div>
      <div><label>Series</label><select id="fSeries">${seriesOptions(f.series)}</select></div>
      <div><label>Urutkan</label><select id="fSort">${[["","Default (rarity)"],["debuff","Debuff Tertinggi"],["damage","Damage Tertinggi"],["hp","HP Tertinggi"],["atk","ATK Tertinggi"],["name","Nama A–Z"]].map(([v,n])=>`<option value="${v}" ${String(f.sort||"")===String(v)?"selected":""}>${n}</option>`).join("")}</select></div>
      <label style="display:flex;gap:6px;align-items:center;color:var(--txt)"><input type="checkbox" id="fSsp" ${f.sspOnly?"checked":""}> Hanya yang punya SSP</label>
    </div>
    <table><thead><tr><th>Unit</th><th class="num">Rarity</th><th>Model</th><th>Series</th><th class="num">HP (max)</th><th class="num">ATK</th><th class="num">DEF</th><th class="num">MOB</th><th class="num">Senjata</th><th>Jenis Senjata</th><th class="num">Debuff Lv5</th><th>Role</th><th>SSP?</th></tr></thead>
    <tbody>${info.items.map(u => { const deb = unitDebuffInfo(u); return `<tr>
      <td><a class="rowlink" href="#unit/${u.id}">${imgTag(u.icon)}${esc(u.name)}</a></td>
      <td class="num">${stars(u.rarity)}</td><td>${esc(u.models||"")}</td><td>${esc(seriesLabel(u))}</td>
      <td class="num">${fmt(u.stats?.max_hp)}</td><td class="num">${fmt(u.stats?.max_attack)}</td><td class="num">${fmt(u.stats?.max_defense)}</td><td class="num">${fmt(u.stats?.max_mobility)}</td>
      <td class="num">${(u.weapons||[]).length}</td><td>${esc(unitWeaponAttrNames(u).join(" / "))}</td><td class="num" data-sort="${deb.score}">${deb.score?`<b>${deb.score}</b> <span class="mut">${esc(deb.labels.join(" · "))}</span>`:"0"}</td><td>${roleBadge(u.role)}</td><td>${u.ssp_config ? pill("SSP") : ""}</td></tr>`; }).join("")}</tbody></table>
    ${pagerHtml("units", info)}`;
  $("fSort").addEventListener("change", (ev) => { window.__unitFilter = {...(window.__unitFilter||{}), sort: ev.target.value}; renderUnits(); });
  $("fQ").addEventListener("input", (ev) => { window.__unitFilter = {...(window.__unitFilter||{}), q: ev.target.value}; renderUnits(); const el=$("fQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  $("fRar").addEventListener("change", (ev) => { window.__unitFilter = {...(window.__unitFilter||{}), rarity: ev.target.value}; renderUnits(); });
  $("fRole").addEventListener("change", (ev) => { window.__unitFilter = {...(window.__unitFilter||{}), role: ev.target.value}; renderUnits(); });
  $("fAttr").addEventListener("change", (ev) => { window.__unitFilter = {...(window.__unitFilter||{}), attr: ev.target.value}; renderUnits(); });
  $("fSsp").addEventListener("change", (ev) => { window.__unitFilter = {...(window.__unitFilter||{}), sspOnly: ev.target.checked}; renderUnits(); });
  $("fTag").addEventListener("change", (ev) => { window.__unitFilter = {...(window.__unitFilter||{}), tag: ev.target.value}; renderUnits(); });
  $("fSeries").addEventListener("change", (ev) => { window.__unitFilter = {...(window.__unitFilter||{}), series: ev.target.value}; renderUnits(); });
  enhanceTables();
}

function renderUnitDetail(id) {
  setNav("units");
  const u = unitById.get(id);
  if (!u) { view.innerHTML = `<p><a href="#units">← Kembali ke daftar unit</a></p><p class="mut">Unit ${esc(id)} tidak ditemukan.</p>`; return; }
  const st = u.stats || {};
  const weapons = E.attackerWeaponsOf(u);
  const weaponRows = weapons.map(w => {
    const ws = w.weapon_status || {};
    const t5 = weaponTraitsLv5(w);
    return `<tr><td><b>${esc(w.name)}</b> ${w.type===2?pill("EX"):''} ${w.type===3?pill("MAP?"):''}<br><span class="mut">${esc(atkNames(w.attack_attr))} / ${esc(attrNames(w.weapon_attr))} · range ${ws.range_min ?? "-"}–${ws.range_max ?? "-"}</span></td>
      <td class="num">${fmt(ws.power)}</td><td class="num"><b>${fmt(weaponPowerLv5(w))}</b></td><td class="num">${fmt(ws.en)}</td><td class="num">${fmt(ws.hit_rate)}%</td><td class="num">${fmt(ws.critical_rate)}%</td>
      <td>${t5.length ? t5.map(t => `<div>• ${esc(t.name || t.desc || "")} <span class="mut">${esc(t.desc && t.name ? t.desc : "")}</span></div>`).join("") : '<span class="mut">—</span>'}</td></tr>`;
  }).join("");
  const terr = Object.entries(u.terrain || {}).filter(([k]) => k !== "id").map(([k,v]) => `${TERRAIN_LABEL[k]||k}: ${TERRAIN_ICON[v]||v} (${v})`).join(" · ");
  let sspHtml = '<p class="mut">Unit ini tidak punya konfigurasi SSP.</p>';
  if (u.ssp_config) {
    const sc = u.ssp_config;
    const ss = sc.stats || {};
    const releases = [...(sc.initial_release ? [sc.initial_release] : []), ...((sc.cores||[]).flatMap(c => c.releases || []))];
    const relLines = [];
    for (const rel of releases) {
      if (rel.ability_change?.ability) relLines.push(`Ability change: ${esc((rel.ability_change.before_ability_id===0? "(baru) ": "") + (rel.ability_change.ability?.detail?.name || rel.ability_change.ability?.id || ""))}`);
      if (rel.weapon_enhance) relLines.push(`Weapon enhance → ${esc(weaponNameById.get(rel.weapon_enhance.target_weapon_id) || rel.weapon_enhance.target_weapon_id)}: +${esc(rel.weapon_enhance.effect_value)} (type ${esc(rel.weapon_enhance.weapon_enhance_type_index)})`);
      if (rel.weapon_effect) { const t = rel.weapon_effect.weapon_trait?.trait || rel.weapon_effect.weapon_trait; relLines.push(`Weapon effect → ${esc(weaponNameById.get(rel.weapon_effect.target_weapon_id) || rel.weapon_effect.target_weapon_id)}: ${esc(t?.desc || t?.name || "")}`); }
      if (rel.status_up) relLines.push(`Status up type ${esc(rel.status_up.unit_status_type_index)}: +${esc(rel.status_up.effect_value)}`);
      if (rel.weapon_change) relLines.push(`Weapon change: ${esc(rel.weapon_change.before_weapon_id||0)} → ${esc(weaponNameById.get(rel.weapon_change.after_weapon_id) || rel.weapon_change.after_weapon_id || "")}`);
    }
    const sspAbilities = (sc.abilities || []).map(a => `<li>${esc(a.before_ability_id ? ("ganti #" + a.before_ability_id + " → ") : "baru: ")}<b>${esc(a.ability?.detail?.name || a.ability?.id || "")}</b></li>`).join("");
    sspHtml = `
      ${statBoxes("Bonus SSP (stats)", [["HP (ssp → max)", `${fmt(ss.ssp_hp)} → ${fmt(ss.ssp_max_hp)}`],["EN", `${fmt(ss.ssp_en)} → ${fmt(ss.ssp_max_en)}`],["ATK", `${fmt(ss.ssp_attack)} → ${fmt(ss.ssp_max_attack)}`],["DEF", `${fmt(ss.ssp_defense)} → ${fmt(ss.ssp_max_defense)}`],["MOB", `${fmt(ss.ssp_mobility)} → ${fmt(ss.ssp_max_mobility)}`],["Jumlah release", String(releases.length)]])}
      ${relLines.length ? `<h3>Release SSP</h3><ul style="margin:4px 0;padding-left:18px">${relLines.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${sspAbilities ? `<h3>Ability SSP</h3><ul style="margin:4px 0;padding-left:18px">${sspAbilities}</ul>` : ""}`;
  }
  const mech = (u.mechanism || []).map(m => `<div><b>${esc(m.mechanism?.name || "")}</b> <span class="mut">(type ${esc(m.mechanism?.type)}, value ${esc(m.mechanism?.value)})</span><br>${esc(m.mechanism?.desc || "")}</div>`).join("") || '<p class="mut">—</p>';
  const skillsHtml = (u.skills || []).map(s => {
    const sk = s.skill || {};
    return `<div><b>${esc(sk.name || "")}</b> <span class="pill">sort ${esc(s.sort ?? "")}</span><div class="mut" style="white-space:pre-line">${esc(sk.desc || "")}</div>${traitList(sk.traits || [])}</div>`;
  }).join("") || '<p class="mut">—</p>';
  const useRow = usefulnessByUnit.get(u.id);
  view.innerHTML = `
    <p><a href="#units">← Kembali ke daftar unit</a> · <a href="./calculator.html?unit=${u.id}">Buka di kalkulator →</a></p>
    <div class="card">
      <div class="head2">${imgTag(u.icon, "bigimg")}
        <div style="flex:1;min-width:280px">
          <h2 style="margin-bottom:2px">${esc(u.name)} <span class="mut">${stars(u.rarity)} ${esc(u.models||"")}</span></h2>
          <div class="mut">${esc(seriesLabel(u))} · ${roleBadge(u.role)} · body_type ${esc(u.body_type)} · schedule ${esc(u.schedule_id)}</div>
          <div style="margin-top:6px">${tagNames(u).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</div>
          <div class="mut" style="margin-top:6px">Terrain aptitude: ${esc(terr)} ${u.defend? pill("Defend"):""} ${u.evade? pill("Evade"):""} ${u.ult? pill("ULT"):""}</div>
          ${useRow ? `<div style="margin-top:8px">Skor kegunaan: <b>${esc(useRow.usefulnessScore)}</b> <span class="mut">(peringkat #${esc(useRow.rank)} dari ${fmt((TIERS.usefulnessTier||[]).length)} unit)</span></div>` : ""}
        </div>
      </div>
      ${statBoxes("Stats Lv1 (dasar)", [["HP",fmt(st.hp)],["EN",fmt(st.en)],["ATK",fmt(st.attack)],["DEF",fmt(st.defense)],["MOB",fmt(st.mobility)],["MOV",fmt(st.movement)]])}
      ${statBoxes("Stats Max (Lv. rarity)", [["HP",fmt(st.max_hp)],["EN",fmt(st.max_en)],["ATK",fmt(st.max_attack)],["DEF",fmt(st.max_defense)],["MOB",fmt(st.max_mobility)],["MOV",fmt(st.max_movement)]])}
      ${statBoxes("Stats SP Max", [["HP",fmt(st.sp_max_hp)],["EN",fmt(st.sp_max_en)],["ATK",fmt(st.sp_max_attack)],["DEF",fmt(st.sp_max_defense)],["MOB",fmt(st.sp_max_mobility)],["MOV",fmt(st.sp_max_movement)]])}
    </div>
    <div class="card"><h2>Senjata (${weapons.length})</h2>
      <table><thead><tr><th>Weapon</th><th class="num">Pow Lv1</th><th class="num">Pow Lv5*</th><th class="num">EN</th><th class="num">Hit</th><th class="num">Crit</th><th>Trait di Lv5</th></tr></thead>
      <tbody>${weaponRows || '<tr><td colspan="7" class="mut">—</td></tr>'}</tbody></table>
      <p class="mut">*Pow Lv5 dasar = floor(power × correction Lv5 / 100) + ssp_power_add, sebelum trait scaling persen dari weaponPower() di kalkulator.</p>
    </div>
    <div class="grid2">
      <div class="card"><h2>Abilities</h2>${abilityList(u.abilities)}</div>
      <div class="card"><h2>Unit Skill</h2>${skillsHtml}<h3>Mechanism</h3>${mech}</div>
    </div>
    <div class="card"><h2>SSP (Special Customization)</h2>${sspHtml}</div>`;
  enhanceTables();
}

function renderPilots() {
  setNav("pilots");
  const f = window.__pilotFilter || {};
  const q = (f.q || "").toLowerCase();
  const rar = f.rarity || "";
  let list = DATA.characters.filter(c => c.is_playable !== false && (!rar || String(c.rarity) === String(rar)) && holderMatchesTagSeries(c, f.tag, f.series) && (!q || c.name.toLowerCase().includes(q) || roleMatchesSearch(c.role, q) || tagNames(c).some(t=>t.toLowerCase().includes(q)) || (c.series_set||[]).some(s=>(seriesName.get(s.series_id)||"").toLowerCase().includes(q))));
  list.sort((a,b) => (b.rarity - a.rarity) || a.name.localeCompare(b.name));
  const info = paginateList(list, "pilots", f, 50);
  view.innerHTML = `
    <h2>Database Pilot (${list.length})</h2>
    ${hosta("Pilot yang bisa dimainkan. Klik nama untuk detail stats, abilities, dan skills. Klik judul kolom untuk sortir.")}
    <div class="filters"><div><label>Cari pilot</label><input type="text" id="fQ" value="${esc(f.q||"")}" placeholder="Nama / tag / series…"></div><div><label>Rarity</label><select id="fRar">${rarityOptions(rar)}</select></div><div><label>Tag</label><select id="fTag">${tagOptions(f.tag)}</select></div><div><label>Series</label><select id="fSeries">${seriesOptions(f.series)}</select></div></div>
    <table><thead><tr><th>Pilot</th><th class="num">Rarity</th><th class="num">Ranged</th><th class="num">Melee</th><th class="num">Defense</th><th class="num">Reaction</th><th class="num">Awaken</th></tr></thead>
    <tbody>${info.items.map(c => `<tr><td><a class="rowlink" href="#pilot/${c.id}">${imgTag(c.icon)}${esc(c.name)}</a> ${roleBadge(c.role)}</td><td class="num">${stars(c.rarity)}</td><td class="num">${fmt(c.stats?.max_ranged)}</td><td class="num">${fmt(c.stats?.max_melee)}</td><td class="num">${fmt(c.stats?.max_defense)}</td><td class="num">${fmt(c.stats?.max_reaction)}</td><td class="num">${fmt(c.stats?.max_awaken)}</td></tr>`).join("")}</tbody></table>
    ${pagerHtml("pilots", info)}`;
  $("fQ").addEventListener("input", (ev) => { window.__pilotFilter = {q: ev.target.value, rarity: $("fRar").value, tag: $("fTag").value, series: $("fSeries").value}; renderPilots(); const el=$("fQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  $("fRar").addEventListener("change", (ev) => { window.__pilotFilter = {q: $("fQ").value, rarity: ev.target.value, tag: $("fTag").value, series: $("fSeries").value}; renderPilots(); });
  $("fTag").addEventListener("change", (ev) => { window.__pilotFilter = {q: $("fQ").value, rarity: $("fRar").value, tag: ev.target.value, series: $("fSeries").value}; renderPilots(); });
  $("fSeries").addEventListener("change", (ev) => { window.__pilotFilter = {q: $("fQ").value, rarity: $("fRar").value, tag: $("fTag").value, series: ev.target.value}; renderPilots(); });
  enhanceTables();
}
function renderPilotDetail(id) {
  setNav("pilots");
  const c = charById.get(id);
  if (!c) { view.innerHTML = `<p><a href="#pilots">← Kembali</a></p><p class="mut">Pilot tidak ditemukan.</p>`; return; }
  const st = c.stats || {};
  const skillsHtml = (c.skills || []).map(w => {
    const sk = w.skill; const spsk = w.skill_sp;
    const one = (s, label) => s ? `<div><b>${esc(s.name || "")}</b> ${label?pill(label):""}<div class="mut" style="white-space:pre-line">${esc(s.desc || "")}</div>${traitList((s.trait_set||[]).map(x=>x.trait))}</div>` : "";
    return one(sk, "") + one(spsk, "SP");
  }).join("") || '<p class="mut">—</p>';
  view.innerHTML = `
    <p><a href="#pilots">← Kembali ke daftar pilot</a></p>
    <div class="card"><div class="head2">${imgTag(c.icon, "bigimg")}
      <div style="flex:1;min-width:280px"><h2 style="margin-bottom:2px">${esc(c.name)} <span class="mut">${stars(c.rarity)}</span></h2>
      <div>${roleBadge(c.role)}</div>
      <div>${tagNames(c).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</div>
      <div class="mut">Series: ${esc((c.series_set||[]).map(s=>seriesName.get(s.series_id)||s.series_id).join(", "))}</div></div></div>
      ${statBoxes("Stats Lv1", [["Ranged",fmt(st.ranged)],["Melee",fmt(st.melee)],["Defense",fmt(st.defense)],["Reaction",fmt(st.reaction)],["Awaken",fmt(st.awaken)]])}
      ${statBoxes("Stats Max", [["Ranged",fmt(st.max_ranged)],["Melee",fmt(st.max_melee)],["Defense",fmt(st.max_defense)],["Reaction",fmt(st.max_reaction)],["Awaken",fmt(st.max_awaken)]])}
      ${statBoxes("Stats SP Max", [["Ranged",fmt(st.sp_max_ranged)],["Melee",fmt(st.sp_max_melee)],["Defense",fmt(st.sp_max_defense)],["Reaction",fmt(st.sp_max_reaction)],["Awaken",fmt(st.sp_max_awaken)]])}
    </div>
    <div class="grid2"><div class="card"><h2>Abilities</h2>${abilityList(c.abilities)}</div>
    <div class="card"><h2>Skills</h2>${skillsHtml}</div></div>`;
}

function renderSupporters() {
  setNav("supporters");
  const f = window.__supFilter || {};
  const q = (f.q || "").toLowerCase();
  const rar = f.rarity || "";
  const list = [...DATA.supporters].filter(s => (!rar || String(s.rarity) === String(rar)) && (!f.tag || supporterTagIds(s).includes(Number(f.tag))) && (!f.series || supporterSeriesIds(s).includes(Number(f.series))) && (!q || s.name.toLowerCase().includes(q) || supporterTagNames(s).some(t=>t.toLowerCase().includes(q)) || supporterSeriesNames(s).some(t=>t.toLowerCase().includes(q)))).sort((a,b)=>(b.rarity-a.rarity)||a.name.localeCompare(b.name));
  const info = paginateList(list, "supporters", f, 50);
  view.innerHTML = `<h2>Supporter (${list.length})</h2>
    <div class="filters"><div><label>Cari</label><input type="text" id="fQ" value="${esc(f.q||"")}" placeholder="Nama / tag / series…"></div><div><label>Rarity</label><select id="fRar">${rarityOptions(rar)}</select></div><div><label>Tag</label><select id="fTag">${tagOptions(f.tag)}</select></div><div><label>Series</label><select id="fSeries">${seriesOptions(f.series)}</select></div></div>
    <table><thead><tr><th>Supporter</th><th class="num">Rarity</th><th>Tag target</th><th>Series target</th><th class="num">HP add (max)</th><th class="num">ATK add (max)</th><th>Leader skill (LB0)</th></tr></thead>
    <tbody>${info.items.map(s => { const lb0 = (s.lb_skills||[]).find(x=>x.limit_break_step===0) || (s.lb_skills||[])[0]; const ls = (lb0?.leader_skill?.skills||[])[0];
      return `<tr><td><a class="rowlink" href="#supporter/${s.id}">${imgTag(s.icon)}${esc(s.name)}</a></td><td class="num">${stars(s.rarity)}</td><td>${supporterTagNames(s).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</td><td>${esc(supporterSeriesNames(s).join(", "))}</td><td class="num">${fmt(s.max_hp_addition_value)}</td><td class="num">${fmt(s.max_attack_addition_value)}</td><td>${esc(ls?.desc||"")}</td></tr>`; }).join("")}</tbody></table>
    ${pagerHtml("supporters", info)}`;
  $("fQ").addEventListener("input", (ev) => { window.__supFilter = {q: ev.target.value, rarity: $("fRar").value, tag: $("fTag").value, series: $("fSeries").value}; renderSupporters(); const el=$("fQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  $("fRar").addEventListener("change", (ev) => { window.__supFilter = {q: $("fQ").value, rarity: ev.target.value, tag: $("fTag").value, series: $("fSeries").value}; renderSupporters(); });
  $("fTag").addEventListener("change", (ev) => { window.__supFilter = {q: $("fQ").value, rarity: $("fRar").value, tag: ev.target.value, series: $("fSeries").value}; renderSupporters(); });
  $("fSeries").addEventListener("change", (ev) => { window.__supFilter = {q: $("fQ").value, rarity: $("fRar").value, tag: $("fTag").value, series: ev.target.value}; renderSupporters(); });
  enhanceTables();
}
function renderSupporterDetail(id) {
  setNav("supporters");
  const s = supById.get(id);
  if (!s) { view.innerHTML = `<p><a href="#supporters">← Kembali</a></p>`; return; }
  const lbs = (s.lb_skills || []).map(lb => {
    const skills = (lb.leader_skill?.skills || []).map(sk => `<div><b>LB${esc(lb.limit_break_step)}</b> — ${esc(sk.desc || "")} <span class="mut">(trait type ${esc(sk.trait_content?.trait_value?.trait_type)}, value ${esc(sk.trait_content?.trait_value?.value)})</span></div>`).join("");
    return `<div style="margin-bottom:8px">${skills || '<span class="mut">—</span>'}</div>`;
  }).join("");
  view.innerHTML = `<p><a href="#supporters">← Kembali ke daftar supporter</a></p>
    <div class="card"><div class="head2">${imgTag(s.icon, "bigimg")}<div><h2 style="margin-bottom:2px">${esc(s.name)} <span class="mut">${stars(s.rarity)}</span></h2>
    <div class="mut">Max HP addition ${fmt(s.max_hp_addition_value)} · Max ATK addition ${fmt(s.max_attack_addition_value)} (diskalakan growth table per level/LB)</div>
    <div style="margin-top:6px">${supporterTagNames(s).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</div>
    <div class="mut">Series target: ${esc(supporterSeriesNames(s).join(", ") || "—")}</div></div></div>
    <h3>Leader Skills per Limit Break</h3>${lbs || '<p class="mut">—</p>'}</div>`;
}

function renderMods() {
  setNav("mods");
  const f = window.__modFilter || {};
  const q = (f.q || "").toLowerCase();
  const rar = f.rarity || "";
  const list = [...DATA.mods].filter(m => (!rar || String(m.rarity) === String(rar)) && holderMatchesTagSeries(m, f.tag, "") && (!q || m.name.toLowerCase().includes(q) || tagNames(m).some(t=>t.toLowerCase().includes(q)))).sort((a,b)=>(b.rarity-a.rarity)||a.name.localeCompare(b.name));
  const info = paginateList(list, "mods", f, 50);
  view.innerHTML = `<h2>Option Part / Mod (${list.length})</h2>
    <div class="filters"><div><label>Cari</label><input type="text" id="fQ" value="${esc(f.q||"")}" placeholder="Nama / tag…"></div><div><label>Rarity</label><select id="fRar">${rarityOptions(rar)}</select></div><div><label>Tag</label><select id="fTag">${tagOptions(f.tag)}</select></div></div>
    <table><thead><tr><th>Option Part</th><th class="num">Rarity</th><th>Tag</th><th>Trait</th></tr></thead>
    <tbody>${info.items.map(m => { const t=(m.set||[])[0]?.trait; return `<tr><td><a class="rowlink" href="#mod/${m.id}">${esc(m.name)}</a></td><td class="num">${stars(m.rarity)}</td><td>${tagNames(m).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</td><td>${esc(t?.desc||"")}</td></tr>`; }).join("")}</tbody></table>
    ${pagerHtml("mods", info)}`;
  $("fQ").addEventListener("input", (ev) => { window.__modFilter = {q: ev.target.value, rarity: $("fRar").value, tag: $("fTag").value}; renderMods(); const el=$("fQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  $("fRar").addEventListener("change", (ev) => { window.__modFilter = {q: $("fQ").value, rarity: ev.target.value, tag: $("fTag").value}; renderMods(); });
  $("fTag").addEventListener("change", (ev) => { window.__modFilter = {q: $("fQ").value, rarity: $("fRar").value, tag: ev.target.value}; renderMods(); });
  enhanceTables();
}
function renderModDetail(id) {
  setNav("mods");
  const m = modById.get(id);
  if (!m) { view.innerHTML = `<p><a href="#mods">← Kembali</a></p>`; return; }
  view.innerHTML = `<p><a href="#mods">← Kembali ke daftar option part</a></p>
    <div class="card"><h2 style="margin-bottom:2px">${esc(m.name)} <span class="mut">${stars(m.rarity)}</span></h2>
    <div>${tagNames(m).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</div>
    <h3>Traits</h3>${traitList((m.set||[]).map(x=>x.trait))}</div>`;
}

function uniqueCharSkills() {
  const map = new Map();
  for (const c of DATA.characters) for (const w of c.skills || []) {
    for (const sk of [w.skill, w.skill_sp]) {
      if (!sk?.id || map.has(sk.id)) continue;
      map.set(sk.id, sk);
    }
  }
  return [...map.values()].sort((a,b)=>(a.name||"").localeCompare(b.name||""));
}
function skillOwnerMap() {
  const map = new Map();
  for (const c of DATA.characters) for (const w of c.skills || []) {
    for (const sk of [w.skill, w.skill_sp]) {
      if (!sk?.id) continue;
      if (!map.has(sk.id)) map.set(sk.id, []);
      map.get(sk.id).push(c);
    }
  }
  return map;
}
function renderSkills() {
  setNav("skills");
  const f = window.__skillFilter || {};
  const q = (f.q || "").toLowerCase();
  const ownersById = skillOwnerMap();
  const list = uniqueCharSkills().filter(s => {
    const owners = ownersById.get(s.id) || [];
    const matchTS = (!f.tag && !f.series) || owners.some(o => holderMatchesTagSeries(o, f.tag, f.series));
    if (!matchTS) return false;
    if (!q) return true;
    return (s.name||"").toLowerCase().includes(q) || (s.desc||"").toLowerCase().includes(q) || owners.some(o => o.name.toLowerCase().includes(q) || tagNames(o).some(t=>t.toLowerCase().includes(q)) || (o.series_set||[]).some(sx=>(seriesName.get(sx.series_id)||"").toLowerCase().includes(q)));
  });
  const info = paginateList(list, "skills", f, 50);
  view.innerHTML = `<h2>Character Skills (${list.length})</h2>
    ${hosta("Skill pilot unik dari seluruh karakter (termasuk varian SP, digabung berdasarkan ID skill). Filter Tag/Series mengikuti pilot pemilik skillnya. Trait type mengikuti mapping kalkulator Soshage (4=MP boost, 8=damage up, 9/10/11=stat %, 12=crit%, 17/18=reduction defender, 19/20/21=damage per atribut).")}
    <div class="filters"><div><label>Cari</label><input type="text" id="fQ" value="${esc(f.q||"")}" placeholder="Nama / deskripsi / pilot / tag / series…"></div><div><label>Tag</label><select id="fTag">${tagOptions(f.tag)}</select></div><div><label>Series</label><select id="fSeries">${seriesOptions(f.series)}</select></div></div>
    <table><thead><tr><th>Skill</th><th>Deskripsi</th><th>Traits</th><th>Pemilik</th></tr></thead>
    <tbody>${info.items.map(s => { const owners = ownersById.get(s.id) || []; const oTags = [...new Set(owners.flatMap(o=>tagNames(o)))]; const oSeries = [...new Set(owners.flatMap(o=>(o.series_set||[]).map(x=>seriesName.get(x.series_id)||("Series "+x.series_id))))];
      return `<tr><td><b>${esc(s.name||"")}</b><br><span class="mut">#${esc(s.id)} · ${owners.length} pilot</span><div>${oTags.slice(0,6).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</div><span class="mut">${esc(oSeries.slice(0,4).join(", "))}</span></td><td>${esc(s.desc||"")}</td><td>${(s.trait_set||[]).map(x=>{const t=x.trait||{};return `<div>• t${esc(t.trait_type)}: +${esc(t.trait_value)} — ${esc(t.desc||t.name||"")}</div>`;}).join("")}</td><td>${owners.slice(0,6).map(o=>`<a class="rowlink" href="#pilot/${o.id}">${esc(o.name)}</a>`).join(", ")}${owners.length>6?` <span class="mut">(+${owners.length-6})</span>`:""}</td></tr>`; }).join("")}</tbody></table>
    ${pagerHtml("skills", info)}`;
  $("fQ").addEventListener("input", (ev) => { window.__skillFilter = {q: ev.target.value, tag: $("fTag").value, series: $("fSeries").value}; renderSkills(); const el=$("fQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  $("fTag").addEventListener("change", (ev) => { window.__skillFilter = {q: $("fQ").value, tag: ev.target.value, series: $("fSeries").value}; renderSkills(); });
  $("fSeries").addEventListener("change", (ev) => { window.__skillFilter = {q: $("fQ").value, tag: $("fTag").value, series: ev.target.value}; renderSkills(); });
  enhanceTables();
}
function uniqueAbilities() {
  const map = new Map();
  const add = (ab) => { if (ab?.id && !map.has(ab.id)) map.set(ab.id, ab); };
  for (const u of DATA.units) for (const w of u.abilities || []) { add(w.ability); add(w.ability_sp); }
  for (const c of DATA.characters) for (const w of c.abilities || []) { add(w.ability); add(w.ability_sp); }
  return [...map.values()].sort((a,b)=>(a.detail?.name||"").localeCompare(b.detail?.name||""));
}
function abilityOwnerMap() {
  const map = new Map();
  const addOwner = (ab, owner, kind) => { if (!ab?.id) return; if (!map.has(ab.id)) map.set(ab.id, []); map.get(ab.id).push({...owner, __kind: kind}); };
  for (const u of DATA.units) for (const w of u.abilities || []) { addOwner(w.ability, u, "unit"); addOwner(w.ability_sp, u, "unit"); }
  for (const c of DATA.characters) for (const w of c.abilities || []) { addOwner(w.ability, c, "pilot"); addOwner(w.ability_sp, c, "pilot"); }
  // buang duplikat pemilik yang sama
  for (const [k, arr] of map) map.set(k, [...new Map(arr.map(o=>[o.__kind+":"+o.id, o])).values()]);
  return map;
}
function renderAbilities() {
  setNav("abilities");
  const all = uniqueAbilities();
  const f = window.__abFilter || {};
  const q = (f.q || "").toLowerCase();
  const ownersById = abilityOwnerMap();
  const list = all.filter(a => {
    const owners = ownersById.get(a.id) || [];
    const matchTS = (!f.tag && !f.series) || owners.some(o => holderMatchesTagSeries(o, f.tag, f.series));
    if (!matchTS) return false;
    if (!q) return true;
    return (a.detail?.name||"").toLowerCase().includes(q) || (a.traits||[]).some(t=>(t.trait?.desc||"").toLowerCase().includes(q)) || owners.some(o => (o.name||"").toLowerCase().includes(q) || tagNames(o).some(t=>t.toLowerCase().includes(q)) || (o.series_set||[]).some(sx=>(seriesName.get(sx.series_id)||"").toLowerCase().includes(q)));
  });
  const info = paginateList(list, "abilities", f, 50);
  view.innerHTML = `<h2>Abilities (${list.length} unik)</h2>
    ${hosta("Ability unik dari unit & pilot (digabung berdasarkan ID). Filter Tag/Series mengikuti pemiliknya (unit/pilot yang punya ability ini). Trait type mengikuti pemetaan damage: 7=ATK%, 8=ATK flat, 9=DEF unit%, 17=damage dealt%, 39=crit damage%, 46=vigor MP, 62=crit rate%, 94=sure crit, 14=reduction handler atribut, 21/23/25/27/29=stat pilot%.")}
    <div class="filters"><div><label>Cari</label><input type="text" id="fQ" value="${esc(f.q||"")}" placeholder="Nama / deskripsi / pemilik / tag / series…"></div><div><label>Tag</label><select id="fTag">${tagOptions(f.tag)}</select></div><div><label>Series</label><select id="fSeries">${seriesOptions(f.series)}</select></div></div>
    <table><thead><tr><th>Ability</th><th>Traits</th><th>Pemilik</th></tr></thead>
    <tbody>${info.items.map(a => { const owners = ownersById.get(a.id) || []; const oTags = [...new Set(owners.flatMap(o=>tagNames(o)))]; const oSeries = [...new Set(owners.flatMap(o=>(o.series_set||[]).map(x=>seriesName.get(x.series_id)||("Series "+x.series_id))))];
      return `<tr><td><b>${esc(a.detail?.name || ("Ability " + a.id))}</b><br><span class="mut">#${esc(a.id)} · ${owners.length} pemilik</span><div>${oTags.slice(0,6).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</div><span class="mut">${esc(oSeries.slice(0,4).join(", "))}</span></td><td>${(a.traits||[]).map(x=>{const t=x.trait||{};return `<div>• t${esc(t.trait_type)}: +${esc(t.trait_value)} — ${esc(t.desc||"")}</div>`;}).join("")}</td><td>${owners.slice(0,6).map(o=> o.__kind==="unit" ? `<a class="rowlink" href="#unit/${o.id}">${esc(o.name)}</a>` : `<a class="rowlink" href="#pilot/${o.id}">${esc(o.name)}</a>`).join(", ")}${owners.length>6?` <span class="mut">(+${owners.length-6})</span>`:""}</td></tr>`; }).join("")}</tbody></table>
    ${pagerHtml("abilities", info)}`;
  $("fQ").addEventListener("input", (ev) => { window.__abFilter = {q: ev.target.value, tag: $("fTag").value, series: $("fSeries").value}; renderAbilities(); const el=$("fQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  $("fTag").addEventListener("change", (ev) => { window.__abFilter = {q: $("fQ").value, tag: ev.target.value, series: $("fSeries").value}; renderAbilities(); });
  $("fSeries").addEventListener("change", (ev) => { window.__abFilter = {q: $("fQ").value, tag: $("fTag").value, series: ev.target.value}; renderAbilities(); });
  enhanceTables();
}

function tierScenarioNote() {
  return `<div class="mut" style="margin-bottom:10px;max-width:1100px">Skenario baku (sama seperti kalkulator default Soshage): weapon Lv5, limit break unit Lv3, SP + SSP aktif, skill &amp; conditional passive nonaktif, conditional weapon effect aktif, vigor default dari MP, terrain <b>Ground</b>, tanpa supporter/mod/buff manual. Defender dummy: Char DEF 1000 / Unit DEF 10000, tanpa trait. Pilot tiap senjata = terbaik dari 30 kandidat stat tertinggi per tipe serangan (dihitung ulang 5 finalis dengan crit). Expected = non-crit × (1−crit%) + crit × crit%. Klik judul kolom untuk sortir.</div>`;
}
function renderTierDamage() {
  setNav("tier-damage");
  const st = window.__tierDamageFilter || {q:"", tag:"", series:""};
  const filtered = DMG.filter(r => tierUnitMatches(r, {q:(st.q||"").toLowerCase(), tag:st.tag, series:st.series}));
  const info = paginateList(filtered, "tier-damage", st, 50);
  view.innerHTML = `<h2>Tier List Damage — per Senjata (${DMG.length})</h2>${tierScenarioNote()}
    <div class="filters"><div><label>Cari</label><input type="text" id="fQ" value="${esc(st.q||"")}" placeholder="Unit / senjata / pilot / tag / series…"></div><div><label>Tag</label><select id="fTag">${tagOptions(st.tag)}</select></div><div><label>Series</label><select id="fSeries">${seriesOptions(st.series)}</select></div><span class="mut" id="cnt">${fmt(filtered.length)} baris</span></div>
    <table><thead><tr><th class="num">Rank</th><th>Unit</th><th>Weapon</th><th class="num">Power Lv5</th><th>Pilot Terbaik</th><th class="num">Expected</th><th class="num">Non-Crit</th><th class="num">Crit</th><th class="num">Hit</th><th class="num">Crit%</th></tr></thead>
    <tbody id="tbody">${info.items.map(r => { const u = unitById.get(r.unitId); return `<tr ${rowTagSeriesAttrs(u||{})}><td class="num">${r.rank}</td><td><a class="rowlink" href="#unit/${r.unitId}">${imgTag(r.icon)}${esc(r.unitName)}</a> <span class="mut">★${r.rarity}</span> ${roleBadge(u?.role)} <span class="mut">${esc(seriesLabel(u||{}))}</span><div>${u?tagNames(u).map(t=>`<span class="tag">${esc(t)}</span>`).join(""):""}</div></td><td>${esc(r.weaponName)} ${r.isMap?pill("MAP"):''} ${r.weaponType===2?pill("EX"):''}</td><td class="num">${fmt(r.weaponPower)}</td><td>${esc(r.pilotName)}</td><td class="num"><b>${fmt(r.expected)}</b></td><td class="num">${fmt(r.damage)}</td><td class="num">${fmt(r.critDamage)}</td><td class="num">${fmt(r.hitRate)}%</td><td class="num">${fmt(r.critRate)}%</td></tr>`; }).join("")}</tbody></table>
    ${pagerHtml("tier-damage", info)}`;
  $("fQ").addEventListener("input", (ev) => { window.__tierDamageFilter = {q: ev.target.value, tag: $("fTag").value, series: $("fSeries").value}; renderTierDamage(); const el=$("fQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  $("fTag").addEventListener("change", (ev) => { window.__tierDamageFilter = {q: $("fQ").value, tag: ev.target.value, series: $("fSeries").value}; renderTierDamage(); });
  $("fSeries").addEventListener("change", (ev) => { window.__tierDamageFilter = {q: $("fQ").value, tag: $("fTag").value, series: ev.target.value}; renderTierDamage(); });
  enhanceTables();
}
function renderTierUnit() {
  setNav("tier-unit");
  const rows = TIERS.unitTier;
  const st = window.__tierUnitFilter || {q:"", rar:"", ssp:false, tag:"", series:""};
  const filtered = rows.filter(r => tierUnitMatches(r, {q:(st.q||"").toLowerCase(), tag:st.tag, series:st.series}, (rr) => (!st.rar || String(rr.rarity) === String(st.rar)) && (!st.ssp || rr.hasSsp)));
  const info = paginateList(filtered, "tier-unit", st, 50);
  view.innerHTML = `<h2>Tier List Unit — Senjata Terbaik per Unit (${rows.length})</h2>${tierScenarioNote()}
    <div class="filters"><div><label>Cari</label><input type="text" id="fQ" value="${esc(st.q||"")}" placeholder="Unit / pilot / tag / series…"></div><div><label>Rarity</label><select id="fRar">${rarityOptions(st.rar)}</select></div><div><label>Tag</label><select id="fTag">${tagOptions(st.tag)}</select></div><div><label>Series</label><select id="fSeries">${seriesOptions(st.series)}</select></div><label style="display:flex;gap:6px;align-items:center;color:var(--txt)"><input type="checkbox" id="fSsp" ${st.ssp?"checked":""}> Hanya SSP</label><span class="mut" id="cnt">${fmt(filtered.length)} baris</span></div>
    <table><thead><tr><th class="num">Rank</th><th>Unit</th><th>Senjata Terbaik</th><th class="num">Power</th><th>Pilot Terbaik</th><th class="num">Expected</th><th class="num">Non-Crit</th><th class="num">Crit</th><th>SSP?</th></tr></thead>
    <tbody id="tbody">${info.items.map(r => { const u = unitById.get(r.unitId); return `<tr data-ssp="${r.hasSsp?1:0}" data-rarity="${r.rarity}" ${rowTagSeriesAttrs(u||{})}><td class="num">${r.rank}</td><td><a class="rowlink" href="#unit/${r.unitId}">${imgTag(r.icon)}${esc(r.unitName)}</a> <span class="mut">★${r.rarity}</span> ${roleBadge(u?.role)} <span class="mut">${esc(seriesLabel(u||{}))}</span><div>${u?tagNames(u).map(t=>`<span class="tag">${esc(t)}</span>`).join(""):""}</div></td><td>${esc(r.weaponName)} ${r.isMap?pill("MAP"):''} ${r.weaponType===2?pill("EX"):''}</td><td class="num">${fmt(r.weaponPower)}</td><td>${esc(r.pilotName)}</td><td class="num"><b>${fmt(r.expected)}</b></td><td class="num">${fmt(r.damage)}</td><td class="num">${fmt(r.critDamage)}</td><td>${r.hasSsp?pill("SSP"):""}</td></tr>`; }).join("")}</tbody></table>
    ${pagerHtml("tier-unit", info)}`;
  const readSt = () => ({q: $("fQ").value, rar: $("fRar").value, ssp: $("fSsp").checked, tag: $("fTag").value, series: $("fSeries").value});
  $("fQ").addEventListener("input", (ev) => { window.__tierUnitFilter = {...readSt(), q: ev.target.value}; renderTierUnit(); const el=$("fQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  $("fSsp").addEventListener("change", () => { window.__tierUnitFilter = readSt(); renderTierUnit(); });
  $("fRar").addEventListener("change", () => { window.__tierUnitFilter = readSt(); renderTierUnit(); });
  $("fTag").addEventListener("change", () => { window.__tierUnitFilter = readSt(); renderTierUnit(); });
  $("fSeries").addEventListener("change", () => { window.__tierUnitFilter = readSt(); renderTierUnit(); });
  enhanceTables();
}
function renderTierUsefulness() {
  setNav("tier-usefulness");
  const rows = TIERS.usefulnessTier || [];
  const st = window.__tierUseFilter || {q:"", role:"", rar:"", ssp:false, tag:"", series:""};
  const filtered = rows.filter(r => tierUnitMatches(r, {q:(st.q||"").toLowerCase(), tag:st.tag, series:st.series}, (rr) => (!st.role || String(rr.role) === String(st.role)) && (!st.rar || String(rr.rarity) === String(st.rar)) && (!st.ssp || rr.hasSsp)));
  const info = paginateList(filtered, "tier-usefulness", st, 50);
  view.innerHTML = `<h2>Tier List Kegunaan Unit (${rows.length})</h2>
    <div class="mut" style="margin-bottom:10px;max-width:1100px">Skor kegunaan komposit (persentil 0–100 antar unit): <b>45% damage</b> (expected senjata terbaik) + <b>20% survivability</b> (eHP = HP×(1+DEF/5000)) + <b>15% utility</b> (mechanism, senjata MAP/EX, flag defend/evade, keragaman trait damage/utility di ability, cakupan terrain) + <b>10% mobilitas</b> + <b>10% terrain aptitude</b>. Skenario damage sama seperti Tier Damage. Klik judul kolom untuk sortir.</div>
    <div class="filters"><div><label>Cari</label><input type="text" id="fQ" value="${esc(st.q||"")}" placeholder="Unit / pilot / tag / series…"></div><div><label>Kelas</label><select id="fRole"><option value="">Semua kelas</option>${[[1,"Attack"],[2,"Defend"],[3,"Support"]].map(([v,n])=>`<option value="${v}" ${String(st.role||"")===String(v)?"selected":""}>${n}</option>`).join("")}</select></div><div><label>Rarity</label><select id="fRar">${rarityOptions(st.rar)}</select></div><div><label>Tag</label><select id="fTag">${tagOptions(st.tag)}</select></div><div><label>Series</label><select id="fSeries">${seriesOptions(st.series)}</select></div><label style="display:flex;gap:6px;align-items:center;color:var(--txt)"><input type="checkbox" id="fSsp" ${st.ssp?"checked":""}> Hanya SSP</label><span class="mut" id="cnt">${fmt(filtered.length)} baris</span></div>
    <table><thead><tr><th class="num">Rank</th><th>Unit</th><th class="num">Role</th><th>Senjata Terbaik</th><th>Pilot</th><th class="num">Skor Kegunaan</th><th class="num">Expected</th><th class="num">eHP</th><th class="num">Utility</th><th class="num">MOB</th><th class="num">Terrain</th><th>SSP?</th></tr></thead>
    <tbody id="tbody">${info.items.map(r => { const u = unitById.get(r.unitId); return `<tr data-ssp="${r.hasSsp?1:0}" data-rarity="${r.rarity}" data-role="${r.role}" ${rowTagSeriesAttrs(u||{})}><td class="num">${r.rank}</td><td><a class="rowlink" href="#unit/${r.unitId}">${imgTag(r.icon)}${esc(r.unitName)}</a> <span class="mut">★${r.rarity}</span> ${roleBadge(u?.role)} <span class="mut">${esc(seriesLabel(u||{}))}</span><div>${u?tagNames(u).map(t=>`<span class="tag">${esc(t)}</span>`).join(""):""}</div></td><td class="num">${roleBadge(r.role)}</td><td>${esc(r.weaponName)}</td><td>${esc(r.pilotName)}</td><td class="num"><div class="bar" style="display:inline-block;vertical-align:middle;margin-right:6px;width:90px"><i style="width:${r.usefulnessScore}%"></i></div><b>${r.usefulnessScore}</b></td><td class="num">${fmt(r.expected)}</td><td class="num">${fmt(r.ehp)}</td><td class="num">${fmt(r.utilityPoints)}</td><td class="num">${fmt(r.mobilityMax)}</td><td class="num">${fmt(r.terrainScore)}/15</td><td>${r.hasSsp?pill("SSP"):""}</td></tr>`; }).join("")}</tbody></table>
    ${pagerHtml("tier-usefulness", info)}`;
  const readSt = () => ({q: $("fQ").value, role: $("fRole").value, rar: $("fRar").value, ssp: $("fSsp").checked, tag: $("fTag").value, series: $("fSeries").value});
  $("fQ").addEventListener("input", (ev) => { window.__tierUseFilter = {...readSt(), q: ev.target.value}; renderTierUsefulness(); const el=$("fQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  for (const id of ["fRole","fRar","fSsp","fTag","fSeries"]) $(id).addEventListener("change", () => { window.__tierUseFilter = readSt(); renderTierUsefulness(); });
  enhanceTables();
}
function renderTierPilot() {
  setNav("tier-pilot");
  const rows = TIERS.pilotTier;
  const st = window.__tierPilotFilter || {q:"", tag:"", series:""};
  const filtered = rows.filter(r => {
    const c = charById.get(r.pilotId);
    if (st.tag && !holderTagIds(c).includes(Number(st.tag))) return false;
    if (st.series && !holderSeriesIds(c).includes(Number(st.series))) return false;
    if (st.q) {
      const qq = st.q.toLowerCase();
      const hay = `${r.pilotName} ${r.bestUnit || ""} ${r.bestWeapon || ""} ${tagNames(c || {}).join(" ")} ${(c?.series_set || []).map(s => seriesName.get(s.series_id) || "").join(" ")}`.toLowerCase();
      if (!hay.includes(qq)) return false;
    }
    return true;
  });
  const info = paginateList(filtered, "tier-pilot", st, 50);
  view.innerHTML = `<h2>Tier List Pilot — Pemenang per Senjata (${rows.length} pilot)</h2>
    <div class="mut" style="margin-bottom:10px;max-width:1100px">Diturunkan dari tier damage: pilot yang paling sering jadi yang terbaik (dari kandidat 30 stat tertinggi per tipe serangan), lalu damage tertinggi yang pernah dicapai. Ini bukan peringkat stat mentah — pilot dengan stat tinggi di tipe yang jarang dipakai bisa turun. Klik judul kolom untuk sortir.</div>
    <div class="filters"><div><label>Cari</label><input type="text" id="fQ" value="${esc(st.q||"")}" placeholder="Nama pilot / tag / series…"></div><div><label>Tag</label><select id="fTag">${tagOptions(st.tag)}</select></div><div><label>Series</label><select id="fSeries">${seriesOptions(st.series)}</select></div><span class="mut" id="cnt">${fmt(filtered.length)} baris</span></div>
    <table><thead><tr><th class="num">Rank</th><th>Pilot</th><th class="num">Rarity</th><th class="num">Menang (senjata)</th><th class="num">Unit tercakup</th><th class="num">Max Expected</th><th class="num">Rata-rata Menang</th><th>Terbaik di</th></tr></thead>
    <tbody id="tbody">${info.items.map(r => { const st = r.stats||{}; const c = charById.get(r.pilotId); return `<tr ${rowTagSeriesAttrs(c||{})}><td class="num">${r.rank}</td><td><a class="rowlink" href="#pilot/${r.pilotId}">${imgTag(r.icon)}${esc(r.pilotName)}</a><br><span class="mut">RNG ${fmt(st.max_ranged)} · MEL ${fmt(st.max_melee)} · DEF ${fmt(st.max_defense)} · REA ${fmt(st.max_reaction)} · AWK ${fmt(st.max_awaken)} · ${esc(c ? (c.series_set||[]).map(s=>seriesName.get(s.series_id)||("Series "+s.series_id)).join(", ") : "")}</span><div>${c?tagNames(c).map(t=>`<span class="tag">${esc(t)}</span>`).join(""):""}</div></td><td class="num">${stars(r.rarity)}</td><td class="num">${r.wins}</td><td class="num">${r.unitsCovered}</td><td class="num"><b>${fmt(r.maxExpected)}</b></td><td class="num">${fmt(r.avgExpected)}</td><td>${esc(r.bestUnit)} — ${esc(r.bestWeapon)}</td></tr>`; }).join("")}</tbody></table>
    ${pagerHtml("tier-pilot", info)}`;
  $("fQ").addEventListener("input", (ev) => { window.__tierPilotFilter = {q: ev.target.value, tag: $("fTag").value, series: $("fSeries").value}; renderTierPilot(); const el=$("fQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  $("fTag").addEventListener("change", (ev) => { window.__tierPilotFilter = {q: $("fQ").value, tag: ev.target.value, series: $("fSeries").value}; renderTierPilot(); });
  $("fSeries").addEventListener("change", (ev) => { window.__tierPilotFilter = {q: $("fQ").value, tag: $("fTag").value, series: ev.target.value}; renderTierPilot(); });
  enhanceTables();
}
function sspReleaseLines(u) {
  const sc = u?.ssp_config;
  if (!sc) return [];
  const releases = [...(sc.initial_release ? [sc.initial_release] : []), ...((sc.cores || []).flatMap(c => c.releases || []))];
  const lines = [];
  for (const rel of releases) {
    if (!rel) continue;
    if (rel.ability_change?.ability) lines.push(`Ability: ${esc((rel.ability_change.before_ability_id === 0 ? "(baru) " : "") + (rel.ability_change.ability?.detail?.name || rel.ability_change.ability?.id || ""))}`);
    if (rel.weapon_enhance) lines.push(`Weapon enhance → ${esc(weaponNameById.get(rel.weapon_enhance.target_weapon_id) || rel.weapon_enhance.target_weapon_id)}: +${esc(rel.weapon_enhance.effect_value)}`);
    if (rel.weapon_effect) { const t = rel.weapon_effect.weapon_trait?.trait || rel.weapon_effect.weapon_trait; lines.push(`Weapon effect → ${esc(weaponNameById.get(rel.weapon_effect.target_weapon_id) || rel.weapon_effect.target_weapon_id)}: ${esc(t?.desc || t?.name || "")}`); }
    if (rel.status_up) lines.push(`Status up type ${esc(rel.status_up.unit_status_type_index)}: +${esc(rel.status_up.effect_value)}`);
    if (rel.weapon_change) lines.push(`Weapon change: ${esc(rel.weapon_change.before_weapon_id || 0)} → ${esc(weaponNameById.get(rel.weapon_change.after_weapon_id) || rel.weapon_change.after_weapon_id || "")}`);
  }
  return lines;
}
function renderTierSsp() {
  setNav("tier-ssp");
  const st = window.__spSspFilter || {q:"", kind:"ssp", tag:"", series:"", rar:""};
  const all = DATA.units.filter(u => st.kind === "sp" ? u.rarity < 5 : !!u.ssp_config);
  const filtered = all.filter(u => {
    if (st.rar && String(u.rarity) !== String(st.rar)) return false;
    if (!holderMatchesTagSeries(u, st.tag, st.series)) return false;
    if (st.q) {
      const qq = st.q.toLowerCase();
      const releasesText = sspReleaseLines(u).map(x => x.replace(/<[^>]+>/g, "")).join(" ");
      if (!`${u.name} ${tagNames(u).join(" ")} ${seriesLabel(u)} ${releasesText}`.toLowerCase().includes(qq)) return false;
    }
    return true;
  }).sort((a, b) => (b.rarity - a.rarity) || a.name.localeCompare(b.name));
  const info = paginateList(filtered, "sp-ssp", st, 50);
  const isSp = st.kind === "sp";
  view.innerHTML = `<h2>SP &amp; SSP — Perubahan Unit</h2>
    <div class="mut" style="margin-bottom:10px;max-width:1100px">Bukan tier list — ini halaman referensi perubahan per unit. <b>SP</b> (rarity &lt; 5): stat SP dibandingkan stat Max biasa. <b>SSP</b> (unit dengan konfigurasi SSP): bonus stat SSP (awal → maks) dan isi release-nya (ganti/ubah ability &amp; senjata, weapon enhance/effect, status up). Klik nama unit untuk detail lengkap. Klik judul kolom untuk sortir halaman ini.</div>
    <div class="filters"><div><label>Cari</label><input type="text" id="fQ" value="${esc(st.q||"")}" placeholder="Unit / tag / series / isi release…"></div><div><label>Jenis</label><select id="fKind"><option value="ssp" ${st.kind==="ssp"?"selected":""}>SSP (unit dengan SSP)</option><option value="sp" ${st.kind==="sp"?"selected":""}>SP (rarity di bawah UR)</option></select></div><div><label>Rarity</label><select id="fRar">${rarityOptions(st.rar)}</select></div><div><label>Tag</label><select id="fTag">${tagOptions(st.tag)}</select></div><div><label>Series</label><select id="fSeries">${seriesOptions(st.series)}</select></div><span class="mut" id="cnt">${fmt(filtered.length)} unit</span></div>
    <table><thead><tr><th>Unit</th><th class="num">Rarity</th>${isSp ? `<th class="num">HP Max → SP</th><th class="num">ATK Max → SP</th><th class="num">DEF Max → SP</th><th class="num">MOB Max → SP</th>` : `<th>Bonus SSP (awal → maks)</th><th>Release SSP</th>`}<th>SSP?</th></tr></thead>
    <tbody id="tbody">${info.items.map(u => {
      const stt = u.stats || {};
      const sc = u.ssp_config;
      const ss = sc?.stats || {};
      const sspBonus = sc ? `HP +${fmt(ss.ssp_hp)} → +${fmt(ss.ssp_max_hp)} · ATK +${fmt(ss.ssp_attack)} → +${fmt(ss.ssp_max_attack)} · DEF +${fmt(ss.ssp_defense)} → +${fmt(ss.ssp_max_defense)} · MOB +${fmt(ss.ssp_mobility)} → +${fmt(ss.ssp_max_mobility)} · EN +${fmt(ss.ssp_en)} → +${fmt(ss.ssp_max_en)}` : "—";
      const relLines = sspReleaseLines(u);
      return `<tr ${rowTagSeriesAttrs(u)}><td><a class="rowlink" href="#unit/${u.id}">${imgTag(u.icon)}${esc(u.name)}</a> ${roleBadge(u.role)} <span class="mut">${esc(seriesLabel(u))}</span><div>${tagNames(u).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</div></td><td class="num">${stars(u.rarity)}</td>${isSp ? `<td class="num">${fmt(stt.max_hp)} → <b>${fmt(stt.sp_max_hp)}</b></td><td class="num">${fmt(stt.max_attack)} → <b>${fmt(stt.sp_max_attack)}</b></td><td class="num">${fmt(stt.max_defense)} → <b>${fmt(stt.sp_max_defense)}</b></td><td class="num">${fmt(stt.max_mobility)} → <b>${fmt(stt.sp_max_mobility)}</b></td>` : `<td>${esc(sspBonus)}</td><td>${relLines.length ? relLines.map(x=>`<div>• ${x}</div>`).join("") : '<span class="mut">—</span>'}</td>`}<td>${u.ssp_config ? pill("SSP") : ""}</td></tr>`;
    }).join("") || '<tr><td colspan="8" class="mut">Tidak ada unit yang cocok.</td></tr>'}</tbody></table>
    ${pagerHtml("sp-ssp", info)}`;
  const readSt = () => ({q: $("fQ").value, kind: $("fKind").value, rar: $("fRar").value, tag: $("fTag").value, series: $("fSeries").value});
  $("fQ").addEventListener("input", (ev) => { window.__spSspFilter = {...readSt(), q: ev.target.value}; renderTierSsp(); const el=$("fQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  $("fKind").addEventListener("change", () => { window.__spSspFilter = readSt(); renderTierSsp(); });
  $("fRar").addEventListener("change", () => { window.__spSspFilter = readSt(); renderTierSsp(); });
  $("fTag").addEventListener("change", () => { window.__spSspFilter = readSt(); renderTierSsp(); });
  $("fSeries").addEventListener("change", () => { window.__spSspFilter = readSt(); renderTierSsp(); });
  enhanceTables();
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

function num(el, def = 0) { const v = parseFloat(el?.value); return Number.isFinite(v) ? v : def; }
function teamSettingsFromDOM() {
  // Tanpa panel setting pertarungan: nilai tetap seperti default kalkulator
  // (Ground, weapon Lv5, LB3, SP+SSP aktif, skills/conditional nonaktif,
  // conditional weapon effect aktif, vigor default, tanpa buff manual).
  return {
    spMode: true, sspMode: true,
    applySkills: false, applyConditionalPassive: false,
    applyConditionalWeaponEffect: true,
    weaponLevel: 5,
    atkLimitBreak: "3", defLimitBreak: "3",
    vigorAtk: "default", vigorDef: "default",
    isDefending: false,
    buffPctAtk: 0, buffFlatAtk: 0, buffPctDef: 0, buffFlatDef: 0,
    targetRate: 0,
    selectedAttributes: {physical:false, beam:false, special:false},
    poolTop: 250,
    terrain: "ground", strategy: "damage",
  };
}
function enemyUnitProxy(e) {
  const st = {hp:e.hp, en:100, attack:e.atk, defense:e.def, mobility:e.mob, movement:e.mov || 5, max_hp:e.hp, max_en:100, max_attack:e.atk, max_defense:e.def, max_mobility:e.mob, max_movement:e.mov || 5, sp_hp:e.hp, sp_en:100, sp_attack:e.atk, sp_defense:e.def, sp_mobility:e.mob, sp_movement:e.mov || 5, sp_max_hp:e.hp, sp_max_en:100, sp_max_attack:e.atk, sp_max_defense:e.def, sp_max_mobility:e.mob, sp_max_movement:e.mov || 5};
  const base = unitById.get(e.unitId);
  if (base) return {...base, stats:st, abilities:[], skills:[]};
  return {id:e.unitId, rarity:e.unitRarity || 3, role:e.unitRole || 0, body_type:e.unitBodyType || 0, name:e.unitName || "Musuh", icon:e.unitIcon || "", stats:st, abilities:[], skills:[], tags:[], series_set:[], mechanism:[]};
}
function enemyPilotProxy(e) {
  const st = {ranged:100, melee:100, defense:e.charDef, reaction:e.charRea, awaken:100, max_ranged:100, max_melee:100, max_defense:e.charDef, max_reaction:e.charRea, max_awaken:100, sp_ranged:100, sp_melee:100, sp_defense:e.charDef, sp_reaction:e.charRea, sp_awaken:100, sp_max_ranged:100, sp_max_melee:100, sp_max_defense:e.charDef, sp_max_reaction:e.charRea, sp_max_awaken:100};
  const base = charById.get(e.charId);
  if (base) return {...base, stats:st, abilities:[], skills:[]};
  return {id:e.charId || 0, rarity:3, role:0, name:e.charName || "Pilot Musuh", icon:e.charIcon || "", stats:st, abilities:[], skills:[], tags:[], series_set:[]};
}
function resolveTeamDefender(settings) {
  let defenderUnit = DEF_UNIT, defenderPilot = DEF_CHAR, defIsDummy = true;
  let label = "Dummy (Char DEF 1000 / Unit DEF 10000)";
  const sel = window.__teamEnemy;
  if (sel && sel.enemy) {
    defIsDummy = false;
    defenderUnit = enemyUnitProxy(sel.enemy);
    defenderPilot = enemyPilotProxy(sel.enemy);
    label = `${sel.enemy.unitName} Lv${sel.enemy.level} · ${sel.enemy.charName || "-"} — ${sel.stageTitle} [${sel.category}]`;
  }
  const defVigorEff = (defenderUnit && defenderPilot) ? E.effectiveVigor(defenderPilot, defenderUnit, "defender", {applySkills:settings.applySkills, spMode:settings.spMode, applyConditionalPassive:settings.applyConditionalPassive, battleAction:settings.isDefending ? "SupportDefense" : undefined, selectedVigor:settings.vigorDef}) : "mid";
  return {defenderUnit, defenderPilot, defIsDummy, defVigorEff, label};
}
function teamSlotsState() {
  if (!window.__teamSlots) window.__teamSlots = Array.from({length:5}, () => ({unitId:"", pilotId:"", weaponId:"", modId:"", lb:"3"}));
  return window.__teamSlots;
}
function condMatchesUnit(cond, unit, pilot) {
  if (!cond) return true;
  if (cond.unit_ids && !E.parseCsvInts(cond.unit_ids).includes(unit.id)) return false;
  if (cond.unit_tags && !holderTagIds(unit).some(id => E.parseCsvInts(cond.unit_tags).includes(id))) return false;
  if (cond.unit_series && !holderSeriesIds(unit).some(id => E.parseCsvInts(cond.unit_series).includes(id))) return false;
  if (cond.unit_role && unit.role !== parseInt(cond.unit_role, 10)) return false;
  if (cond.unit_size && unit.body_type !== parseInt(cond.unit_size, 10)) return false;
  if (cond.character_tags_id && pilot && !holderTagIds(pilot).some(id => E.parseCsvInts(cond.character_tags_id).includes(id))) return false;
  if (cond.character_series_id && pilot && !holderSeriesIds(pilot).some(id => E.parseCsvInts(cond.character_series_id).includes(id))) return false;
  if (cond.character_ids && pilot && !E.parseCsvInts(cond.character_ids).includes(pilot.id)) return false;
  return true;
}
function allyBuffsForSlot(slotIdx, allSlots) {
  const slots = allSlots || teamSlotsState();
  const me = slots[slotIdx];
  const myUnit = me?.unitId ? unitById.get(Number(me.unitId)) : null;
  if (!myUnit) return {atkPct:0, defPct:0, sources:[]};
  let atkPct = 0, defPct = 0;
  const sources = [];
  const add = (src, label) => { sources.push({src, label}); };
  slots.forEach((s, si) => {
    if (si === slotIdx || !s.unitId) return;
    const srcUnit = unitById.get(Number(s.unitId));
    const srcPilot = s.pilotId ? charById.get(Number(s.pilotId)) : null;
    const isSp = (srcPilot?.rarity || 5) < 5;
    const collect = (abilities, srcName) => {
      for (const w of abilities || []) {
        for (const pack of [w.ability, w.ability_sp]) {
          if (!pack?.traits) continue;
          for (const tw of pack.traits) {
            const t = tw.trait || tw;
            if (!t || t.trait_type !== 13) continue;
            const tc = t.target_condition || {};
            if (tc.target !== "SameGroup") continue;
            if (!condMatchesUnit(t.active_condition, srcUnit, srcPilot)) continue;
            if (!condMatchesUnit(tc, myUnit, null)) continue;
            for (const g of (t.granted_trait_set || [])) {
              const it = g.trait || g;
              if (!it) continue;
              if (it.trait_type === 7) { atkPct += it.trait_value || 0; add(srcName, `ATK +${it.trait_value}%`); }
              else if (it.trait_type === 9) { defPct += it.trait_value || 0; add(srcName, `DEF +${it.trait_value}%`); }
            }
          }
        }
      }
    };
    if (srcPilot) collect(srcPilot.abilities, srcPilot.name);
    if (srcUnit) collect(srcUnit.abilities, srcUnit.name);
    void isSp;
  });
  // Buff per-unit se-skuad untuk pilot slot ini sendiri (type 7, desc menyebut squad):
  // "For each unit in the same squad with specified tags, increase ATK by X% (up to Y%)"
  const myPilot = me.pilotId ? charById.get(Number(me.pilotId)) : null;
  if (myPilot && myUnit) {
    const squadUnits = slots.map(s => s.unitId ? unitById.get(Number(s.unitId)) : null).filter(Boolean);
    for (const w of myPilot.abilities || []) {
      for (const pack of [w.ability, w.ability_sp]) {
        if (!pack?.traits) continue;
        for (const tw of pack.traits) {
          const t = tw.trait || tw;
          if (!t || t.trait_type !== 7) continue;
          const desc = String(t.desc || "").toLowerCase();
          if (!desc.includes("squad")) continue;
          if (!condMatchesUnit(t.active_condition, myUnit, myPilot)) continue;
          const tc = t.target_condition || {};
          const matched = squadUnits.filter(u => condMatchesUnit(tc.target === "SameGroup" ? tc : null, u, null)).length;
          const capM = String(t.desc || "").match(/up to (\d+)%/i);
          const cap = capM ? Number(capM[1]) : Math.max(0, (t.trait_value || 0) * 5);
          const inc = Math.min(cap, matched * (t.trait_value || 0));
          if (inc > 0) { atkPct += inc; add(myPilot.name, `ATK +${inc}% (${matched} unit se-skuad)`); }
        }
      }
    }
  }
  return {atkPct, defPct, sources};
}
function computeSlotDamage(slot, settings, supporter, lb, defender, activeDebuffs = null, allyBuff = null) {
  const unit = slot.unitId ? unitById.get(Number(slot.unitId)) : null;
  if (!unit) return null;
  const pilot = charById.get(Number(slot.pilotId)) || null;
  const weapons = E.attackerWeaponsOf(unit);
  const weapon = weapons.find(w => String(w.id) === String(slot.weaponId)) || weapons[0] || null;
  const modRaw = slot.modId ? modById.get(Number(slot.modId)) : null;
  const mod = (modRaw && modCompatible(unit, modRaw)) ? modRaw : null;
  const appliedDebuffs = activeDebuffs ? [...activeDebuffs.values()] : [];
  const defMods = [];
  for (const d of appliedDebuffs) {
    if (d.kind === "DEF Down") defMods.push({type:"def", value:-d.value});
    else if (d.kind === "MOB Down") defMods.push({type:"mobility", value:-d.value});
  }
  const ownDebuffs = weapon ? weaponDebuffsCached(weapon) : null;
  const useRow = usefulnessByUnit.get(unit.id);
  if (!pilot || !weapon) return {unit, pilot, weapon, mod, appliedDebuffs, ownDebuffs, expected:0, noncrit:0, crit:0, critRate:0, unusable:true, usefulness: useRow?.usefulnessScore ?? 0, suppMatch:false, role: unit.role};
  if (!E.isWeaponUsable(weapon, settings.terrain)) return {unit, pilot, weapon, mod, appliedDebuffs, ownDebuffs, expected:0, noncrit:0, crit:0, critRate:0, unusable:true, usefulness: useRow?.usefulnessScore ?? 0, suppMatch:false, role: unit.role};
  const suppBonus = E.supporterBonuses(supporter, lb, unit, DATA.supporterGrowth);
  const allyAtkPct = allyBuff?.atkPct || 0;
  const unitStats = E.attackerUnitStats(unit, {
    limitBreak: String(slot.lb ?? settings.atkLimitBreak), spMode: settings.spMode, applyConditionalPassive: settings.applyConditionalPassive, character: pilot,
    statBuffPercent: settings.buffPctAtk + suppBonus.statPercent + allyAtkPct, statBuffFlat: settings.buffFlatAtk + suppBonus.atkFlat,
    sspMode: settings.sspMode, statModifiers: [], isNpc: false, applySkills: settings.applySkills,
  });
  const weaponStats = E.weaponPower(weapon, settings.weaponLevel, settings.applyConditionalWeaponEffect, false, 0, settings.sspMode, unit.ssp_config);
  if (weaponStats.power === null) return {unit, pilot, weapon, mod, appliedDebuffs, ownDebuffs, expected:0, noncrit:0, crit:0, critRate:0, unusable:true, usefulness: useRow?.usefulnessScore ?? 0, suppMatch:false, role: unit.role};
  const defStats = E.defenderStats({
    character: defender.defenderPilot, unit: defender.defenderUnit, spMode: settings.spMode, limitBreak: settings.defLimitBreak, applyConditionalPassive: settings.applyConditionalPassive,
    battleAction: settings.isDefending ? "SupportDefense" : undefined, statBuffPercent: settings.buffPctDef, statBuffFlat: settings.buffFlatDef, sspMode: settings.sspMode, applySkills: settings.applySkills,
    attackerWeapon: weapon, weaponLevel: settings.weaponLevel, applyConditionalWeaponEffect: settings.applyConditionalWeaponEffect,
    mod: null, statModifiers: defMods, isNpc: !defender.defIsDummy, attackerSspConfig: unit.ssp_config,
    defenderVigor: defender.defVigorEff, multiPhaseBuff: false,
  });
  const atkVigorEff = E.effectiveVigor(pilot, unit, "attacker", {applySkills:settings.applySkills, spMode:settings.spMode, applyConditionalPassive:settings.applyConditionalPassive, battleAction:undefined, selectedVigor:settings.vigorAtk});
  const run = (isCritical) => E.scenarioDamage({
    character: pilot, attackerWeapon: weapon, attackerUnit: unit, attackerUnitStats: unitStats, weaponStats,
    defenderStats: defStats, defenderCharacter: defender.defenderPilot, defenderUnit: defender.defenderUnit,
    selectedVigor: atkVigorEff, isCritical, targetDamageCorrectionRate: settings.targetRate,
    selectedAttributes: settings.selectedAttributes, weaponLevel: settings.weaponLevel,
    isDefending: settings.isDefending, battleAction: undefined, applyConditionalPassive: settings.applyConditionalPassive, applySkills: settings.applySkills,
    selectedMod: mod, selectedDefenderMod: null, attackerStatModifiers: [], defenderStatModifiers: [],
    isAttackerNpc: false, terrainMultiplier: E.terrainMultiplier(weapon, settings.terrain), spMode: settings.spMode,
    multiPhaseBuff: E.hasMultiPhaseBuff(pilot.abilities, pilot, settings.spMode),
    defenderMultiPhaseBuff: false, defenderVigor: defender.defVigorEff,
  });
  const nc = run(false);
  const cr = run(true);
  const critRate = nc.critRate ?? 0;
  const expected = Math.round((nc.damage||0) * (1 - critRate/100) + (cr.damage||0) * (critRate/100));
  let suppMatch = false;
  if (supporter) {
    const lbRow = (supporter.lb_skills || []).find(x => x.limit_break_step === lb) || (supporter.lb_skills || [])[0];
    suppMatch = (lbRow?.leader_skill?.skills || []).some(sk => sk.trait_content?.trait_value?.trait_type === 9 && E.supporterConditionList(sk.trait_condition, unit));
  }
  return {unit, pilot, weapon, mod, appliedDebuffs, ownDebuffs, allyBuff, expected, noncrit: nc.damage, crit: cr.damage, critRate, usefulness: useRow?.usefulnessScore ?? 0, survivePct: useRow?.survivePct ?? 0, utilityPct: useRow?.utilityPct ?? 0, role: unit.role, suppMatch, suppBonus, unusable:false};
}
function openPickerModal(titleHtml, opts = {}) {
  const picker = document.getElementById("teamPicker");
  if (!picker) return null;
  picker.className = "modalwrap";
  picker.style.display = "flex";
  const showTag = opts.tag !== false;
  const showSeries = opts.series !== false;
  const showRar = opts.rarity !== false;
  const showRole = opts.role !== false;
  const showAttr = opts.attr === true;
  const showSort = opts.sort === true;
  const showDebuff = opts.debuff === true;
  picker.dataset.role = "";
  picker.dataset.attrPick = "";
  picker.dataset.sortPick = "default";
  picker.dataset.debuffPick = "";
  picker.dataset.page = "1";
  picker.innerHTML = `<div class="modalcard">
    <div style="display:flex;justify-content:space-between;align-items:center"><b>${titleHtml}</b><button type="button" class="btn" style="padding:4px 10px;font-size:12px" data-team-pick-close="1">Tutup ×</button></div>
    <div class="filters" style="margin-top:8px">
      <div><label>Nama</label><input type="text" id="teamPickQ" placeholder="Nama / model / kelas…"></div>
      ${showTag ? `<div id="teamPickTagWrap"><label>Tag</label><input type="text" id="teamPickTag" placeholder="Cari tag…"></div>` : ""}
      ${showSeries ? `<div id="teamPickSeriesWrap"><label>Series</label><input type="text" id="teamPickSeries" placeholder="Cari series…"></div>` : ""}
      ${showRar ? `<div id="teamPickRarWrap"><label>Rarity</label><select id="teamPickRar">${rarityOptions("")}</select></div>` : ""}
      ${showRole ? `<div id="teamPickRoleWrap"><label>Kelas</label><div class="lbrow"><button type="button" class="lbpill pickrole on" data-pick-role="">Semua</button><button type="button" class="lbpill pickrole" data-pick-role="1"><span class="role1">${ROLE_META[1].svg}</span>Attack</button><button type="button" class="lbpill pickrole" data-pick-role="3"><span class="role3">${ROLE_META[3].svg}</span>Support</button><button type="button" class="lbpill pickrole" data-pick-role="2"><span class="role2">${ROLE_META[2].svg}</span>Defend</button></div></div>` : ""}
      ${showAttr ? `<div id="teamPickAttrWrap"><label>Atribut Senjata</label><div class="lbrow"><button type="button" class="lbpill on" data-pick-attr="">Semua</button><button type="button" class="lbpill" data-pick-attr="1">Physical</button><button type="button" class="lbpill" data-pick-attr="2">Beam</button><button type="button" class="lbpill" data-pick-attr="3">Special</button></div></div>` : ""}
      ${showSort ? `<div id="teamPickSortWrap"><label>Urutkan</label><div class="lbrow"><button type="button" class="lbpill on" data-pick-sort="default">Default</button><button type="button" class="lbpill" data-pick-sort="damage">Damage Tertinggi</button><button type="button" class="lbpill" data-pick-sort="debuff">Debuff Tertinggi</button><button type="button" class="lbpill" data-pick-sort="name">Nama A–Z</button></div></div>` : ""}
      ${showDebuff ? `<div id="teamPickDebuffWrap"><label>Jenis Debuff</label><div class="lbrow"><button type="button" class="lbpill on" data-pick-debuff="">Semua</button><button type="button" class="lbpill" data-pick-debuff="def down">DEF Down</button><button type="button" class="lbpill" data-pick-debuff="atk down">ATK Down</button><button type="button" class="lbpill" data-pick-debuff="mob down">MOB Down</button><button type="button" class="lbpill" data-pick-debuff="acc down">ACC Down</button><button type="button" class="lbpill" data-pick-debuff="beam power down">Beam Power Down</button><button type="button" class="lbpill" data-pick-debuff="physical power down">Physical Power Down</button><button type="button" class="lbpill" data-pick-debuff="special power down">Special Power Down</button></div></div>` : ""}
      <span class="mut" id="teamPickCnt"></span>
    </div>
    <div id="teamPickGrid" class="pickgrid"></div>
    <div id="teamPickPager" class="pager" style="display:none"></div>
  </div>`;
  return picker;
}
function pickerTagSeries() {
  return { tag: (document.getElementById("teamPickTag")?.value || "").trim().toLowerCase(), series: (document.getElementById("teamPickSeries")?.value || "").trim().toLowerCase() };
}
function pickerPaginate(list, label) {
  const pickerEl = document.getElementById("teamPicker");
  const pageSize = 48;
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  let page = Number(pickerEl?.dataset.page || 1);
  if (!Number.isFinite(page) || page < 1) page = 1;
  if (page > totalPages) page = totalPages;
  if (pickerEl) pickerEl.dataset.page = String(page);
  const pagerEl = document.getElementById("teamPickPager");
  if (pagerEl) {
    if (list.length) {
      pagerEl.style.display = "";
      pagerEl.innerHTML = `<button type="button" class="pagerbtn" data-pick-page-prev="1" ${page<=1?"disabled":""}>← Sebelumnya</button><span>Halaman <b>${page}</b> dari ${fmt(totalPages)} · ${fmt(list.length)} ${label}</span><button type="button" class="pagerbtn" data-pick-page-next="1" ${page>=totalPages?"disabled":""}>Berikutnya →</button>`;
    } else {
      pagerEl.style.display = "none";
      pagerEl.innerHTML = "";
    }
  }
  return {shown: list.slice((page - 1) * pageSize, page * pageSize), page, totalPages};
}
function closeTeamPicker() {
  const picker = document.getElementById("teamPicker");
  if (picker) picker.style.display = "none";
}
function openTeamPicker(slotIndex) {
  const picker = openPickerModal(`Pilih unit untuk Slot ${slotIndex + 1}`, {attr:true, sort:true, debuff:true});
  if (!picker) return;
  picker.dataset.slot = String(slotIndex);
  picker.dataset.mode = "unit";
  const note = document.createElement("p");
  note.className = "mut";
  note.style.cssText = "margin:4px 0 8px";
  note.textContent = "Klik gambar unit untuk memasangnya ke slot ini. Isi box Nama, Tag, dan Series masing-masing sendiri; saring Kelas (Attack/Support/Defend), Atribut Senjata (Physical/Beam/Special), dan Jenis Debuff (DEF/ATK/MOB/ACC Down, Beam/Physical/Special Power Down); lalu Urutkan — termasuk Debuff Tertinggi (skor = total % debuff trait senjata Lv5 + 10 per debuff flat MP/MOV/range, dari senjata terbaik unit). Pilot & senjata default akan terisi otomatis.";
  const shipDef = supporterDefaultUnitSearch();
  if (shipDef && (shipDef.tag || shipDef.series)) {
    const tagEl = document.getElementById("teamPickTag"), serEl = document.getElementById("teamPickSeries");
    if (tagEl && shipDef.tag) tagEl.value = shipDef.tag;
    if (serEl && shipDef.series) serEl.value = shipDef.series;
    note.textContent += ` Tag/Series awal diisi dari kapal terpilih (${shipDef.supporter.name})${shipDef.tag ? ` — Tag: ${shipDef.tag}` : ""}${shipDef.series ? ` · Series: ${shipDef.series}` : ""} (kosongkan box-nya untuk melepas).`;
  }
  document.getElementById("teamPickGrid")?.before(note);
  renderTeamPickerGrid();
  document.getElementById("teamPickQ")?.focus();
}
function renderTeamPickerGrid() {
  const grid = document.getElementById("teamPickGrid");
  if (!grid) return;
  const q = (document.getElementById("teamPickQ")?.value || "").toLowerCase();
  const rar = document.getElementById("teamPickRar")?.value || "";
  const {tag, series} = pickerTagSeries();
  const pickerEl = document.getElementById("teamPicker");
  const rolePick = pickerEl?.dataset.role || "";
  const attrPick = pickerEl?.dataset.attrPick || "";
  const sortPick = pickerEl?.dataset.sortPick || "default";
  const debuffPick = pickerEl?.dataset.debuffPick || "";
  const sorted = [...DATA.units];
  const list = sorted.filter(u => (!rar || String(u.rarity) === String(rar)) && (!rolePick || String(u.role) === String(rolePick)) && (!attrPick || unitWeaponAttrCodes(u).includes(Number(attrPick))) && (!debuffPick || unitHasDebuffType(u, debuffPick)) && (!tag || tagNames(u).some(t=>t.toLowerCase().includes(tag))) && (!series || seriesLabel(u).toLowerCase().includes(series)) && (!q || u.name.toLowerCase().includes(q) || (u.models||"").toLowerCase().includes(q) || String(u.id).includes(q) || roleMatchesSearch(u.role, q) || unitWeaponAttrNames(u).some(t=>t.toLowerCase().includes(q)) || unitDebuffInfo(u).labels.some(t=>t.toLowerCase().includes(q))));
  if (sortPick === "damage") list.sort((a,b) => ((usefulnessByUnit.get(b.id)?.expected ?? 0) - (usefulnessByUnit.get(a.id)?.expected ?? 0)) || a.name.localeCompare(b.name));
  else if (sortPick === "debuff") list.sort((a,b) => (unitDebuffInfo(b).score - unitDebuffInfo(a).score) || ((usefulnessByUnit.get(b.id)?.expected ?? 0) - (usefulnessByUnit.get(a.id)?.expected ?? 0)) || a.name.localeCompare(b.name));
  else if (sortPick === "name") list.sort((a,b) => a.name.localeCompare(b.name));
  else list.sort((a,b) => (b.rarity - a.rarity) || a.name.localeCompare(b.name));
  const {shown} = pickerPaginate(list, "unit");
  const cnt = document.getElementById("teamPickCnt");
  if (cnt) cnt.textContent = `${list.length} unit`;
  grid.innerHTML = shown.map(u => { const deb = unitDebuffInfo(u); const attrs = unitWeaponAttrNames(u); return `<button type="button" class="pickbtn" data-team-choose="${u.id}" title="${esc(u.name)}">${imgTag(u.icon, "pickimg")}<span>${esc(u.name)}</span><span>${roleBadge(u.role)}</span><span class="mut">${stars(u.rarity)} ${esc(u.models||"")}</span>${attrs.length?`<span class="mut">${esc(attrs.join(" / "))}</span>`:""}${deb.score?`<span class="mut">Debuff Lv5 (skor ${deb.score}): ${esc(deb.labels.join(" · "))}</span>`:""}<span class="mut">${esc(seriesLabel(u))}</span><span>${tagNames(u).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</span></button>`; }).join("") || '<p class="mut">Tidak ada unit yang cocok.</p>';
}
function openPilotPicker(slotIndex) {
  const picker = openPickerModal(`Pilih pilot untuk Slot ${slotIndex + 1}`);
  if (!picker) return;
  picker.dataset.slot = String(slotIndex);
  picker.dataset.mode = "pilot";
  const note = document.createElement("p");
  note.className = "mut";
  note.style.cssText = "margin:4px 0 8px";
  note.textContent = "Isi box Nama, Tag, dan Series masing-masing sendiri, dan/atau pilih tombol Kelas Attack/Support/Defend (boleh dikombinasikan). Pilot yang sudah dipakai di slot lain tidak muncul di sini — satu pilot hanya bisa membawa satu unit dalam tim.";
  document.getElementById("teamPickGrid")?.before(note);
  renderPilotPickerGrid();
  document.getElementById("teamPickQ")?.focus();
}
function renderPilotPickerGrid() {
  const grid = document.getElementById("teamPickGrid");
  if (!grid) return;
  const q = (document.getElementById("teamPickQ")?.value || "").toLowerCase();
  const rar = document.getElementById("teamPickRar")?.value || "";
  const {tag, series} = pickerTagSeries();
  const rolePick = document.getElementById("teamPicker")?.dataset.role || "";
  const pickerEl = document.getElementById("teamPicker");
  const curSlot = Number(pickerEl?.dataset.slot);
  const usedPilots = new Set(teamSlotsState().filter((s, si) => si !== curSlot && s.pilotId).map(s => Number(s.pilotId)));
  const playable = DATA.characters.filter(c => c.is_playable !== false).sort((a,b) => (b.rarity - a.rarity) || a.name.localeCompare(b.name));
  const list = playable.filter(c => !usedPilots.has(Number(c.id)) && (!rar || String(c.rarity) === String(rar)) && (!rolePick || String(c.role) === String(rolePick)) && (!tag || tagNames(c).some(t=>t.toLowerCase().includes(tag))) && (!series || (c.series_set||[]).some(sx=>(seriesName.get(sx.series_id)||"").toLowerCase().includes(series))) && (!q || c.name.toLowerCase().includes(q) || roleMatchesSearch(c.role, q)));
  const {shown} = pickerPaginate(list, "pilot");
  const cnt = document.getElementById("teamPickCnt");
  if (cnt) cnt.textContent = `${list.length} pilot`;
  grid.innerHTML = shown.map(c => `<button type="button" class="pickbtn" data-team-choose-pilot="${c.id}" title="${esc(c.name)}">${imgTag(c.icon, "pickimg")}<span>${esc(c.name)}</span><span>${roleBadge(c.role)}</span><span class="mut">${stars(c.rarity)} RNG ${fmt(c.stats?.max_ranged)} · MEL ${fmt(c.stats?.max_melee)} · AWK ${fmt(c.stats?.max_awaken)}</span><span class="mut">${esc((c.series_set||[]).map(s=>seriesName.get(s.series_id)||("Series "+s.series_id)).join(", "))}</span><span>${tagNames(c).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</span></button>`).join("") || '<p class="mut">Tidak ada pilot yang cocok.</p>';
}
function openWeaponPicker(slotIndex) {
  const slot = teamSlotsState()[slotIndex];
  const unit = slot.unitId ? unitById.get(Number(slot.unitId)) : null;
  if (!unit) { openTeamPicker(slotIndex); return; }
  const picker = openPickerModal(`Pilih senjata — ${esc(unit.name)} (Slot ${slotIndex + 1})`, {tag:false, series:false, rarity:false, role:false});
  if (!picker) return;
  picker.dataset.slot = String(slotIndex);
  picker.dataset.mode = "weapon";
  renderWeaponPickerGrid(unit, slot);
  document.getElementById("teamPickQ")?.focus();
}
function renderWeaponPickerGrid(unit, slot) {
  const grid = document.getElementById("teamPickGrid");
  if (!grid || !unit) return;
  const q = (document.getElementById("teamPickQ")?.value || "").toLowerCase();
  const weapons = E.attackerWeaponsOf(unit);
  const list = weapons.filter(w => !q || w.name.toLowerCase().includes(q));
  const cnt = document.getElementById("teamPickCnt");
  if (cnt) cnt.textContent = `${list.length} senjata`;
  grid.innerHTML = list.map(w => {
    const ws = w.weapon_status || {};
    const t5 = weaponTraitsLv5(w);
    return `<button type="button" class="pickbtn weaponpick ${String(slot.weaponId)===String(w.id)?"on":""}" data-team-choose-weapon="${w.id}" title="${esc(w.name)}"><span><b>${esc(w.name)}</b> ${w.type===2?pill("EX"):''} ${w.type===3?pill("MAP?"):''}</span><span class="mut">Pow Lv1 ${fmt(ws.power)} → Lv5 ${fmt(weaponPowerLv5(w))} · EN ${fmt(ws.en)} · Hit ${fmt(ws.hit_rate)}% · Crit ${fmt(ws.critical_rate)}%</span><span class="mut">${esc(atkNames(w.attack_attr))} / ${esc(attrNames(w.weapon_attr))} · range ${ws.range_min ?? "-"}–${ws.range_max ?? "-"}</span>${t5.length?`<span class="mut">${t5.map(t=>esc(t.name||t.desc||"")).join(" · ")}</span>`:""}</button>`;
  }).join("") || '<p class="mut">Tidak ada senjata yang cocok.</p>';
}
function openModPicker(slotIndex) {
  const slot = teamSlotsState()[slotIndex];
  const unit = slot.unitId ? unitById.get(Number(slot.unitId)) : null;
  if (!unit) { openTeamPicker(slotIndex); return; }
  const picker = openPickerModal(`Pilih Option Part — ${esc(unit.name)} (Slot ${slotIndex + 1})`, {series:false, role:false, attr:false, sort:false, debuff:false});
  if (!picker) return;
  picker.dataset.slot = String(slotIndex);
  picker.dataset.mode = "mod";
  const note = document.createElement("p");
  note.className = "mut";
  note.style.cssText = "margin:4px 0 8px";
  note.textContent = "Hanya Option Part yang cocok dengan unit ini yang muncul: mod khusus series-nya, mod dengan tag yang dimiliki unit, atau mod bebas untuk semua unit. Isi box Nama/Tag sendiri bila perlu. Efek damage%-nya dihitung engine sebagai selectedMod.";
  document.getElementById("teamPickGrid")?.before(note);
  renderModPickerGrid(unit, slot);
  document.getElementById("teamPickQ")?.focus();
}
function renderModPickerGrid(unit, slot) {
  const grid = document.getElementById("teamPickGrid");
  if (!grid || !unit || !slot) return;
  const q = (document.getElementById("teamPickQ")?.value || "").trim().toLowerCase();
  const rar = document.getElementById("teamPickRar")?.value || "";
  const {tag} = pickerTagSeries();
  const list = [...DATA.mods].filter(m => modCompatible(unit, m) && (!rar || String(m.rarity) === String(rar)) && (!tag || tagNames(m).some(t=>t.toLowerCase().includes(tag))) && (!q || m.name.toLowerCase().includes(q) || (m.set || []).some(e=>((e.trait?.desc || e.trait?.name || "").toLowerCase().includes(q))))).sort((a,b)=>(b.rarity-a.rarity)||a.name.localeCompare(b.name));
  const {shown, page} = pickerPaginate(list, "option part cocok");
  const cnt = document.getElementById("teamPickCnt");
  if (cnt) cnt.textContent = `${list.length} option part cocok`;
  const cur = slot.modId || "";
  grid.innerHTML = (page === 1 ? `<button type="button" class="pickbtn ${!cur?"on":""}" data-team-choose-mod="" title="Tanpa Option Part"><span class="slotempty" style="width:auto;height:auto;min-height:72px">—<br>Tanpa<br>Option Part</span></button>` : "") + shown.map(m => {
    const req = modRequirement(m);
    const traits = (m.set || []).map(e=>e.trait).filter(Boolean).map(t=>t.desc || t.name || "").filter(Boolean);
    return `<button type="button" class="pickbtn weaponpick ${String(cur)===String(m.id)?"on":""}" data-team-choose-mod="${m.id}" title="${esc(m.name)}"><span><b>${esc(m.name)}</b></span><span class="mut">${stars(m.rarity)} · Cocok: ${esc(req.label)}</span><span>${tagNames(m).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</span>${traits.length?`<span class="mut">${esc(traits.join(" · "))}</span>`:""}</button>`;
  }).join("") || '<p class="mut">Tidak ada Option Part yang cocok dengan unit ini.</p>';
}
function renderTeamEnemyBtn() {
  const btn = document.getElementById("teamEnemyBtn");
  const nameEl = document.getElementById("teamEnemyName");
  if (!btn) return;
  const sel = window.__teamEnemy;
  const e = sel?.enemy;
  const icon = e ? (e.unitIcon || unitById.get(e.unitId)?.icon || "") : "";
  btn.innerHTML = e ? imgTag(icon, "slotimg") : `<span class="slotempty">＋<br>Pilih Musuh</span>`;
  if (nameEl) nameEl.innerHTML = e ? `<b>${esc(e.unitName)}</b> <span class="mut">Lv${esc(e.level)} · ${esc(e.charName || "-")} · DEF ${fmt(e.def)} · MOB ${fmt(e.mob)} · Char DEF ${fmt(e.charDef)} · ${esc(sel.stageTitle)} [${esc(sel.category)}]</span>` : `<span class="mut">Dummy (Char DEF 1000 / Unit DEF 10000) — klik gambar untuk memilih musuh dari stage/event</span>`;
}
function openEnemyPicker() {
  const picker = openPickerModal(`Pilih musuh target`, {tag:false, role:false, attr:false, sort:false, debuff:false});
  if (!picker) return;
  picker.dataset.mode = "enemy";
  picker.dataset.enemyStageId = "";
  picker.dataset.enemyCategory = "Semua";
  picker.dataset.enemySortPick = "default";
  const grid = document.getElementById("teamPickGrid");
  const note = document.createElement("p");
  note.className = "mut";
  note.style.cssText = "margin:4px 0 8px";
  const latest = ENEMIES?.latestStoryEvent;
  note.textContent = ENEMIES
    ? `Menu musuh sendiri: pilih kategori event → saring & urutkan stage → pilih stage → baru pilih musuhnya. Stat musuh memakai stat tetap stage-nya (DEF/MOB HP unit & DEF/REACTION pilot pada level stage itu).${latest?.title ? ` Event story terbaru: ${latest.title}.` : ""} Tombol Dummy mengembalikan target ke Dummy.`
    : "Data musuh (data/enemies.json) belum tersedia di server ini.";
  grid?.before(note);
  if (ENEMIES) {
    const cats = ["Semua", "Event Terakhir", "Main Stages", "Story Events", "Tower", "Lainnya"];
    const catDiv = document.createElement("div");
    catDiv.className = "lbrow";
    catDiv.style.cssText = "margin:4px 0 8px";
    catDiv.innerHTML = `<span class="mut" style="font-size:12px">Kategori event:</span>` + cats.map(c=>`<button type="button" class="lbpill ${c==="Semua"?"on":""}" data-enemy-cat="${c}">${c}</button>`).join("") + `<button type="button" class="lbpill" data-enemy-dummy="1">Dummy</button>`;
    grid?.before(catDiv);
    const sortDiv = document.createElement("div");
    sortDiv.className = "lbrow";
    sortDiv.style.cssText = "margin:0 0 8px";
    sortDiv.innerHTML = `<span class="mut" style="font-size:12px">Urutkan stage:</span><button type="button" class="lbpill on" data-pick-enemy-sort="default">Default</button><button type="button" class="lbpill" data-pick-enemy-sort="cp">CP Tertinggi</button><button type="button" class="lbpill" data-pick-enemy-sort="def">Musuh Terkuat (DEF)</button><button type="button" class="lbpill" data-pick-enemy-sort="name">Nama A–Z</button>`;
    grid?.before(sortDiv);
  }
  renderEnemyPickerGrid();
  document.getElementById("teamPickQ")?.focus();
}
function renderEnemyPickerGrid() {
  const grid = document.getElementById("teamPickGrid");
  if (!grid) return;
  const q = (document.getElementById("teamPickQ")?.value || "").trim().toLowerCase();
  const {series} = pickerTagSeries();
  const cnt = document.getElementById("teamPickCnt");
  if (!ENEMIES) { grid.innerHTML = '<p class="mut">Data musuh belum tersedia.</p>'; const pg = document.getElementById("teamPickPager"); if (pg) { pg.style.display = "none"; pg.innerHTML = ""; } return; }
  const stageId = document.getElementById("teamPicker")?.dataset.enemyStageId || "";
  if (stageId) {
    const stage = ENEMIES.stages.find(s => String(s.id) === String(stageId));
    if (!stage) { document.getElementById("teamPicker").dataset.enemyStageId = ""; return renderEnemyPickerGrid(); }
    const enemies = stage.enemies.filter(e => !q || `${e.unitName} ${e.charName}`.toLowerCase().includes(q));
    const {shown} = pickerPaginate(enemies, "musuh");
    if (cnt) cnt.textContent = `${enemies.length} musuh di stage ini`;
    grid.innerHTML = `<button type="button" class="pickbtn" data-enemy-back="1" title="Kembali ke daftar stage"><span><b>← Kembali ke daftar stage</b></span><span class="mut">${esc(stage.title)} · ${esc(stage.seriesName || stage.category)}</span></button>` + shown.map(e => {
      const idx = stage.enemies.indexOf(e);
      const u = unitById.get(e.unitId);
      return `<button type="button" class="pickbtn" data-team-choose-enemy="${idx}" title="${esc(e.unitName)}">${imgTag(e.unitIcon || u?.icon || "", "pickimg")}<span>${esc(e.unitName)}</span><span>${roleBadge(u?.role ?? e.unitRole)}</span><span class="mut">${e.charIcon ? `<img class="th" style="width:26px;height:26px;margin-right:4px" src="${IMG(e.charIcon)}" alt="" loading="lazy">` : ""}${esc(e.charName || "-")}</span><span class="mut">Lv${esc(e.level)} · ${esc(e.sideLabel)}${e.boss ? " · BOSS" : ""}</span><span class="mut">HP ${fmt(e.hp)} · DEF ${fmt(e.def)} · MOB ${fmt(e.mob)} · Char DEF ${fmt(e.charDef)} · REA ${fmt(e.charRea)}</span></button>`;
    }).join("") || '<p class="mut">Tidak ada musuh yang cocok.</p>';
    return;
  }
  const cat = document.getElementById("teamPicker")?.dataset.enemyCategory || "Semua";
  let stages = ENEMIES.stages;
  if (cat === "Event Terakhir") stages = stages.filter(s => ENEMIES.latestStoryEvent?.seriesId && s.seriesId === ENEMIES.latestStoryEvent.seriesId);
  else if (cat !== "Semua") stages = stages.filter(s => s.category === cat);
  if (series) stages = stages.filter(s => (s.seriesName || "").toLowerCase().includes(series));
  if (q) stages = stages.filter(s => `${s.title} ${s.seriesName} ${(s.enemies || []).map(e=>`${e.unitName} ${e.charName}`).join(" ")}`.toLowerCase().includes(q));
  const sortMode = document.getElementById("teamPicker")?.dataset.enemySortPick || "default";
  if (sortMode === "cp") stages = [...stages].sort((a,b) => ((b.cp || 0) - (a.cp || 0)) || a.title.localeCompare(b.title));
  else if (sortMode === "def") stages = [...stages].sort((a,b) => (Math.max(0, ...(b.enemies || []).map(e=>e.def || 0)) - Math.max(0, ...(a.enemies || []).map(e=>e.def || 0))) || a.title.localeCompare(b.title));
  else if (sortMode === "name") stages = [...stages].sort((a,b) => a.title.localeCompare(b.title));
  const {shown} = pickerPaginate(stages, "stage");
  if (cnt) cnt.textContent = `${stages.length} stage`;
  grid.innerHTML = shown.map(s => {
    const first = (s.enemies || [])[0];
    return `<button type="button" class="pickbtn" data-enemy-stage="${s.id}" title="${esc(s.title)}">${first ? imgTag(first.unitIcon || unitById.get(first.unitId)?.icon || "", "pickimg") : ""}<span>${esc(s.title)}</span><span class="mut">${esc(s.seriesName || s.category)} · CP ${fmt(s.cp)} · ${esc(s.terrain || "?")}</span><span class="mut">${esc(s.category)} · ${(s.enemies || []).length} musuh${s.bossStage ? " · BOSS STAGE" : ""}</span></button>`;
  }).join("") || '<p class="mut">Tidak ada stage yang cocok.</p>';
}
function openSupporterPicker() {
  const picker = openPickerModal(`Pilih supporter (kapal / ship)`, {rarity:false, role:false});
  if (!picker) return;
  picker.dataset.mode = "supporter";
  const note = document.createElement("p");
  note.className = "mut";
  note.style.cssText = "margin:4px 0 8px";
  note.textContent = "Hanya kapal/supporter UR yang keluar. Isi box Nama, Tag, dan Series masing-masing sendiri (boleh dikombinasikan) — tag/series mengikuti target leader skill kapal ini.";
  document.getElementById("teamPickGrid")?.before(note);
  renderSupporterPickerGrid();
  document.getElementById("teamPickQ")?.focus();
}
function renderSupporterPickerGrid() {
  const grid = document.getElementById("teamPickGrid");
  if (!grid) return;
  const q = (document.getElementById("teamPickQ")?.value || "").toLowerCase();
  const {tag, series} = pickerTagSeries();
  const list = [...DATA.supporters].filter(s => s.rarity === 5).sort((a,b)=>a.name.localeCompare(b.name)).filter(s => (!q || s.name.toLowerCase().includes(q)) && (!tag || supporterTagNames(s).some(t=>t.toLowerCase().includes(tag))) && (!series || supporterSeriesNames(s).some(t=>t.toLowerCase().includes(series))));
  const {shown, page} = pickerPaginate(list, "kapal UR");
  const cnt = document.getElementById("teamPickCnt");
  if (cnt) cnt.textContent = `${list.length} kapal UR`;
  const cur = window.__teamSupId || "";
  grid.innerHTML = (page === 1 ? `<button type="button" class="pickbtn ${!cur?"on":""}" data-team-choose-supporter="" title="Tanpa supporter"><span class="slotempty" style="width:auto;height:auto;min-height:72px">—<br>Tanpa supporter</span></button>` : "") + shown.map(s => {
    const lb0 = (s.lb_skills||[]).find(x=>x.limit_break_step===0) || (s.lb_skills||[])[0];
    const ls = (lb0?.leader_skill?.skills||[])[0];
    return `<button type="button" class="pickbtn ${String(cur)===String(s.id)?"on":""}" data-team-choose-supporter="${s.id}" title="${esc(s.name)}">${imgTag(s.icon, "pickimg")}<span>${esc(s.name)}</span><span class="mut">${stars(s.rarity)} HP+${fmt(s.max_hp_addition_value)} · ATK+${fmt(s.max_attack_addition_value)}</span><span>${supporterTagNames(s).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</span><span class="mut">${esc(supporterSeriesNames(s).join(", "))}</span><span class="mut">${esc(ls?.desc||"")}</span></button>`;
  }).join("");
}
function renderTeamSupporterBtn() {
  const btn = document.getElementById("teamSupBtn");
  const nameEl = document.getElementById("teamSupName");
  if (!btn) return;
  const s = window.__teamSupId ? supById.get(Number(window.__teamSupId)) : null;
  btn.innerHTML = s ? imgTag(s.icon, "slotimg") : `<span class="slotempty">＋<br>Pilih Kapal</span>`;
  if (nameEl) nameEl.innerHTML = s ? `<b>${esc(s.name)}</b> <span class="mut">${stars(s.rarity)} · LB${esc(window.__teamSupLb || "3")} · ${esc(supporterSeriesNames(s).join(", "))}</span><div>${supporterTagNames(s).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</div>` : `<span class="mut">Belum dipilih — klik gambar kapal untuk memilih</span>`;
  document.querySelectorAll("[data-team-sup-lb]").forEach(b => b.classList.toggle("on", String(b.dataset.teamSupLb) === String(window.__teamSupLb || "3")));
}
function renderTeamSlots() {
  const wrap = document.getElementById("teamSlots");
  if (!wrap) return;
  const slots = teamSlotsState();
  // unit dipilih dari gambar lewat picker (openTeamPicker), bukan dropdown
  const pilotsSorted = [...DATA.characters].filter(c => c.is_playable !== false).sort((a,b)=>a.name.localeCompare(b.name));
  const pilotOpts = (selId) => `<option value="">— pilih pilot —</option>` + pilotsSorted.map(c => `<option value="${c.id}" ${String(selId)===String(c.id)?"selected":""}>${esc(c.name)} ${stars(c.rarity)}</option>`).join("");
  wrap.innerHTML = slots.map((slot, i) => {
    const unit = slot.unitId ? unitById.get(Number(slot.unitId)) : null;
    const pilot = slot.pilotId ? charById.get(Number(slot.pilotId)) : null;
    const weapons = unit ? E.attackerWeaponsOf(unit) : [];
    const weapon = weapons.find(w => String(w.id) === String(slot.weaponId)) || weapons[0] || null;
    const modRaw = slot.modId ? modById.get(Number(slot.modId)) : null;
    const mod = (modRaw && unit && modCompatible(unit, modRaw)) ? modRaw : null;
    return `<div class="card slotcard" data-slot-index="${i}" draggable="true" data-team-dragcard="${i}">
      <div class="head2">
        <span class="draghandle" data-team-drag="${i}" title="Seret kartu ini (drag and drop) untuk mengubah urutan serangan">☰</span>
        <button type="button" class="slotpick" data-team-pick="${i}" title="Klik untuk mengganti unit (pilih dari gambar)">
          ${unit ? imgTag(unit.icon, "slotimg") : `<span class="slotempty">＋<br>Pilih Unit</span>`}
        </button>
        <div class="slotmeta">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><b>Slot ${i+1}</b> <span class="mut" style="font-size:12px">(serangan ${i+1})</span> <b>${unit ? esc(unit.name) : '<span class="mut">Slot kosong — klik gambar untuk memilih</span>'}</b> ${unit ? `<span class="mut">★${unit.rarity}</span> ${roleBadge(unit.role)} ${unit.ssp_config?pill("SSP"):""}` : ""}</div><span style="display:flex;gap:6px;align-items:center"><button type="button" class="slotbtn" style="padding:4px 10px;font-size:12px" data-team-move="-1:${i}" title="Geser unit ini ke urutan sebelumnya" ${i===0?"disabled":""}>↑</button><button type="button" class="slotbtn" style="padding:4px 10px;font-size:12px" data-team-move="1:${i}" title="Geser unit ini ke urutan berikutnya" ${i===slots.length-1?"disabled":""}>↓</button><button type="button" class="btn" style="padding:4px 10px;font-size:12px" data-team-clear="${i}">Kosongkan</button></span></div>
          <div class="slotinfo">${unit ? esc(seriesLabel(unit)) : "Klik gambar untuk memilih unit dari galeri gambar."} ${unit ? tagNames(unit).map(t=>`<span class="tag">${esc(t)}</span>`).join("") : ""}</div>
          <div class="slotbtns">
            <button type="button" class="slotbtn" data-team-pilot-pick="${i}" title="Klik untuk mengganti pilot">${pilot ? imgTag(pilot.icon, "th") : ""}<span>${pilot ? esc(pilot.name) : "Pilih pilot"}</span>${pilot ? roleBadge(pilot.role) : ""}</button>
            <button type="button" class="slotbtn" data-team-weapon-pick="${i}" title="Klik untuk mengganti senjata">${weapon ? `<span><b>${esc(weapon.name)}</b> <span class="mut">pow ${fmt(weapon.weapon_status?.power ?? "?")} · ${esc(attrNames(weapon.weapon_attr))}</span></span>` : "<span>Pilih senjata</span>"}</button>
            <button type="button" class="slotbtn" data-team-mod-pick="${i}" title="Klik untuk memilih Option Part yang cocok dengan unit ini">${mod ? `<span><b>${esc(mod.name)}</b> <span class="mut">${stars(mod.rarity)}</span></span>` : "<span>Option Part: —</span>"}</button>
          </div>
          <div class="slotinfo">${mod ? `Option Part cocok (${esc(modRequirement(mod).type === "bebas" ? "semua unit" : modRequirement(mod).label)}) · ${esc((mod.set || []).map(e=>e.trait?.desc || e.trait?.name || "").filter(Boolean).join(" · "))}` : ""}${weapon && weaponDebuffs(weapon).score ? `${mod ? "<br>" : ""}Debuff senjata Lv5 (skor ${weaponDebuffs(weapon).score}): ${esc(weaponDebuffs(weapon).items.map(x=>x.label).join(" · "))}` : ""}</div>
          <div class="lbrow"><span class="mut" style="font-size:12px">LB:</span> ${[0,1,2,3].map(v=>`<button type="button" class="lbpill ${String(slot.lb)===String(v)?"on":""}" data-team-lb-slot="${i}" data-lb="${v}">${v}</button>`).join("")}</div>
        </div>
      </div>
    </div>`;
  }).join("");
}
function computeTeamFromSlots() {
  const resultEl = document.getElementById("teamResult");
  const statusEl = document.getElementById("teamStatus");
  if (!resultEl) return;
  const settings = teamSettingsFromDOM();
  const supporter = window.__teamSupId ? supById.get(Number(window.__teamSupId)) : null;
  const lb = parseInt(window.__teamSupLb || "3", 10) || 0;
  const defender = resolveTeamDefender(settings);
  if (!defender.defenderUnit || !defender.defenderPilot) { if (statusEl) statusEl.textContent = "Pilih defender dulu (atau Dummy)."; return; }
  const slots = teamSlotsState();
  // Serangan berurutan Slot 1→5: debuff senjata slot sebelumnya menempel ke Dummy
  // untuk slot berikutnya. Jenis yang sama tidak menumpuk (diambil yang terkuat),
  // jenis berbeda menumpuk berdampingan.
  const activeDebuffs = new Map();
  const results = slots.map((slot, i) => {
    const r = computeSlotDamage(slot, settings, supporter, lb, defender, activeDebuffs, allyBuffsForSlot(i, slots));
    if (r && !r.unusable && r.expected > 0 && r.ownDebuffs) {
      for (const it of r.ownDebuffs.items) {
        const val = it.pct ?? it.flat ?? 0;
        const prev = activeDebuffs.get(it.kind);
        if (!prev || val > prev.value) activeDebuffs.set(it.kind, {kind: it.kind, value: val, label: it.label, sourceSlot: i + 1});
      }
    }
    return r;
  });
  const finalDebuffs = [...activeDebuffs.values()];
  const filled = results.map((r,i) => r ? {...r, slot:i} : null).filter(r => r && !r.unusable && r.expected > 0);
  const unusableCount = results.filter(r => r && r.unusable).length;
  const total = filled.reduce((a,c) => a + c.expected, 0);
  const leaderDesc = supporter ? (((supporter.lb_skills||[]).find(x=>x.limit_break_step===lb) || (supporter.lb_skills||[])[0])?.leader_skill?.skills || []).map(s=>s.desc).filter(Boolean).join(" · ") : "";
  if (statusEl) statusEl.textContent = `Tim manual: ${filled.length}/5 slot terisi · serangan berurutan 1→5 · total expected ${fmt(total)} · supporter ${supporter ? supporter.name + " LB" + lb : "—"} · defender ${defender.label} · terrain ${settings.terrain}${finalDebuffs.length ? ` · debuff aktif di akhir: ${finalDebuffs.map(d=>`${d.label} (Slot ${d.sourceSlot})`).join(", ")}` : ""}${unusableCount ? ` · ${unusableCount} slot tidak bisa dipakai di terrain ini` : ""}.`;
  if (!filled.length) { resultEl.innerHTML = `<p class="mut">Isi minimal satu slot unit di atas, atau tekan Auto Build Team untuk mengisi otomatis.</p>`; return; }
  resultEl.innerHTML = `
    ${supporter ? `<div class="card" style="margin-bottom:12px"><div class="head2">${imgTag(supporter.icon)}<div><b>Supporter: ${esc(supporter.name)}</b> <span class="mut">LB${lb} · ${stars(supporter.rarity)} · ${esc(supporterSeriesNames(supporter).join(", "))}</span><div>${supporterTagNames(supporter).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</div><div class="mut">${esc(leaderDesc)}</div></div></div></div>` : ""}
    <div class="teamgrid">${filled.map((c) => `<div class="teamcard">
      <div class="head2" style="gap:10px">${imgTag(c.unit.icon)}<div><b><a class="rowlink" href="#unit/${c.unit.id}">${esc(c.unit.name)}</a></b><br><span class="mut">★${c.unit.rarity}</span> ${roleBadge(c.role)} <span class="mut">Slot ${c.slot+1} · LB ${esc(slots[c.slot].lb)} ${c.unit.ssp_config?pill("SSP"):""}</span><br><span class="mut">${esc(seriesLabel(c.unit))}</span><div>${tagNames(c.unit).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}</div></div></div>
      <div style="margin-top:8px">Senjata: <b>${esc(c.weapon.name)}</b><br>Pilot: ${esc(c.pilot.name)} ${tagNames(c.pilot).map(t=>`<span class="tag">${esc(t)}</span>`).join("")}<br>
      ${c.mod ? `Option Part: <b>${esc(c.mod.name)}</b> <span class="mut">${stars(c.mod.rarity)}</span><br>` : ""}
      <span class="mut">Expected</span> <b>${fmt(c.expected)}</b> <span class="mut">(non-crit ${fmt(c.noncrit)} · crit ${fmt(c.crit)} · crit% ${fmt(c.critRate)})</span><br>
      ${(c.allyBuff?.atkPct || c.allyBuff?.defPct) ? `<span class="mut">Buff sekutu aktif: ATK +${c.allyBuff.atkPct}% · DEF +${c.allyBuff.defPct}% — ${esc([...new Map(c.allyBuff.sources.map(s => [s.src + "|" + s.label, `${s.label} (${s.src})`])).values()].join(" · "))}</span><br>` : ""}
      ${c.appliedDebuffs?.length ? `<span class="mut">Debuff aktif sebelum serangan ini: ${esc(c.appliedDebuffs.map(d=>`${d.label} (Slot ${d.sourceSlot})`).join(" · "))}</span><br>` : ""}
      ${c.ownDebuffs?.score ? `<span class="mut">Debuff dari serangan ini (skor ${c.ownDebuffs.score}): ${esc(c.ownDebuffs.items.map(x=>x.label).join(" · "))}</span><br>` : ""}
      Skor kegunaan: <b>${esc(c.usefulness)}</b> ${c.suppMatch ? pill("Buff supporter cocok") : ""}</div>
    </div>`).join("")}</div>
    <p class="mut" style="margin-top:10px">Total expected tim manual: <b style="color:var(--txt)">${fmt(total)}</b> vs ${esc(defender.label)}. Urutan hitung berurutan <b style="color:var(--txt)">Slot 1→2→3→4→5</b> (geser urutan unit dengan tombol ↑↓ di slotnya): debuff trait senjata Lv5 dari slot sebelumnya sudah menempel saat slot berikutnya menyerang — **DEF Down** menurunkan DEF unit Dummy dan **MOB Down** menurunkan mobility-nya lewat jalur statModifiers di defenderStats (rumus aslinya), jadi damage slot berikutnya naik. Debuff **sama tidak menumpuk** (diambil yang terkuat), debuff **berbeda jenis menumpuk berdampingan**. Jenis lain (ATK Down, ACC Down, Beam/Physical/Special Power Down, MP/MOV/range) tercatat & ditampilkan, tapi tidak mengubah damage ke Dummy di simulasi ini karena Dummy tidak menyerang balik. Buff sekutu permanen dari ability pilot/unit slot lain (granted trait SameGroup — mis. EX Character Ability, Phenex) yang syarat targetnya cocok untuk unit ini juga ikut menaikkan ATK slot ini, begitu juga buff per-unit se-skuad pilotnya sendiri; DEF-nya dicatat di kartu. Conditional passive tetap mengikuti setting kalkulator (nonaktif secara default), jadi buff bersyarat turn/pertempuran yang tidak terpenuhi di skenario ini tidak ikut. Option Part tiap slot diteruskan ke scenarioDamage sebagai selectedMod (trait damage%-nya dihitung engine); LB tiap slot diatur di slotnya. Auto Build tetap menilai kandidat secara mandiri, lalu hasilnya dihitung berurutan di sini.</p>`;
}
function wireTeamSlotEvents() {
  const wrap = document.getElementById("teamSlots");
  if (!wrap || wrap.dataset.wired === "1") return;
  wrap.dataset.wired = "1";
  wrap.addEventListener("change", (ev) => {
    const m = (ev.target.id || "").match(/^teamSlot(Unit|Pilot|Weapon|Lb)(\d+)$/);
    if (!m) return;
    const kind = m[1], i = Number(m[2]);
    const slots = teamSlotsState();
    const slot = slots[i];
    if (kind === "Unit") {
      slot.unitId = ev.target.value;
      const u = slot.unitId ? unitById.get(Number(slot.unitId)) : null;
      slot.pilotId = u ? String(teamDefaultPilotId(u) || "") : "";
      slot.weaponId = u ? String(E.defaultWeaponId(u) || "") : "";
      slot.modId = "";
      renderTeamSlots();
      computeTeamFromSlots();
      return;
    }
    if (kind === "Pilot") slot.pilotId = ev.target.value;
    else if (kind === "Weapon") slot.weaponId = ev.target.value;
    else if (kind === "Lb") slot.lb = ev.target.value;
    computeTeamFromSlots();
  });
  wrap.addEventListener("click", (ev) => {
    const lbBtn = ev.target.closest("[data-team-lb-slot]");
    if (lbBtn) {
      const i = Number(lbBtn.dataset.teamLbSlot);
      teamSlotsState()[i].lb = lbBtn.dataset.lb;
      renderTeamSlots();
      computeTeamFromSlots();
      return;
    }
    const moveBtn = ev.target.closest("[data-team-move]");
    if (moveBtn) {
      const [dirStr, idxStr] = String(moveBtn.dataset.teamMove).split(":");
      const dir = Number(dirStr), i2 = Number(idxStr), j2 = i2 + dir;
      const ss = teamSlotsState();
      if (Number.isFinite(dir) && j2 >= 0 && j2 < ss.length) { const tmp = ss[i2]; ss[i2] = ss[j2]; ss[j2] = tmp; renderTeamSlots(); computeTeamFromSlots(); }
      return;
    }
    const modBtn = ev.target.closest("[data-team-mod-pick]");
    if (modBtn) { openModPicker(Number(modBtn.dataset.teamModPick)); return; }
    const pilotBtn = ev.target.closest("[data-team-pilot-pick]");
    if (pilotBtn) { openPilotPicker(Number(pilotBtn.dataset.teamPilotPick)); return; }
    const weaponBtn = ev.target.closest("[data-team-weapon-pick]");
    if (weaponBtn) { openWeaponPicker(Number(weaponBtn.dataset.teamWeaponPick)); return; }
    const pickBtn = ev.target.closest("[data-team-pick]");
    if (pickBtn) { openTeamPicker(Number(pickBtn.dataset.teamPick)); return; }
    const btn = ev.target.closest("[data-team-clear]");
    if (!btn) return;
    const i = Number(btn.dataset.teamClear);
    teamSlotsState()[i] = {unitId:"", pilotId:"", weaponId:"", modId:"", lb:"3"};
    renderTeamSlots();
    computeTeamFromSlots();
  });
  // Drag and drop reorder: seret seluruh kartu slot (atau handle ☰-nya) ke slot lain.
  wrap.addEventListener("dragstart", (ev) => {
    const cardEl = ev.target.closest("[data-team-dragcard]");
    const handle = ev.target.closest("[data-team-drag]");
    if (!cardEl && !handle) return;
    if (ev.target.closest("button:not([data-team-drag]), input, select, a")) { ev.preventDefault(); return; }
    const from = Number((cardEl || handle).dataset.teamDragcard ?? (cardEl || handle).dataset.teamDrag);
    wrap.dataset.dragIdx = String(from);
    try { ev.dataTransfer.setData("text/plain", String(from)); ev.dataTransfer.effectAllowed = "move"; } catch (e) { /* noop */ }
    const card = (cardEl || handle).closest(".slotcard");
    if (card) card.classList.add("dragging");
  });
  wrap.addEventListener("dragover", (ev) => {
    const card = ev.target.closest(".slotcard");
    if (!card || wrap.dataset.dragIdx === undefined) return;
    ev.preventDefault();
    try { ev.dataTransfer.dropEffect = "move"; } catch (e) { /* noop */ }
    wrap.querySelectorAll(".slotcard.dragover").forEach(c => { if (c !== card) c.classList.remove("dragover"); });
    card.classList.add("dragover");
  });
  wrap.addEventListener("dragleave", (ev) => {
    const card = ev.target.closest(".slotcard");
    if (card && !card.contains(ev.relatedTarget)) card.classList.remove("dragover");
  });
  wrap.addEventListener("drop", (ev) => {
    const card = ev.target.closest(".slotcard");
    if (!card) return;
    ev.preventDefault();
    let from = Number(wrap.dataset.dragIdx);
    if (!Number.isFinite(from)) { try { from = Number(ev.dataTransfer.getData("text/plain")); } catch (e) { /* noop */ } }
    const to = Number(card.dataset.slotIndex);
    wrap.querySelectorAll(".slotcard").forEach(c => c.classList.remove("dragover", "dragging"));
    delete wrap.dataset.dragIdx;
    if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return;
    const ss = teamSlotsState();
    if (from < 0 || from >= ss.length || to < 0 || to >= ss.length) return;
    const moved = ss.splice(from, 1)[0];
    ss.splice(to, 0, moved);
    renderTeamSlots();
    computeTeamFromSlots();
  });
  wrap.addEventListener("dragend", () => {
    wrap.querySelectorAll(".slotcard").forEach(c => c.classList.remove("dragover", "dragging"));
    delete wrap.dataset.dragIdx;
  });
  const picker = document.getElementById("teamPicker");
  if (picker && picker.dataset.wired !== "1") {
    picker.dataset.wired = "1";
    picker.addEventListener("click", (ev) => {
      if (ev.target === picker) { picker.style.display = "none"; return; }
      if (ev.target.closest("[data-team-pick-close]")) { picker.style.display = "none"; return; }
      const pageBtn = ev.target.closest("[data-pick-page-prev],[data-pick-page-next]");
      if (pageBtn) {
        let pg = Number(picker.dataset.page || 1);
        pg += pageBtn.hasAttribute("data-pick-page-next") ? 1 : -1;
        picker.dataset.page = String(Math.max(1, pg));
        const m3 = picker.dataset.mode || "unit";
        if (m3 === "pilot") renderPilotPickerGrid();
        else if (m3 === "supporter") renderSupporterPickerGrid();
        else if (m3 === "enemy") renderEnemyPickerGrid();
        else if (m3 === "mod") { const i3 = Number(picker.dataset.slot); const slot3 = teamSlotsState()[i3]; const unit3 = slot3?.unitId ? unitById.get(Number(slot3.unitId)) : null; if (unit3) renderModPickerGrid(unit3, slot3); }
        else renderTeamPickerGrid();
        return;
      }
      const enemySortBtn = ev.target.closest("[data-pick-enemy-sort]");
      if (enemySortBtn) {
        picker.dataset.enemySortPick = enemySortBtn.dataset.pickEnemySort || "default";
        picker.dataset.enemyStageId = "";
        picker.dataset.page = "1";
        picker.querySelectorAll("[data-pick-enemy-sort]").forEach(b => b.classList.toggle("on", b === enemySortBtn));
        renderEnemyPickerGrid();
        return;
      }
      const enemyCatBtn = ev.target.closest("[data-enemy-cat]");
      if (enemyCatBtn) {
        picker.dataset.enemyCategory = enemyCatBtn.dataset.enemyCat || "Semua";
        picker.dataset.enemyStageId = "";
        picker.dataset.page = "1";
        picker.querySelectorAll("[data-enemy-cat]").forEach(b => b.classList.toggle("on", b === enemyCatBtn));
        renderEnemyPickerGrid();
        return;
      }
      if (ev.target.closest("[data-enemy-back]")) {
        picker.dataset.enemyStageId = "";
        picker.dataset.page = "1";
        renderEnemyPickerGrid();
        return;
      }
      if (ev.target.closest("[data-enemy-dummy]")) {
        window.__teamEnemy = null;
        picker.style.display = "none";
        renderTeamEnemyBtn();
        computeTeamFromSlots();
        return;
      }
      const enemyStageBtn = ev.target.closest("[data-enemy-stage]");
      if (enemyStageBtn) {
        picker.dataset.enemyStageId = enemyStageBtn.dataset.enemyStage || "";
        picker.dataset.page = "1";
        renderEnemyPickerGrid();
        return;
      }
      const enemyChooseBtn = ev.target.closest("[data-team-choose-enemy]");
      if (enemyChooseBtn) {
        const stage = (ENEMIES?.stages || []).find(s => String(s.id) === String(picker.dataset.enemyStageId || ""));
        const enemy = stage?.enemies?.[Number(enemyChooseBtn.dataset.teamChooseEnemy)];
        if (stage && enemy) window.__teamEnemy = {stageId: stage.id, stageTitle: stage.title, category: stage.category, seriesId: stage.seriesId, enemy};
        picker.style.display = "none";
        renderTeamEnemyBtn();
        computeTeamFromSlots();
        return;
      }
      const debuffBtn = ev.target.closest("[data-pick-debuff]");
      if (debuffBtn) {
        picker.dataset.debuffPick = debuffBtn.dataset.pickDebuff || "";
        picker.dataset.page = "1";
        picker.querySelectorAll("[data-pick-debuff]").forEach(b => b.classList.toggle("on", b === debuffBtn));
        renderTeamPickerGrid();
        return;
      }
      const roleBtn = ev.target.closest("[data-pick-role]");
      if (roleBtn) {
        picker.dataset.role = roleBtn.dataset.pickRole || "";
        picker.dataset.page = "1";
        picker.querySelectorAll("[data-pick-role]").forEach(b => b.classList.toggle("on", b === roleBtn));
        const m2 = picker.dataset.mode || "unit";
        if (m2 === "pilot") renderPilotPickerGrid();
        else if (m2 === "supporter") renderSupporterPickerGrid();
        else renderTeamPickerGrid();
        return;
      }
      const attrBtn = ev.target.closest("[data-pick-attr]");
      if (attrBtn) {
        picker.dataset.attrPick = attrBtn.dataset.pickAttr || "";
        picker.dataset.page = "1";
        picker.querySelectorAll("[data-pick-attr]").forEach(b => b.classList.toggle("on", b === attrBtn));
        renderTeamPickerGrid();
        return;
      }
      const sortBtn = ev.target.closest("[data-pick-sort]");
      if (sortBtn) {
        picker.dataset.sortPick = sortBtn.dataset.pickSort || "default";
        picker.dataset.page = "1";
        picker.querySelectorAll("[data-pick-sort]").forEach(b => b.classList.toggle("on", b === sortBtn));
        renderTeamPickerGrid();
        return;
      }
      const mode = picker.dataset.mode || "unit";
      const slots = teamSlotsState();
      const i = Number(picker.dataset.slot);
      if (mode === "supporter") {
        const sb = ev.target.closest("[data-team-choose-supporter]");
        if (!sb) return;
        window.__teamSupId = sb.dataset.teamChooseSupporter || "";
        picker.style.display = "none";
        renderTeamSupporterBtn();
        computeTeamFromSlots();
        return;
      }
      if (mode === "mod") {
        const mb = ev.target.closest("[data-team-choose-mod]");
        if (!mb || !(i >= 0)) return;
        slots[i].modId = String(mb.dataset.teamChooseMod || "");
        picker.style.display = "none";
        renderTeamSlots();
        computeTeamFromSlots();
        return;
      }
      if (mode === "pilot") {
        const pb = ev.target.closest("[data-team-choose-pilot]");
        if (!pb || !(i >= 0)) return;
        slots[i].pilotId = String(pb.dataset.teamChoosePilot);
        picker.style.display = "none";
        renderTeamSlots();
        computeTeamFromSlots();
        return;
      }
      if (mode === "weapon") {
        const wb = ev.target.closest("[data-team-choose-weapon]");
        if (!wb || !(i >= 0)) return;
        slots[i].weaponId = String(wb.dataset.teamChooseWeapon);
        picker.style.display = "none";
        renderTeamSlots();
        computeTeamFromSlots();
        return;
      }
      const chooseBtn = ev.target.closest("[data-team-choose]");
      if (!chooseBtn) return;
      const u = unitById.get(Number(chooseBtn.dataset.teamChoose));
      if (!u || !(i >= 0)) return;
      slots[i] = {unitId:String(u.id), pilotId:String(teamDefaultPilotId(u) || ""), weaponId:String(E.defaultWeaponId(u) || ""), modId:"", lb: slots[i].lb || "3"};
      picker.style.display = "none";
      renderTeamSlots();
      computeTeamFromSlots();
    });
    picker.addEventListener("input", (ev) => {
      if (!["teamPickQ","teamPickTag","teamPickSeries"].includes(ev.target.id)) return;
      picker.dataset.page = "1";
      const mode = picker.dataset.mode || "unit";
      if (mode === "pilot") renderPilotPickerGrid();
      else if (mode === "supporter") renderSupporterPickerGrid();
      else if (mode === "enemy") renderEnemyPickerGrid();
      else if (mode === "mod") { const i = Number(picker.dataset.slot); const slot = teamSlotsState()[i]; const unit = slot?.unitId ? unitById.get(Number(slot.unitId)) : null; if (unit) renderModPickerGrid(unit, slot); }
      else if (mode === "weapon") { const i = Number(picker.dataset.slot); const slot = teamSlotsState()[i]; const unit = slot?.unitId ? unitById.get(Number(slot.unitId)) : null; if (unit) renderWeaponPickerGrid(unit, slot); }
      else renderTeamPickerGrid();
    });
    picker.addEventListener("change", (ev) => {
      if (!["teamPickRar","teamPickTag","teamPickSeries"].includes(ev.target.id)) return;
      picker.dataset.page = "1";
      const mode = picker.dataset.mode || "unit";
      if (mode === "pilot") renderPilotPickerGrid();
      else if (mode === "supporter") renderSupporterPickerGrid();
      else if (mode === "enemy") renderEnemyPickerGrid();
      else if (mode === "mod") { const i = Number(picker.dataset.slot); const slot = teamSlotsState()[i]; const unit = slot?.unitId ? unitById.get(Number(slot.unitId)) : null; if (unit) renderModPickerGrid(unit, slot); }
      else renderTeamPickerGrid();
    });
  }
}
function teamDefaultPilotId(unit) {
  return unit?.link?.character_id || unit?.gacha?.bonus?.character_id || 0;
}
function fillTeamDefenderPilots(preferredId) {
  const sel = $("teamDefPilot");
  if (!sel) return;
  sel.innerHTML = "";
  const playable = DATA.characters.filter(c => c.is_playable !== false).sort((a,b)=>a.name.localeCompare(b.name));
  for (const c of playable) {
    const o = document.createElement("option");
    o.value = c.id; o.textContent = `${c.name} ${stars(c.rarity)}`;
    sel.appendChild(o);
  }
  if (preferredId && charById.has(Number(preferredId))) sel.value = String(preferredId);
  sel.disabled = $("teamDefUnit")?.value === "dummy";
}
function fillTeamDefenderUnits(filterText, preferredValue) {
  const sel = $("teamDefUnit");
  if (!sel) return;
  const q = (filterText || "").trim().toLowerCase();
  const list = [...DATA.units].sort((a,b)=>(b.rarity-a.rarity)||a.name.localeCompare(b.name)).filter(u => !q || u.name.toLowerCase().includes(q) || (u.models||"").toLowerCase().includes(q) || String(u.id).includes(q));
  sel.innerHTML = `<option value="dummy">Dummy (Char DEF 1000 / Unit DEF 10000)</option>` + list.map(u => `<option value="${u.id}">${esc(u.name)} (${esc(u.models||"")}) ${stars(u.rarity)}</option>`).join("");
  if (preferredValue && (preferredValue === "dummy" || list.some(u => String(u.id) === String(preferredValue)))) sel.value = String(preferredValue);
}

function renderTeam() {
  setNav("team");
  const supOptions = [`<option value="">— tanpa supporter —</option>`, ...[...DATA.supporters].sort((a,b)=>a.name.localeCompare(b.name)).map(s => `<option value="${s.id}">${esc(s.name)} ${stars(s.rarity)}</option>`)].join("");
  view.innerHTML = `
    <h2>Build Team Otomatis</h2>
    ${hosta("Urutan hitung: <b>1) pilih supporter/kapal dulu</b> (buff leader skill % + flat ATK per unit dihitung), <b>2) pilih musuh target</b> (default Dummy; bisa musuh stage dari kategori Main Stages / Story Events / Tower, termasuk event story terbaru), <b>3) Auto Build</b> mencari attacker terbaik dengan buff itu vs target terpilih. Timnya dibangun manual per slot di bawah (unit, pilot, senjata, Option Part, LB tiap unit bisa diatur sendiri); Auto Build hanya membantu mengisi slot. Catatan istilah: <b>supporter = kapal (ship)</b> di panel atas, <b>support unit = slot unit bertipe support</b> di dalam tim. Setiap slot auto dijamin mewakili tiap role, sisanya skor tertinggi.")}
    <div class="card">
      <div class="head2">
        <button type="button" class="slotpick" id="teamSupBtn" title="Klik untuk mengganti supporter (kapal)"></button>
        <div style="flex:1;min-width:220px">
          <div><b>Supporter (Kapal / Ship)</b> <span class="mut">— klik gambar kapal untuk mengganti dari popup bergambar</span></div>
          <div id="teamSupName" style="margin-top:4px"><span class="mut">Belum dipilih</span></div>
          <div class="lbrow" style="margin-top:6px"><span class="mut" style="font-size:12px">LB supporter:</span> ${[0,1,2,3].map(v=>`<button type="button" class="lbpill ${String(window.__teamSupLb||"3")===String(v)?"on":""}" data-team-sup-lb="${v}">${v}</button>`).join("")}</div>
        </div>
      </div>
      <div class="head2" style="margin-top:14px">
        <button type="button" class="slotpick" id="teamEnemyBtn" title="Klik untuk memilih musuh target dari data stage/event"></button>
        <div style="flex:1;min-width:220px">
          <div><b>Musuh Target</b> <span class="mut">— klik gambar musuh untuk memilih dari kategori Main Stages / Story Events / Tower (termasuk Event Terakhir)</span></div>
          <div id="teamEnemyName" style="margin-top:4px"><span class="mut">Dummy (Char DEF 1000 / Unit DEF 10000)</span></div>
          <div style="margin-top:6px"><button type="button" class="slotbtn" id="teamEnemyDummyBtn" title="Kembali memakai Dummy sebagai target">↺ Kembali ke Dummy</button></div>
        </div>
      </div>
      <div class="filters" style="margin-bottom:6px">
        <div><label>&nbsp;</label><button class="btn" id="teamBuildBtn" type="button">Auto Build Team</button></div>
      </div>
      <h3>Tim Kamu</h3>
      <p class="mut" style="margin:0 0 8px">Klik <b>gambar unit</b> pada slot untuk mengganti unitnya dari galeri gambar. Pilot, senjata, Option Part, dan LB tiap unit bisa diganti sendiri di slotnya. <b>Seret seluruh kartu slot</b> (atau handle ☰-nya) untuk mengubah urutan serangan 1–5 — tombol ↑↓ juga tersedia: damage dihitung berurutan, debuff slot sebelumnya menempel ke slot berikutnya (jenis sama tidak menumpuk — diambil terkuat; jenis berbeda menumpuk). Pilot yang sudah dipakai di slot lain tidak muncul lagi di pemilih pilot (satu pilot hanya bisa membawa satu unit). Targetnya default Dummy, atau musuh stage yang dipilih di panel Musuh Target. Catatan istilah: <b>supporter = kapal (ship)</b> di panel atas; <b>support unit</b> = slot unit bertipe support di dalam tim ini.</p>
      <div id="teamSlots"></div>
      <div id="teamPicker" style="display:none;margin-bottom:12px"></div>
      <div class="mut" id="teamStatus">Tekan Auto Build Team untuk mengisi slot otomatis, atau isi slot manual lalu tekan Hitung Tim Manual.</div>
      <div style="margin-top:8px"><button class="btn" id="teamManualBtn" type="button">Hitung Tim Manual</button></div>
      <div id="teamResult" style="margin-top:12px"></div>
    </div>`;
  // target default Dummy; musuh stage terpilih diteruskan resolveTeamDefender
  $("teamBuildBtn").addEventListener("click", autoBuildTeam);
  $("teamManualBtn").addEventListener("click", () => computeTeamFromSlots());
  $("teamSupBtn").addEventListener("click", openSupporterPicker);
  $("teamEnemyBtn").addEventListener("click", openEnemyPicker);
  $("teamEnemyDummyBtn").addEventListener("click", () => { window.__teamEnemy = null; renderTeamEnemyBtn(); computeTeamFromSlots(); });
  document.querySelectorAll("[data-team-sup-lb]").forEach(b => b.addEventListener("click", () => { window.__teamSupLb = b.dataset.teamSupLb; renderTeamSupporterBtn(); computeTeamFromSlots(); }));
  wireTeamSlotEvents();
  renderTeamSlots();
  renderTeamSupporterBtn();
  renderTeamEnemyBtn();
  computeTeamFromSlots();
}

async function autoBuildTeam() {
  const btn = $("teamBuildBtn");
  const statusEl = $("teamStatus");
  const resultEl = $("teamResult");
  btn.disabled = true;
  statusEl.textContent = "Menghitung kandidat…";
  await new Promise(r => setTimeout(r, 30));
  try {
    const supporter = window.__teamSupId ? supById.get(Number(window.__teamSupId)) : null;
    const lb = parseInt(window.__teamSupLb || "3", 10) || 0;
    const settings = teamSettingsFromDOM();
    const terrain = settings.terrain;
    const strategy = settings.strategy;
    const {defenderUnit, defenderPilot, defIsDummy, defVigorEff} = resolveTeamDefender(settings);
    if (!defenderUnit || !defenderPilot) { statusEl.textContent = "Dummy tidak tersedia."; return; }
    const pool = new Map();
    for (const r of (TIERS.unitTier || []).slice(0, settings.poolTop)) pool.set(r.unitId, r);
    if (supporter) {
      const lbRow = (supporter.lb_skills || []).find(x => x.limit_break_step === lb) || (supporter.lb_skills || [])[0];
      const leaderSkills = (lbRow?.leader_skill?.skills || []).filter(sk => sk.trait_content?.trait_value?.trait_type === 9);
      if (leaderSkills.length) {
        for (const r of TIERS.unitTier || []) {
          const u = unitById.get(r.unitId);
          if (!u) continue;
          if (leaderSkills.some(sk => E.supporterConditionList(sk.trait_condition, u))) pool.set(r.unitId, r);
          if (pool.size >= Math.max(400, settings.poolTop + 150)) break;
        }
      }
    }
    const candidates = [];
    for (const r of pool.values()) {
      const unit = unitById.get(r.unitId);
      const pilot = charById.get(r.pilotId);
      const weapon = E.attackerWeaponsOf(unit).find(w => w.id === r.weaponId);
      if (!unit || !pilot || !weapon) continue;
      if (!E.isWeaponUsable(weapon, terrain)) continue;
      const suppBonus = E.supporterBonuses(supporter, lb, unit, DATA.supporterGrowth);
      const unitStats = E.attackerUnitStats(unit, {
        limitBreak: settings.atkLimitBreak, spMode: settings.spMode, applyConditionalPassive: settings.applyConditionalPassive, character: pilot,
        statBuffPercent: settings.buffPctAtk + suppBonus.statPercent, statBuffFlat: settings.buffFlatAtk + suppBonus.atkFlat,
        sspMode: settings.sspMode, statModifiers: [], isNpc: false, applySkills: settings.applySkills,
      });
      const weaponStats = E.weaponPower(weapon, settings.weaponLevel, settings.applyConditionalWeaponEffect, false, 0, settings.sspMode, unit.ssp_config);
      if (weaponStats.power === null) continue;
      const defStats = E.defenderStats({
        character: defenderPilot, unit: defenderUnit, spMode: settings.spMode, limitBreak: settings.defLimitBreak, applyConditionalPassive: settings.applyConditionalPassive,
        battleAction: settings.isDefending ? "SupportDefense" : undefined, statBuffPercent: settings.buffPctDef, statBuffFlat: settings.buffFlatDef, sspMode: settings.sspMode, applySkills: settings.applySkills,
        attackerWeapon: weapon, weaponLevel: settings.weaponLevel, applyConditionalWeaponEffect: settings.applyConditionalWeaponEffect,
        mod: null, statModifiers: [], isNpc: !defIsDummy, attackerSspConfig: unit.ssp_config,
        defenderVigor: defVigorEff, multiPhaseBuff: false,
      });
      const atkVigorEff = E.effectiveVigor(pilot, unit, "attacker", {applySkills:settings.applySkills, spMode:settings.spMode, applyConditionalPassive:settings.applyConditionalPassive, battleAction:undefined, selectedVigor:settings.vigorAtk});
      const terrainMult = E.terrainMultiplier(weapon, terrain);
      const run = (isCritical) => E.scenarioDamage({
        character: pilot, attackerWeapon: weapon, attackerUnit: unit, attackerUnitStats: unitStats, weaponStats,
        defenderStats: defStats, defenderCharacter: defenderPilot, defenderUnit: defenderUnit,
        selectedVigor: atkVigorEff, isCritical, targetDamageCorrectionRate: settings.targetRate,
        selectedAttributes: settings.selectedAttributes, weaponLevel: settings.weaponLevel,
        isDefending: settings.isDefending, battleAction: undefined, applyConditionalPassive: settings.applyConditionalPassive, applySkills: settings.applySkills,
        selectedMod: null, selectedDefenderMod: null, attackerStatModifiers: [], defenderStatModifiers: [],
        isAttackerNpc: false, terrainMultiplier: terrainMult, spMode: settings.spMode,
        multiPhaseBuff: E.hasMultiPhaseBuff(pilot.abilities, pilot, settings.spMode),
        defenderMultiPhaseBuff: false, defenderVigor: defVigorEff,
      });
      const nc = run(false);
      if (!nc.damage) continue;
      const cr = run(true);
      const critRate = nc.critRate ?? 0;
      const expected = Math.round((nc.damage||0) * (1 - critRate/100) + (cr.damage||0) * (critRate/100));
      let suppMatch = false;
      if (supporter) {
        const lbRow = (supporter.lb_skills || []).find(x => x.limit_break_step === lb) || (supporter.lb_skills || [])[0];
        suppMatch = (lbRow?.leader_skill?.skills || []).some(sk => sk.trait_content?.trait_value?.trait_type === 9 && E.supporterConditionList(sk.trait_condition, unit));
      }
      const useRow = usefulnessByUnit.get(unit.id);
      candidates.push({
        unit, pilot, weapon, expected, noncrit: nc.damage, crit: cr.damage, critRate,
        usefulness: useRow?.usefulnessScore ?? 0, survivePct: useRow?.survivePct ?? 0, utilityPct: useRow?.utilityPct ?? 0,
        role: unit.role, suppMatch, suppBonus,
        tierRow: r,
      });
    }
    if (!candidates.length) { statusEl.textContent = "Tidak ada kandidat yang bisa dipakai di terrain ini."; return; }
    const maxExp = Math.max(...candidates.map(c => c.expected));
    for (const c of candidates) {
      const expNorm = maxExp ? (c.expected / maxExp * 100) : 0;
      if (strategy === "survive") c.score = 0.35 * expNorm + 0.65 * c.survivePct;
      else if (strategy === "utility") c.score = 0.5 * expNorm + 0.5 * c.utilityPct;
      else if (strategy === "balanced") c.score = 0.6 * expNorm + 0.4 * c.usefulness;
      else c.score = expNorm;
    }
    candidates.sort((a,b) => b.score - a.score);
    const team = [];
    const picked = new Set();
    const rolesPresent = [...new Set(candidates.map(c => c.role))];
    for (const role of rolesPresent) {
      const best = candidates.find(c => c.role === role && !picked.has(c.unit.id));
      if (best && team.length < 5) { team.push(best); picked.add(best.unit.id); }
    }
    for (const c of candidates) {
      if (team.length >= 5) break;
      if (!picked.has(c.unit.id)) { team.push(c); picked.add(c.unit.id); }
    }
    const total = team.reduce((acc,c) => acc + c.expected, 0);
    const defenderLabel = defIsDummy ? "Dummy (Char DEF 1000 / Unit DEF 10000)" : `${defenderUnit.name} / ${defenderPilot.name}`;
    window.__teamSlots = Array.from({length:5}, (_,i) => team[i] ? {unitId:String(team[i].unit.id), pilotId:String(team[i].pilot.id), weaponId:String(team[i].weapon.id), modId:"", lb:String(settings.atkLimitBreak)} : {unitId:"", pilotId:"", weaponId:"", modId:"", lb:String(settings.atkLimitBreak)});
    renderTeamSlots();
    computeTeamFromSlots();
    statusEl.textContent = `Auto Build mengisi slot dari ${candidates.length} kandidat · total expected ${fmt(total)} · strategi ${strategy} · terrain ${terrain} · supporter ${supporter ? supporter.name + " LB" + lb : "—"} · defender ${defenderLabel}. Slot bisa diubah manual per unit (termasuk LB-nya), damage tim menghitung ulang otomatis.`;
  } catch (e) {
    statusEl.textContent = "Error build team: " + e.message;
    console.error(e);
  } finally {
    btn.disabled = false;
  }
}

const EVENT_TYPE_NAMES = { 2: "Story Event", 3: "Fierce Enemy Assault", 4: "Grand Offensive / Map Event", 5: "Generation Tower", 6: "Season / Master League", 7: "Story Event", 8: "Special Stage", 9: "Special Stage", 10: "E Simulator", 11: "Fierce Enemy Assault: Special Ops", 12: "Story Event" };

function eventGuideTopUnits(ok, limit = 12) {
  return DATA.units
    .filter(u => u.rarity >= 4 && ok(u))
    .map(u => ({ u, use: usefulnessByUnit.get(u.id) || null }))
    .sort((a, b) => ((a.use?.rank ?? 99999) - (b.use?.rank ?? 99999)) || (b.u.rarity - a.u.rarity) || a.u.name.localeCompare(b.u.name))
    .slice(0, limit);
}
function eventGuideUnitTable(rows, mode, evId) {
  return `<table><thead><tr><th class="num">#</th><th>Unit</th><th class="num">Rarity</th><th>Boost</th><th class="num">Skor guna</th><th class="num">Damage</th></tr></thead><tbody>` +
    rows.map(({ u, use }) => {
      const st = ownedStatus(u, "unit", evId);
      const badge = (mode === "story") ? '<span class="ob ob-ser">SERIES</span>'
        : st.both ? '<span class="ob ob-both">BOTH</span>' : st.series ? '<span class="ob ob-ser">SERIES</span>' : '<span class="ob ob-tag">TAG</span>';
      return `<tr><td class="num">${use ? "#" + esc(use.rank) : "—"}</td><td><a class="rowlink" href="#unit/${u.id}">${imgTag(u.icon)}${esc(u.name)}</a></td><td class="num">${stars(u.rarity)} ${RAR[u.rarity] || ""}</td><td>${badge}</td><td class="num">${use ? esc(use.usefulnessScore) : "—"}</td><td class="num">${use ? fmt(use.damage) : "—"}</td></tr>`;
    }).join("") + `</tbody></table>`;
}

function eventGuideHtml(evId) {
  const all = ownedAllEvents();
  const ev = all.find(e => e.id === String(evId));
  if (!ev) return "";
  const rules = ownedEventRules(evId);
  const raw = ((EVENTS_DATA && EVENTS_DATA.events) || []).find(e => String(e.id) === String(evId)) || null;
  const story = raw && raw.detail && raw.detail.story ? raw.detail.story : null;
  if (!rules && !story) return "";
  let html = `<div class="card guide-card">
    <h2>Guide Event: ${esc(ev.title)}</h2>
    <div class="detailgrid">
      <div class="statbox"><div class="k">Tipe</div><div class="v" style="font-size:14px">${esc(EVENT_TYPE_NAMES[ev.eventType] || ("Type " + ev.eventType))}</div></div>
      <div class="statbox"><div class="k">Jadwal (scheduleId)</div><div class="v" style="font-size:14px">${esc(ev.dateLabel || "—")}</div></div>
      <div class="statbox"><div class="k">Kode</div><div class="v" style="font-size:13px">${esc(ev.scheduleId || ev.id)}</div></div>
    </div>`;

  if (rules) {
    const boosted = DATA.units.filter(u => u.rarity >= 4 && ownedStatus(u, "unit", evId).any);
    const bothCnt = boosted.filter(u => ownedStatus(u, "unit", evId).both).length;
    const top = eventGuideTopUnits(u => ownedStatus(u, "unit", evId).any, 12);
    const ships = DATA.supporters.filter(s => ownedStatus(s, "ship", evId).any);
    html += `<h3>Boost &amp; Sortie Restriction</h3>
      <div><b>Series:</b> ${rules.series.map(id => `<span class="ob ob-ser">${esc(seriesName.get(id) || ("Series " + id))}</span>`).join("")}</div>
      <div style="margin-top:4px"><b>Tag:</b> ${rules.tags.map(id => `<span class="ob ob-tag">${esc(factionName.get(id) || ("Tag " + id))}</span>`).join("")}</div>
      <div class="mut" style="margin-top:6px">Series + tag bisa digabung; efek boost yang sama tidak menumpuk. Kekuatan boost diatur lewat Communications Base. Unit SSR/UR yang kena: <b>${fmt(boosted.length)}</b> (BOTH: <b>${fmt(bothCnt)}</b>).</div>
      ${(rules.rewards || []).length ? `<h3>Hadiah Utama (SSR)</h3><ul style="margin:4px 0 8px;padding-left:18px">${rules.rewards.map(r => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
      <h3>Unit SSR/UR Kena Boost — Teratas (skor kegunaan)</h3>
      ${eventGuideUnitTable(top, "go", evId)}
      <div class="mut" style="margin-top:6px">Kapal/supporter kena series (${fmt(ships.length)}): ${ships.length ? ships.map(s => `${esc(s.name)} (${RAR[s.rarity] || s.rarity})`).join(" · ") : "—"}</div>`;
  }

  if (story) {
    const serId = story.series_id;
    const serNm = seriesName.get(serId) || ("Series " + serId);
    const bosses = story.boss || [];
    const stageList = ((ENEMIES && ENEMIES.stages) || []).filter(s => s.seriesId === serId);
    const top = eventGuideTopUnits(u => holderSeriesIds(u).includes(serId), 10);
    html += `<h3>Data Story Event</h3>
      <div><b>Series:</b> <span class="ob ob-ser">${esc(serNm)}</span> · Boss: <b>${fmt((story.boss || []).length)}</b> · Stage di data musuh: <b>${fmt(stageList.length)}</b></div>
      ${bosses.length ? `<div style="margin-top:6px">${bosses.map(b => `<span class="tag">${esc(b.name || ("Stage " + b.stage_id))}</span>`).join("")}</div>` : ""}
      ${stageList.length ? `<div class="oc-table" style="overflow-x:auto;margin-top:8px"><table><thead><tr><th>Stage</th><th class="num">CP</th><th>Terrain</th><th class="num">Musuh</th><th>Boss stage?</th></tr></thead><tbody>${stageList.slice(0, 15).map(s => `<tr><td>${esc(s.title)}</td><td class="num">${fmt(s.cp)}</td><td>${esc(s.terrain)}</td><td class="num">${s.enemies.length}</td><td>${s.bossStage ? "Ya" : "—"}</td></tr>`).join("")}</tbody></table></div>` : ""}
      <h3>Unit Series Event — Teratas (SSR/UR)</h3>
      ${top.length ? eventGuideUnitTable(top, "story", evId) : '<p class="mut">—</p>'}`;
  }

  html += `<p class="mut" style="margin:10px 0 0;font-size:12px">Guide dibuat otomatis dari data repo (events.json, enemies.json, slim.json, tiers.json) + aturan resmi Grand Offensive. Event yang belum punya aturan resmi hanya menampilkan bagian yang datanya tersedia.</p></div>`;
  return html;
}

function renderOwned() {
  setNav("owned");
  const f0 = window.__ownedFilter || {};
  const rawQ = f0.q || "";
  const q = rawQ.toLowerCase();
  const evId = f0.event === undefined ? "240003" : f0.event;
  const kind = f0.kind || "unit";
  const rar = f0.rarity === undefined ? "45" : f0.rarity;
  const boost = f0.boost || "";
  const boostSeries = Array.isArray(f0.boostSeries) ? f0.boostSeries.map(Number).filter(Number.isFinite) : [];
  const boostTags = Array.isArray(f0.boostTags) ? f0.boostTags.map(Number).filter(Number.isFinite) : [];
  const own = f0.own !== undefined ? f0.own : (OWNED.size ? "1" : "0");
  const f = { event: evId, kind, rarity: rar, boost, boostSeries, boostTags, own, q: rawQ };
  window.__ownedFilter = f;
  const rules = ownedEventRules(evId);
  const list0 = kind === "ship" ? DATA.supporters : DATA.units;
  let list = list0.filter(x => {
    if (rar === "45") { if (x.rarity < 4) return false; }
    else if (rar && String(x.rarity) !== String(rar)) return false;
    const has = OWNED.has(x.id);
    if (own === "1" && !has) return false;
    if (own === "2" && has) return false;
    const st = ownedStatus(x, kind, evId);
    if (rules && !st.any) return false;
    if (rules && boostSeries.length && !boostSeries.some(id => kind === "ship" ? ownedDerivedSeries(x) === id : holderSeriesIds(x).includes(id))) return false;
    if (rules && boostTags.length && kind === "unit" && !boostTags.some(id => holderTagIds(x).includes(id))) return false;
    if (boost === "any" && !st.any) return false;
    if (boost === "both" && !st.both) return false;
    if (boost === "series" && !(st.series && !st.tag)) return false;
    if (boost === "tag" && !(st.tag && !st.series)) return false;
    if (boost === "none" && st.any) return false;
    if (q) {
      const hay = [x.name, kind === "ship" ? supporterSeriesNames(x).join(" ") : (seriesLabel(x) + " " + tagNames(x).join(" "))].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const prio = x => { const st = ownedStatus(x, kind, evId); return st.both ? 3 : st.any ? 2 : 0; };
  list.sort((a, b) => (prio(b) - prio(a)) || (b.rarity - a.rarity) || a.name.localeCompare(b.name));
  const info = paginateList(list, "owned", { event: evId, kind, rarity: rar, boost, boostSeries, boostTags, own, q }, 50);

  const evOpts = ownedAllEvents();
  const selEv = evOpts.find(e => e.id === String(evId)) || null;
  const evTitle = selEv ? (selEv.title + (selEv.dateLabel ? " · " + selEv.dateLabel : "")) : ("Event " + evId);

  const boostSeriesCounts = rules ? rules.series.map(id => ({
    id,
    name: seriesName.get(id) || ("Series " + id),
    count: (kind === "unit" ? DATA.units : DATA.supporters).filter(x => kind === "ship" ? ownedDerivedSeries(x) === id : holderSeriesIds(x).includes(id)).length,
  })) : [];
  const boostTagCounts = rules ? rules.tags.map(id => ({
    id,
    name: factionName.get(id) || ("Tag " + id),
    count: kind === "unit" ? DATA.units.filter(x => holderTagIds(x).includes(id)).length : 0,
  })) : [];
  view.innerHTML = `
    <h2>Event Unit</h2>
    ${hosta("Halaman ini khusus <b>unit yang kena boost event</b> — unit SSR/UR yang tidak kena boost tidak ditampilkan. Pilih event, lalu centang <b>Series</b> dan/atau <b>Tag</b> boost-nya di bawah untuk menyaring daftarnya secara fleksibel (boleh lebih dari satu). Kepemilikan unit diatur terpisah di menu <b>Koleksi Saya</b>. Aturan boost tersedia untuk Grand Offensive Vol. 1–3.")}
    <div class="owned-note">${rules ? `<b>${esc(evTitle)}</b> — ${esc(rules.note)}. <b>BISA</b> = boleh dibawa / kena boost; <b>BOTH</b> = kena series + tag sekaligus. Pengumuman resmi tidak menyebut angka pasti 100%.` : (evId ? `<b>${esc(evTitle)}</b> — aturan boost/sortie untuk event ini belum tersedia di data kita (baru Grand Offensive Vol. 1–3).` : `Pilih event untuk melihat unit yang bisa dibawa & kena boost. Total event tersedia: ${fmt(evOpts.length)} (termasuk yang sudah selesai).`)}</div>
    <div class="filters">
      <div><label>Event</label><select id="oEvent"><option value="">Tanpa event</option>${ownedEventGroups().map(g => `<optgroup label="${esc(g.label)}">${g.items.map(e => `<option value="${e.id}" ${String(evId) === e.id ? "selected" : ""}>${esc(e.title)}${e.dateLabel ? " · " + esc(e.dateLabel) : ""}</option>`).join("")}</optgroup>`).join("")}</select></div>
      <div><label>Jenis</label><select id="oKind"><option value="unit" ${kind === "unit" ? "selected" : ""}>Unit</option><option value="ship" ${kind === "ship" ? "selected" : ""}>Kapal / Supporter</option></select></div>
      <div><label>Cari</label><input type="text" id="oQ" value="${esc(rawQ)}" placeholder="Nama / series / tag…"></div>
      <div><label>Rarity</label><select id="oRar">${[["", "Semua rarity"], ["45", "UR + SSR"], ["5", "5★ UR"], ["4", "4★ SSR"], ["3", "3★ SR"], ["2", "2★ R"], ["1", "1★ N"]].map(([v, n]) => `<option value="${v}" ${rar === v ? "selected" : ""}>${n}</option>`).join("")}</select></div>
      <div><label>Boost event</label><div class="checks boostchecks">
        ${[["any", "BISA (kena boost)"], ["both", "BOTH (series+tag)"], ["series", "Series saja"], ["tag", "Tag saja"]].map(([v, n]) => `<label><input type="checkbox" class="oBoostChk" value="${v}" ${v === boost || (!boost && v === "any") ? "checked" : ""}> ${n}</label>`).join("")}
      </div></div>
      ${rules ? `<div style="flex-basis:100%"><label>Series boost</label><div class="checks boostchecks">
        ${boostSeriesCounts.map(s => `<label><input type="checkbox" class="oBoostSeriesChk" value="${s.id}" ${boostSeries.includes(s.id) ? "checked" : ""}> ${esc(s.name)} <span class="mut">(${fmt(s.count)})</span></label>`).join("")}
      </div></div>
      <div style="flex-basis:100%"><label>Tag boost</label><div class="checks boostchecks">
        ${kind === "ship" ? '<span class="mut">Kapal hanya punya series — tag tidak berlaku untuk kapal.</span>' : boostTagCounts.map(t => `<label><input type="checkbox" class="oBoostTagChk" value="${t.id}" ${boostTags.includes(t.id) ? "checked" : ""}> ${esc(t.name)} <span class="mut">(${fmt(t.count)})</span></label>`).join("")}
      </div></div>` : ""}
      <div><label>Kepemilikan</label><select id="oOwn">${[["0", "Semua"], ["1", "Yang punya"], ["2", "Belum punya"]].map(([v, n]) => `<option value="${v}" ${own === v ? "selected" : ""}>${n}</option>`).join("")}</select></div>
    </div>
    <table><thead><tr><th>${kind === "ship" ? "Kapal / Supporter" : "Unit"}</th><th class="num">Rarity</th><th>Series</th><th>Boost event</th></tr></thead>
    <tbody>${info.items.map(x => {
      const has = OWNED.has(x.id);
      const link = kind === "ship" ? `#supporter/${x.id}` : `#unit/${x.id}`;
      const ser = kind === "ship" ? (supporterSeriesNames(x).join(", ") || (seriesName.get(ownedDerivedSeries(x)) || "—")) : seriesLabel(x);
      return `<tr class="${has ? "owned-row" : ""}">
        <td><a class="rowlink" href="${link}">${imgTag(x.icon)}${esc(x.name)}</a> ${has ? pill("Dimiliki") : ""}</td>
        <td class="num">${stars(x.rarity)} ${RAR[x.rarity] || ""}</td>
        <td>${esc(ser)}</td>
        <td>${ownedBadges(x, kind, evId)}</td></tr>`;
    }).join("") || '<tr><td colspan="4" class="mut">Tidak ada yang cocok.</td></tr>'}</tbody></table>
    ${pagerHtml("owned", info)}`;

  const setF = () => {
    const chk = document.querySelector('.oBoostChk:checked');
    const bs = [...view.querySelectorAll('.oBoostSeriesChk:checked')].map(c => Number(c.value));
    const bt = [...view.querySelectorAll('.oBoostTagChk:checked')].map(c => Number(c.value));
    window.__ownedFilter = { event: $("oEvent").value, kind: $("oKind").value, rarity: $("oRar").value, boost: chk ? chk.value : "", boostSeries: bs, boostTags: bt, own: $("oOwn").value, q: $("oQ").value };
    renderOwned();
  };
  ["oEvent", "oKind", "oRar", "oOwn"].forEach(id => $(id).addEventListener("change", setF));
  view.querySelectorAll(".oBoostChk").forEach(c => c.addEventListener("change", () => {
    if (c.checked) view.querySelectorAll(".oBoostChk").forEach(o => { if (o !== c) o.checked = false; });
    else if (!view.querySelector(".oBoostChk:checked")) document.querySelector('.oBoostChk[value="any"]').checked = true;
    setF();
  }));
  view.querySelectorAll(".oBoostSeriesChk,.oBoostTagChk").forEach(c => c.addEventListener("change", setF));
  $("oQ").addEventListener("input", () => { setF(); const el = $("oQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
}

function renderCollection() {
  setNav("collection");
  const f0 = window.__collectionFilter || {};
  const rawQ = f0.q || "";
  const kind = f0.kind || "unit";
  const rar = f0.rarity === undefined ? "45" : f0.rarity;
  const own = f0.own !== undefined ? f0.own : (OWNED.size ? "1" : "0");
  window.__collectionFilter = {kind, rarity: rar, own, q: rawQ};
  const list0 = kind === "ship" ? DATA.supporters : DATA.units;
  const q = rawQ.toLowerCase();
  let list = list0.filter(x => {
    if (rar === "45") { if (x.rarity < 4) return false; }
    else if (rar && String(x.rarity) !== String(rar)) return false;
    const has = OWNED.has(x.id);
    if (own === "1" && !has) return false;
    if (own === "2" && has) return false;
    if (q) {
      const hay = [x.name, kind === "ship" ? supporterSeriesNames(x).join(" ") : (seriesLabel(x) + " " + tagNames(x).join(" "))].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).sort((a, b) => (OWNED.has(b.id) ? 1 : 0) - (OWNED.has(a.id) ? 1 : 0) || (b.rarity - a.rarity) || a.name.localeCompare(b.name));
  const info = paginateList(list, "collection", {kind, rarity: rar, own, q: rawQ}, 50);
  const ownUnits = DATA.units.filter(x => OWNED.has(x.id));
  const ownShips = DATA.supporters.filter(x => OWNED.has(x.id));
  view.innerHTML = `
    <h2>Koleksi Saya (${fmt(OWNED.size)})</h2>
    ${hosta("Tempat khusus menandai kupunya unit/kapal — terpisah dari Event Unit. Centang kolom <b>Punya</b> untuk menandai (tersimpan otomatis di browser, localStorage). Tanda ini juga dipakai filter “Yang punya” di Event Unit dan untuk menandai pilot yang sudah dipakai di Build Team.")}
    ${statBoxes("Ringkasan Koleksi", [["Unit dimiliki", fmt(ownUnits.length)], ["UR", fmt(ownUnits.filter(x => x.rarity === 5).length)], ["SSR", fmt(ownUnits.filter(x => x.rarity === 4).length)], ["Kapal dimiliki", fmt(ownShips.length)]])}
    <div class="filters">
      <div><label>Jenis</label><select id="cKind"><option value="unit" ${kind === "unit" ? "selected" : ""}>Unit</option><option value="ship" ${kind === "ship" ? "selected" : ""}>Kapal / Supporter</option></select></div>
      <div><label>Cari</label><input type="text" id="cQ" value="${esc(rawQ)}" placeholder="Nama / series / tag…"></div>
      <div><label>Rarity</label><select id="cRar">${[["", "Semua rarity"], ["45", "UR + SSR"], ["5", "5★ UR"], ["4", "4★ SSR"], ["3", "3★ SR"], ["2", "2★ R"], ["1", "1★ N"]].map(([v, n]) => `<option value="${v}" ${rar === v ? "selected" : ""}>${n}</option>`).join("")}</select></div>
      <div><label>Kepemilikan</label><select id="cOwn">${[["0", "Semua"], ["1", "Yang punya"], ["2", "Belum punya"]].map(([v, n]) => `<option value="${v}" ${own === v ? "selected" : ""}>${n}</option>`).join("")}</select></div>
      <div style="display:flex;gap:6px;align-items:flex-end"><button type="button" class="pagerbtn" id="cExp">Export</button><button type="button" class="pagerbtn" id="cImp">Import</button><button type="button" class="pagerbtn" id="cClr">Reset</button><input type="file" id="cFile" accept="application/json" hidden></div>
    </div>
    <table><thead><tr><th>Punya</th><th>${kind === "ship" ? "Kapal / Supporter" : "Unit"}</th><th class="num">Rarity</th><th>Series</th></tr></thead>
    <tbody>${info.items.map(x => {
      const has = OWNED.has(x.id);
      const link = kind === "ship" ? `#supporter/${x.id}` : `#unit/${x.id}`;
      const ser = kind === "ship" ? (supporterSeriesNames(x).join(", ") || (seriesName.get(ownedDerivedSeries(x)) || "—")) : seriesLabel(x);
      return `<tr class="${has ? "owned-row" : ""}">
        <td><input type="checkbox" class="cchk" data-id="${x.id}" ${has ? "checked" : ""} title="Tandai yang dipunyai"></td>
        <td><a class="rowlink" href="${link}">${imgTag(x.icon)}${esc(x.name)}</a></td>
        <td class="num">${stars(x.rarity)} ${RAR[x.rarity] || ""}</td>
        <td>${esc(ser)}</td></tr>`;
    }).join("") || '<tr><td colspan="4" class="mut">Tidak ada yang cocok.</td></tr>'}</tbody></table>
    ${pagerHtml("collection", info)}`;
  const setF = () => { window.__collectionFilter = {kind: $("cKind").value, rarity: $("cRar").value, own: $("cOwn").value, q: $("cQ").value}; renderCollection(); };
  ["cKind", "cRar", "cOwn"].forEach(id => $(id).addEventListener("change", setF));
  $("cQ").addEventListener("input", () => { setF(); const el = $("cQ"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
  view.querySelectorAll(".cchk").forEach(c => c.addEventListener("change", () => {
    const id = Number(c.dataset.id);
    const wasEmpty = OWNED.size === 0;
    if (c.checked) OWNED.add(id); else OWNED.delete(id);
    saveOwned();
    if (c.checked && wasEmpty && window.__collectionFilter && window.__collectionFilter.own !== "1") window.__collectionFilter.own = "1";
    renderCollection();
  }));
  $("cExp").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify([...OWNED])], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "sdgen-owned.json"; a.click(); URL.revokeObjectURL(a.href);
  });
  $("cImp").addEventListener("click", () => $("cFile").click());
  $("cFile").addEventListener("change", ev => {
    const file = ev.target.files[0]; if (!file) return;
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const arr = JSON.parse(fr.result);
        if (!Array.isArray(arr)) { alert("File JSON harus berupa array ID."); return; }
        arr.forEach(x => { const n = Number(x); if (Number.isFinite(n)) OWNED.add(n); });
        saveOwned(); renderCollection(); alert("Import " + arr.length + " entri.");
      } catch (e) { alert("File JSON tidak valid."); }
    };
    fr.readAsText(file); ev.target.value = "";
  });
  $("cClr").addEventListener("click", () => { if (confirm("Hapus semua tanda kepemilikan?")) { OWNED.clear(); saveOwned(); renderCollection(); } });
}

function enhanceTables() {
  document.querySelectorAll("#view table").forEach(table => {
    const thead = table.querySelector("thead");
    const tbody = table.querySelector("tbody");
    if (!thead || !tbody) return;
    const ths = [...thead.querySelectorAll("th")];
    ths.forEach((th, colIdx) => {
      if (th.dataset.sortable === "1") return;
      th.dataset.sortable = "1";
      th.classList.add("sortable");
      th.title = "Klik untuk sortir kolom ini";
      th.addEventListener("click", () => {
        const desc = th.classList.contains("asc");
        ths.forEach(h => h.classList.remove("asc", "desc"));
        th.classList.add(desc ? "desc" : "asc");
        const rows = [...tbody.querySelectorAll("tr")];
        const parseNum = (txt) => {
          const clean = (txt || "").replace(/,/g, "").trim();
          if (!/[0-9]/.test(clean)) return null;
          const stripped = clean.replace(/[^0-9.\-]/g, "");
          if (!stripped || stripped === "-" || stripped === ".") return null;
          const n = parseFloat(stripped);
          return Number.isFinite(n) ? n : null;
        };
        rows.sort((ra, rb) => {
          const ca = ra.children[colIdx]?.textContent || "";
          const cb = rb.children[colIdx]?.textContent || "";
          const da = ra.children[colIdx]?.dataset?.sort, db = rb.children[colIdx]?.dataset?.sort;
          const na = (da !== undefined && da !== "") ? Number(da) : parseNum(ca);
          const nb = (db !== undefined && db !== "") ? Number(db) : parseNum(cb);
          let cmp;
          if (na !== null && nb !== null) cmp = na - nb;
          else cmp = ca.trim().localeCompare(cb.trim(), "id");
          return desc ? -cmp : cmp;
        });
        for (const r of rows) tbody.appendChild(r);
      });
    });
  });
}

async function init() {
  try {
    const [slimRes, tiersRes, dmgRes] = await Promise.all([
      fetch("./data/slim.json"),
      fetch("./tiers.json"),
      fetch("./tierlist_damage.json"),
    ]);
    if (!slimRes.ok) throw new Error("slim.json HTTP " + slimRes.status);
    if (!tiersRes.ok) throw new Error("tiers.json HTTP " + tiersRes.status);
    if (!dmgRes.ok) throw new Error("tierlist_damage.json HTTP " + dmgRes.status);
    DATA = await slimRes.json();
    TIERS = await tiersRes.json();
    DMG = await dmgRes.json();
  } catch (e) {
    errBox.style.display = "block";
    errBox.textContent = "Gagal memuat data: " + e.message + " — jalankan lewat server lokal (python -m http.server di folder ini), jangan file://.";
    view.innerHTML = '<p class="mut">Data gagal dimuat.</p>';
    return;
  }
  unitById = new Map(DATA.units.map(u => [u.id, u]));
  charById = new Map(DATA.characters.map(c => [c.id, c]));
  supById = new Map(DATA.supporters.map(s => [s.id, s]));
  modById = new Map(DATA.mods.map(m => [m.id, m]));
  seriesName = new Map((DATA.series || []).map(s => [s.id, s.name]));
  factionName = new Map((DATA.factions || []).map(f => [f.id, f.name]));
  weaponNameById = new Map();
  for (const u of DATA.units) for (const w of u.weapons || []) if (w.weapon?.id) weaponNameById.set(w.weapon.id, w.weapon.name);
  usefulnessByUnit = new Map((TIERS.usefulnessTier || []).map(r => [r.unitId, r]));
  try {
    const enRes = await fetch("./data/enemies.json");
    if (enRes.ok) ENEMIES = await enRes.json();
  } catch (e) { ENEMIES = null; }
  try {
    const evRes = await fetch("./data/events.json");
    if (evRes.ok) EVENTS_DATA = await evRes.json();
  } catch (e) { EVENTS_DATA = null; }
  if (!location.hash) location.hash = "#units";
  wireGlobalPagination();
  route();
}
window.addEventListener("hashchange", route);
init();

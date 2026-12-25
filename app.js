// Findlore — a shared map of places to try.
// Plain JavaScript, no build step. Data comes from places.json; changes made in the app
// are saved in this browser (localStorage) and can be exported back into places.json.
import { ICONS } from "./icons.js";

/* ---------- Setup ---------- */

const STORE_KEY = "findlore.v1";
const BANGALORE = [77.5946, 12.9716];
const MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";

const TYPES = {
  "Food":        { cls: "eat",  icon: "tools-kitchen-2" },
  "Activity":    { cls: "act",  icon: "confetti" },
  "Stroll":      { cls: "str",  icon: "walk" },
  "Sightseeing": { cls: "sig",  icon: "building-monument", short: "Sights" },
  "Day trip":    { cls: "day",  icon: "mountain" },
};
const PRICES = ["Free", "Under ₹300", "₹300–700", "₹700–1,500", "₹1,500+", "Unknown"];

// Areas you can filter by. A place matches if its area text mentions the word.
const AREA_FILTERS = [
  ["Indiranagar", "indiranagar"], ["Koramangala", "koramangala"], ["HSR Layout", "hsr"], ["BTM Layout", "btm"],
  ["Jayanagar", "jayanagar"], ["JP Nagar", "jp nagar"], ["Basavanagudi", "basavanagudi"], ["Bellandur", "bellandur"],
  ["Whitefield", "whitefield"], ["Marathahalli", "marathahalli"], ["Brigade Road and Ashok Nagar", "brigade|ashok nagar|forum rex"],
  ["Church Street and St Marks Road", "church street|st marks"], ["MG Road and UB City", "mg road|ub city|vittal mallya"],
  ["Malleshwaram", "malleshwaram"], ["Rajajinagar", "rajajinagar"], ["Palace Road and High Grounds", "palace road|high grounds|vasanth nagar"],
  ["Mysuru", "mysuru|mysore"],
];

// Approximate centres, used to place a pin when only the area is known.
const AREA_CENTRES = [
  ["ub city", 12.9716, 77.5960], ["forum rex", 12.9705, 77.6075], ["ashok nagar", 12.9700, 77.6085], ["brigade", 12.9719, 77.6070],
  ["commercial street", 12.9822, 77.6083], ["church street", 12.9750, 77.6050], ["st marks", 12.9719, 77.6010], ["mg road", 12.9756, 77.6066],
  ["palace road", 12.9980, 77.5920], ["high grounds", 12.9900, 77.5850], ["vasanth nagar", 12.9900, 77.5950], ["shanti nagar", 12.9560, 77.5990],
  ["richmond town", 12.9600, 77.6000], ["ulsoor", 12.9810, 77.6200], ["indiranagar", 12.9719, 77.6412], ["domlur", 12.9610, 77.6387],
  ["koramangala", 12.9352, 77.6245], ["btm", 12.9166, 77.6101], ["hsr", 12.9116, 77.6474], ["bellandur", 12.9260, 77.6762],
  ["sarjapur", 12.9100, 77.6850], ["marathahalli", 12.9569, 77.7011], ["whitefield", 12.9698, 77.7500], ["jayanagar", 12.9250, 77.5938],
  ["jp nagar", 12.9063, 77.5857], ["basavanagudi", 12.9406, 77.5738], ["malleshwaram", 13.0035, 77.5640], ["rajajinagar", 12.9910, 77.5520],
  ["electronic city", 12.8452, 77.6602], ["hebbal", 13.0358, 77.5970], ["yelahanka", 13.1007, 77.5963], ["banashankari", 12.9255, 77.5468],
  ["mysuru", 12.2958, 76.6394], ["mysore", 12.2958, 76.6394],
];

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icon = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
// Which drawing heads a place's details.
const HERO = { coffee: "Café", pizza: "Pizza", burger: "Burger", beer: "Beer", soup: "Bowl", "bowl-chopsticks": "Bowl" };
const heroFor = (p) => (p.type === "Food" ? HERO[iconFor(p)] || "Plate" : p.type);
const typeOf = (p) => TYPES[toFoodType(p.type)] || TYPES["Food"];

// Eat and Café used to be separate types; both are now "Food".
const toFoodType = (t) => (t === "Eat" || t === "Café" ? "Food" : t);
const isCafe = (p) => p.cafe || /coffee|caf[eé]|bakery|bakehouse|dessert|doughnut|yogurt|patisserie|cake|pastry/i.test(`${p.cuisine} ${p.name}`);

function iconFor(p) {
  const c = `${p.cuisine} ${p.name}`.toLowerCase();
  if (p.type === "Food") {
    if (isCafe(p)) return "coffee";
    if (/pizza/.test(c)) return "pizza";
    if (/burger/.test(c)) return "burger";
    if (/brew|\bbar\b/.test(c)) return "beer";
    if (/ramen|noodle|broth/.test(c)) return "soup";
    if (/japanese|korean|asian|chinese|bao|burmese|malaysian|izakaya/.test(c)) return "bowl-chopsticks";
  }
  return typeOf(p).icon;
}

/* ---------- Saved state ---------- */

const saved = loadSaved();
function loadSaved() {
  const fallback = { names: ["Riddi", "Anand"], me: null, edits: {}, added: [], removed: [], sort: "az" };
  try {
    const s = { ...fallback, ...(JSON.parse(localStorage.getItem(STORE_KEY)) || {}) };
    if (s.names[1] === "Partner") s.names[1] = "Anand";
    return s;
  }
  catch { return fallback; }
}
function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(saved)); }
  catch { toast("Couldn't save on this device. Download your places to keep them."); }
}

let base = [];
let all = [];       // base + your edits + places you added
let filtered = [];
let selectedId = null;
let pickingId = null;
let myLocation = null;

const filters = { status: "To visit", types: new Set(), prices: new Set(), area: "", outside: "all", wanted: false, nearKm: 0, q: "" };

function rebuild() {
  const removed = new Set(saved.removed);
  all = base.filter((p) => !removed.has(p.id)).map((p) => ({ ...p, ...(saved.edits[p.id] || {}) })).concat(saved.added)
    .map((p) => (p.type === "Eat" || p.type === "Café" ? { ...p, type: "Food", cafe: p.cafe || p.type === "Café" } : p));
}
function update(id, patch) {
  const added = saved.added.find((p) => p.id === id);
  if (added) Object.assign(added, patch);
  else saved.edits[id] = { ...(saved.edits[id] || {}), ...patch };
  persist(); rebuild(); render();
}
const byId = (id) => all.find((p) => p.id === id);

/* ---------- Distance and locations ---------- */

function km(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const distanceTo = (p) => (myLocation && p.lat != null ? km(myLocation, p) : null);
const fmtKm = (d) => (d == null ? "" : d < 1 ? `${Math.round(d * 1000)} m` : `${d < 10 ? d.toFixed(1) : Math.round(d)} km`);

function areaCentre(area) {
  const a = (area || "").toLowerCase();
  if (!a || /several outlets|venue not|two stores/.test(a)) return null;
  const hit = AREA_CENTRES.find(([k]) => a.includes(k));
  return hit ? { lat: hit[1], lng: hit[2] } : null;
}

// Reads coordinates from a Google Maps link, or from "12.97, 77.64".
function parseLocation(text) {
  const t = (text || "").trim();
  const pats = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|query|ll|destination)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i, /^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{2,3}\.\d+)$/];
  for (const re of pats) {
    const m = t.match(re);
    if (m) {
      const lat = parseFloat(m[1]), lng = parseFloat(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}
const isShortLink = (t) => /goo\.gl|maps\.app/.test(t || "");

function directionsUrl(p) {
  const q = [p.name, p.area && !/several outlets|venue not/i.test(p.area) ? p.area : "", p.outOfBangalore ? "Karnataka" : "Bengaluru"].filter(Boolean).join(", ");
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;
}

/* ---------- Filtering ---------- */

function matches(p) {
  if (filters.status !== "All" && p.status !== filters.status) return false;
  if (filters.types.size && !filters.types.has(p.type)) return false;
  if (filters.prices.size && !filters.prices.has(p.price)) return false;
  if (filters.area) {
    const re = new RegExp(AREA_FILTERS.find(([l]) => l === filters.area)?.[1] || "^$", "i");
    if (!re.test(p.area || "")) return false;
  }
  if (filters.outside === "hide" && p.outOfBangalore) return false;
  if (filters.outside === "only" && !p.outOfBangalore) return false;
  if (filters.wanted && !p.wanted) return false;
  if (filters.nearKm && myLocation) {
    const d = distanceTo(p);
    if (d == null || d > filters.nearKm) return false;
  }
  if (filters.q) {
    const hay = `${p.name} ${p.cuisine} ${p.area} ${p.note} ${p.type}`.toLowerCase();
    if (!filters.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}
function sortList(list) {
  const s = saved.sort === "near" && myLocation ? "near" : saved.sort === "near" ? "az" : saved.sort;
  if (s === "near") return list.sort((a, b) => (distanceTo(a) ?? 1e9) - (distanceTo(b) ?? 1e9));
  if (s === "recent") return list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0) || a.name.localeCompare(b.name));
  return list.sort((a, b) => a.name.localeCompare(b.name));
}
const activeFilterCount = () => filters.types.size + filters.prices.size + (filters.area ? 1 : 0) + (filters.outside !== "all") + filters.wanted + (filters.nearKm ? 1 : 0);

/* ---------- Rendering ---------- */

function render() {
  filtered = sortList(all.filter(matches));
  renderChips();
  renderList();
  renderPins();
  renderPreview();
  $("#filter-dot").hidden = activeFilterCount() === 0;
}

function renderChips() {
  const st = (label) => `<button class="chip ${filters.status === label ? "on" : ""}" data-status="${label}" aria-pressed="${filters.status === label}">${label}</button>`;
  $("#quick-chips").innerHTML = st("To visit") + st("Visited") +
    `<button class="chip ${filters.wanted ? "on" : ""}" data-wanted aria-pressed="${filters.wanted}">${icon("heart")}Want to go</button>` +
    `<button class="chip ${filters.nearKm ? "on" : ""}" data-near aria-pressed="${!!filters.nearKm}">${icon("current-location")}${filters.nearKm ? `Within ${filters.nearKm} km` : "Near me"}</button>`;
}

function rowHtml(p, { flag = true } = {}) {
  const m = typeOf(p);
  const d = fmtKm(distanceTo(p));
  const sub = [p.cuisine || p.type, shortArea(p.area)].filter(Boolean).join(" · ");
  const noPin = flag && p.lat == null ? `<span class="no-pin" title="No location yet">${icon("map-pin-question")}</span>` : "";
  return `<li><button class="row" data-id="${p.id}">
    <span class="tile t-${m.cls}">${icon(iconFor(p))}</span>
    <span class="row-main"><span class="row-name">${esc(p.name)}</span><span class="row-sub">${esc(sub)}</span></span>
    <span class="row-end"><span class="row-price">${p.wanted ? `<span class="heart">${icon("heart")}</span>` : ""}${noPin}${p.price !== "Unknown" ? esc(p.price) : ""}</span>${d ? `<span>${d}</span>` : ""}</span>
  </button></li>`;
}
// A to Z lists get a letter before each group, so a long list is easier to scan.
function rowsWithLetters(list) {
  let last = "";
  return list.map((p) => {
    const c = p.name[0].toUpperCase(), letter = /[A-Z]/.test(c) ? c : "#";
    const head = letter !== last ? `<li class="letter" aria-hidden="true">${letter}</li>` : "";
    last = letter;
    return head + rowHtml(p);
  }).join("");
}
const shortArea = (a) => (a || "").split(/[(,;]/)[0].trim();

function renderList() {
  const n = filtered.length;
  const what = filters.status === "All" ? "places" : filters.status.toLowerCase();
  $("#list-title").textContent = `${n} ${what}`;
  $("#sort-label").textContent = { az: "A to Z", near: "Nearest", recent: "Newest" }[saved.sort] || "A to Z";
  const byLetter = n > 20 && (saved.sort === "az" || (saved.sort === "near" && !myLocation));
  $("#list").innerHTML = byLetter ? rowsWithLetters(filtered) : filtered.map((p) => rowHtml(p)).join("");
  const noPin = all.filter((p) => p.lat == null).length;
  $("#needs-banner").hidden = noPin === 0 || n === 0;
  $("#needs-text").textContent = `${noPin} place${noPin === 1 ? "" : "s"} need${noPin === 1 ? "s" : ""} a location`;
  $("#empty").hidden = n > 0;
  if (!n) $("#empty").innerHTML = `${ART.empty()}<p class="empty-title">${filters.q ? `Nothing found for “${esc(filters.q)}”` : "No places match these filters"}</p><p class="small">${filters.q ? "Check the spelling, or try an area or a cuisine." : "Loosen a filter to see more places."}</p><button class="btn" data-clear>${filters.q ? "Clear search and filters" : "Clear filters"}</button>`;
}

/* ---------- Map ---------- */

let map = null;
let markers = new Map();
let meMarker = null;

function initMap() {
  if (!window.maplibregl) { $("#map-error").hidden = false; return; }
  // Some browsers have graphics acceleration off, which makes the map throw. The list must still work.
  try { map = new maplibregl.Map({ container: "map", style: MAP_STYLE, center: BANGALORE, zoom: 11.3, attributionControl: { compact: true } }); }
  catch (e) { console.warn("Map:", e); map = null; $("#map-error").hidden = false; return; }
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  // Zoomed out, pins shrink to dots so they overlap less.
  const sizePins = () => $("#map-panel").classList.toggle("far", map.getZoom() < 12.6);
  map.on("zoom", sizePins); sizePins();
  // Only show the warning if the map still hasn't loaded after a while.
  // Single tiles or fonts can fail without the map being broken.
  let loaded = false;
  map.on("load", () => { loaded = true; $("#map-error").hidden = true; });
  map.on("error", (e) => console.warn("Map:", e?.error?.message || e));
  setTimeout(() => { if (!loaded) $("#map-error").hidden = false; }, 15000);
  map.on("click", (e) => {
    if (pickingId) {
      update(pickingId, { lat: +e.lngLat.lat.toFixed(6), lng: +e.lngLat.lng.toFixed(6), approximate: false });
      const name = byId(pickingId)?.name;
      stopPicking(); toast(`Pin set for ${name}`);
    } else if (selectedId) { selectedId = null; renderPins(); renderPreview(); }
  });
}

function renderPins() {
  if (!map) return;
  const keep = new Set();
  for (const p of filtered) {
    if (p.lat == null) continue;
    keep.add(p.id);
    const m = typeOf(p);
    const cls = `pin c-${m.cls}${p.approximate ? " approx" : ""}${p.status === "Visited" ? " visited" : ""}${p.id === selectedId ? " selected" : ""}`;
    let mk = markers.get(p.id);
    if (!mk) {
      const el = document.createElement("button");
      el.className = "pin-wrap";
      el.setAttribute("aria-label", p.name);
      el.appendChild(document.createElement("span"));
      el.addEventListener("click", (ev) => { ev.stopPropagation(); if (pickingId) return; select(p.id); });
      mk = new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map);
      markers.set(p.id, mk);
    }
    mk.setLngLat([p.lng, p.lat]);
    const el = mk.getElement();
    el.style.zIndex = p.id === selectedId ? "5" : "";
    el.firstChild.className = cls;
    el.firstChild.innerHTML = icon(iconFor(p));
  }
  for (const [id, mk] of markers) if (!keep.has(id)) { mk.remove(); markers.delete(id); }
}

function select(id, { fly = false } = {}) {
  selectedId = id;
  renderPins(); renderPreview();
  const p = byId(id);
  if (fly && map && p?.lat != null) map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 13.5), offset: window.matchMedia("(min-width: 900px)").matches ? [-210, 0] : [0, 0] });
}

function renderPreview() {
  const p = selectedId && byId(selectedId);
  const box = $("#preview");
  $("#map-panel").classList.toggle("has-selection", !!p && !pickingId);
  if (!p || pickingId || !filtered.some((x) => x.id === p.id)) { box.hidden = true; return; }
  const m = typeOf(p), d = fmtKm(distanceTo(p));
  box.innerHTML = `<span class="tile t-${m.cls}">${icon(iconFor(p))}</span>
    <div class="row-main"><div class="row-name">${esc(p.name)}</div><div class="row-sub">${esc([p.cuisine || p.type, p.price !== "Unknown" ? p.price : "", d].filter(Boolean).join(" · "))}</div></div>
    <a class="round-go" href="${directionsUrl(p)}" target="_blank" rel="noopener" aria-label="Directions">${icon("navigation")}</a>`;
  box.hidden = false;
}

function startPicking(id) {
  pickingId = id;
  closeSheet();
  setView("map");
  $("#pick-name").textContent = byId(id)?.name || "the place";
  $("#pick-hint").hidden = false;
  renderPreview();
}
function stopPicking() { pickingId = null; $("#pick-hint").hidden = true; renderPreview(); }

function locateMe(then) {
  if (!navigator.geolocation) { toast("This browser can't share your location."); return; }
  navigator.geolocation.getCurrentPosition((pos) => {
    myLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    if (map) {
      if (!meMarker) { const el = document.createElement("div"); el.className = "me-dot"; meMarker = new maplibregl.Marker({ element: el }); }
      meMarker.setLngLat([myLocation.lng, myLocation.lat]).addTo(map);
    }
    then?.();
    render();
  }, () => toast("Location is off. Allow it in your browser to use Near me."), { enableHighAccuracy: true, timeout: 10000 });
}

/* ---------- Sheets ---------- */

function openSheet(html, onMount, kind = "") {
  $("#scrim").dataset.kind = kind;
  $("#sheet-body").innerHTML = html;
  $("#sheet").hidden = false; $("#scrim").hidden = false;
  $("#sheet").scrollTop = 0;
  fillIcons($("#sheet"));
  onMount?.($("#sheet"));
}
function closeSheet() { $("#sheet").hidden = true; $("#scrim").hidden = true; $("#sheet-body").innerHTML = ""; }

function openPlace(id) {
  const p = byId(id); if (!p) return;
  select(id, { fly: true });
  const m = typeOf(p), d = fmtKm(distanceTo(p));
  const loc = p.lat == null
    ? `<span class="no-pin">${icon("map-pin-question")} No pin yet</span>`
    : p.approximate ? `${icon("map-pin")} Approximate pin (centre of the area)` : `${icon("map-pin-check")} Exact pin`;
  openSheet(`
    <div class="hero t-${m.cls}">${ART.hero(heroFor(p))}
      <button class="hb l" data-close aria-label="Close">${icon("arrow-left")}</button>
      <button class="hb r ${p.wanted ? "on" : ""}" data-want aria-label="Want to go">${icon("heart")}</button>
    </div>
    <div class="d-name">${esc(p.name)}</div>
    ${p.area ? `<div class="d-area">${icon("map-pin")}<span>${esc(p.area)}</span></div>` : `<div class="d-area">Area not known yet</div>`}
    <div class="tags">
      <span class="tag t-${m.cls}">${esc(p.cuisine || p.type)}</span>
      ${p.price !== "Unknown" ? `<span class="tag price">${p.price === "Free" ? "Free" : `${esc(p.price)} per person`}</span>` : `<span class="tag price">Price unknown</span>`}
      <span class="tag ${p.status === "Visited" ? "visited" : "status"}">${esc(p.status)}</span>
      ${p.outOfBangalore ? `<span class="tag price">Out of Bangalore</span>` : ""}
    </div>
    <div class="field"><label class="label" for="note">Note</label>
      <textarea class="input quiet" id="note" rows="1" placeholder="Add what to order, or who recommended it">${esc(p.note)}</textarea></div>
    <div class="loc-line">${loc} <button class="link coral" data-fix>${p.lat == null ? "Add location" : "Fix location"}</button></div>
    <div class="meta"><span>Added by ${esc(p.addedBy || "—")}</span><span>${d ? `${d} away` : ""}</span></div>
    <div class="actions">
      <a class="btn primary" href="${directionsUrl(p)}" target="_blank" rel="noopener">${icon("navigation")} Directions</a>
      <button class="btn" data-visited>${icon("circle-check")} ${p.status === "Visited" ? "Mark to visit" : "Mark visited"}</button>
      <button class="icon-btn" data-edit aria-label="Edit">${icon("edit")}</button>
    </div>`, (el) => {
    $("#note", el).addEventListener("change", (e) => { update(id, { note: e.target.value.trim() }); toast("Note saved"); });
    $("[data-want]", el).onclick = (e) => { const on = !byId(id).wanted; update(id, { wanted: on }); e.currentTarget.classList.toggle("on", on); toast(on ? "Added to Want to go" : "Removed from Want to go"); };
    $("[data-visited]", el).onclick = () => { const v = byId(id).status === "Visited" ? "To visit" : "Visited"; update(id, { status: v }); toast(v === "Visited" ? "Marked visited" : "Moved back to To visit"); openPlace(id); };
    $("[data-fix]", el).onclick = () => openFix(id);
    $("[data-edit]", el).onclick = () => openEditor(id);
  }, "place");
}

function openFix(id) {
  const p = byId(id);
  openSheet(`
    <div class="sheet-head"><h3>Location for ${esc(p.name)}</h3><button class="icon-btn" data-close aria-label="Close">${icon("x")}</button></div>
    <div class="field"><label class="label" for="loc-link">Google Maps link</label><input class="input" id="loc-link" placeholder="https://www.google.com/maps/place/…" autocomplete="off"></div>
    <div id="loc-status"></div>
    <details class="help"><summary>Where do I find the link?</summary><p>Open the place in Google Maps on a computer and copy the link from the address bar. Short links that start with maps.app.goo.gl don't include the spot, so open them first, then copy the full link.</p></details>
    <div class="sheet-foot">
      <button class="btn" data-pick>${icon("map-pin")} Tap on the map</button>
      <button class="btn primary" data-save>Save location</button>
    </div>`, (el) => {
    const input = $("#loc-link", el), status = $("#loc-status", el);
    const check = () => {
      const t = input.value, spot = parseLocation(t);
      status.innerHTML = !t ? "" : spot ? `<div class="banner ok"><span class="mini-art">${ART.pin("ok")}</span>Found the spot: ${spot.lat.toFixed(5)}, ${spot.lng.toFixed(5)}</div>`
        : `<div class="banner warn"><span class="mini-art">${ART.pin("warn")}</span>${isShortLink(t) ? "That's a short link. Open it, then copy the full link from the address bar." : "Couldn't find coordinates in that link."}</div>`;
      return spot;
    };
    input.addEventListener("input", check);
    $("[data-pick]", el).onclick = () => startPicking(id);
    $("[data-save]", el).onclick = () => {
      const spot = check(); if (!spot) { input.focus(); return; }
      update(id, { lat: spot.lat, lng: spot.lng, approximate: false });
      toast("Location saved"); openPlace(id);
    };
  });
}

function chipGroup(name, options, current, multi = false) {
  return `<div class="choice" data-group="${name}">${options.map((o) =>
    `<button type="button" class="chip ${(multi ? current.has(o) : current === o) ? "on" : ""}" data-val="${esc(o)}">${o === "Unknown" ? "Not sure" : esc(o)}</button>`).join("")}</div>`;
}
function typeGrid(current, multi = false) {
  return `<div class="type-grid" data-group="type">${Object.entries(TYPES).map(([t, m]) =>
    `<button type="button" class="type-tile t-${m.cls} ${(multi ? current.has(t) : current === t) ? "on" : ""}" data-val="${esc(t)}">${icon(m.icon)}${m.short || t}</button>`).join("")}</div>`;
}
function wireGroup(el, name, multi, onChange) {
  const g = $(`[data-group="${name}"]`, el);
  g.addEventListener("click", (e) => {
    const b = e.target.closest("[data-val]"); if (!b) return;
    if (multi) b.classList.toggle("on");
    else { $$("[data-val]", g).forEach((x) => x.classList.toggle("on", x === b)); }
    onChange?.();
  });
  return () => multi ? $$(".on", g).map((b) => b.dataset.val) : ($(".on", g)?.dataset.val || "");
}

function openFilters() {
  const draft = { ...filters, types: new Set(filters.types), prices: new Set(filters.prices) };
  openSheet(`
    <div class="sheet-head"><h3>Filters</h3><button class="link coral" data-clearall>Clear all</button></div>
    <div class="field"><p class="label">Type</p>${typeGrid(draft.types, true)}</div>
    <div class="field"><p class="label">Price per person</p>${chipGroup("price", PRICES, draft.prices, true)}</div>
    <div class="group">
      <div class="two"><div class="field"><label class="label" for="f-area">Area</label>
        <select class="input" id="f-area"><option value="">Anywhere</option>${AREA_FILTERS.map(([l]) => `<option ${draft.area === l ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>
      <div class="field"><label class="label" for="f-out">Outside Bangalore</label>
        <select class="input" id="f-out"><option value="all">Show</option><option value="hide" ${draft.outside === "hide" ? "selected" : ""}>Hide</option><option value="only" ${draft.outside === "only" ? "selected" : ""}>Only these</option></select></div></div>
      <div class="field"><div class="range-row"><label class="label" for="f-near">Near me</label><span id="near-val">${draft.nearKm ? `${draft.nearKm} km` : "Off"}</span></div>
        <input type="range" id="f-near" min="0" max="20" step="1" value="${draft.nearKm}">
        <p class="muted small" id="near-help">${myLocation ? "Straight-line distance from where you are." : "Uses your location when you turn it on."}</p></div>
    </div>
    <div class="group">
      <div class="field"><p class="label">Status</p>${chipGroup("status", ["To visit", "Visited", "All"], draft.status)}</div>
      <label class="toggle"><span>Only places marked Want to go</span><input type="checkbox" id="f-want" ${draft.wanted ? "checked" : ""}></label>
    </div>
    <div class="sheet-foot"><button class="btn" data-close>Cancel</button><button class="btn primary" data-apply>Show places</button></div>`, (el) => {
    const getTypes = wireGroup(el, "type", true, count), getPrices = wireGroup(el, "price", true, count), getStatus = wireGroup(el, "status", false, count);
    const near = $("#f-near", el);
    ["#f-area", "#f-out", "#f-want"].forEach((s) => $(s, el).addEventListener("change", count));
    near.addEventListener("input", () => { $("#near-val", el).textContent = +near.value ? `${near.value} km` : "Off"; count(); });
    near.addEventListener("change", () => { if (+near.value && !myLocation) locateMe(count); });
    function read() {
      return { ...filters, types: new Set(getTypes()), prices: new Set(getPrices()), status: getStatus() || "To visit",
        area: $("#f-area", el).value, outside: $("#f-out", el).value, wanted: $("#f-want", el).checked, nearKm: +near.value };
    }
    function count() {
      const f = read(), keep = Object.assign({}, filters);
      Object.assign(filters, f); const n = all.filter(matches).length; Object.assign(filters, keep);
      $("[data-apply]", el).textContent = `Show ${n} place${n === 1 ? "" : "s"}`;
    }
    count();
    $("[data-apply]", el).onclick = () => { Object.assign(filters, read()); closeSheet(); render(); };
    $("[data-clearall]", el).onclick = () => { clearFilters(); closeSheet(); };
  });
}
function clearFilters() {
  Object.assign(filters, { status: "To visit", types: new Set(), prices: new Set(), area: "", outside: "all", wanted: false, nearKm: 0 });
  render();
}

function openEditor(id = null) {
  const p = id ? byId(id) : { name: "", area: "", type: "Food", price: "Unknown", cuisine: "", note: "" };
  openSheet(`
    <div class="sheet-head"><h3>${id ? "Edit place" : "Add a place"}</h3><button class="icon-btn" data-close aria-label="Close">${icon("x")}</button></div>
    <div class="two"><div class="field"><label class="label" for="e-name">Name</label><input class="input" id="e-name" value="${esc(p.name)}" placeholder="Nomeli" autocomplete="off"></div>
    <div class="field"><label class="label" for="e-area">Area</label><input class="input" id="e-area" value="${esc(p.area)}" placeholder="Indiranagar" autocomplete="off"></div></div>
    ${id ? "" : `<div class="field"><label class="label" for="e-link">Google Maps link, for an exact pin (optional)</label><input class="input" id="e-link" placeholder="https://www.google.com/maps/place/…" autocomplete="off"></div>`}
    <div id="e-status"></div>
    <div class="field"><p class="label">Type</p>${typeGrid(p.type)}</div>
    <div class="field"><p class="label">Price per person</p>${chipGroup("price", PRICES, p.price)}</div>
    <div class="group"><div class="field"><label class="label" for="e-cuisine">Cuisine or kind of place (optional)</label><input class="input" id="e-cuisine" value="${esc(p.cuisine)}" placeholder="Café, matcha" autocomplete="off"></div>
    <div class="field"><label class="label" for="e-note">Note (optional)</label><textarea class="input" id="e-note" placeholder="Aesthetic café, try the matcha">${esc(p.note)}</textarea></div></div>
    <p class="small error" id="e-error" role="alert" hidden>Give the place a name first.</p>
    <div class="sheet-foot">${id ? `<button class="btn danger" data-delete>${icon("trash")} Delete</button>` : ""}<button class="btn primary" data-save>${id ? "Save changes" : "Save place"}</button></div>`, (el) => {
    const getType = wireGroup(el, "type", false), getPrice = wireGroup(el, "price", false);
    const status = $("#e-status", el), link = $("#e-link", el), area = $("#e-area", el);
    const where = () => {
      const fromLink = link && parseLocation(link.value);
      if (fromLink) return { ...fromLink, approximate: false, how: "link" };
      const c = areaCentre(area.value);
      return c ? { ...c, approximate: true, how: "area" } : null;
    };
    const show = () => {
      if (id) return;
      const w = where();
      status.innerHTML = w?.how === "link" ? `<div class="banner ok"><span class="mini-art">${ART.pin("ok")}</span>Found it: exact pin from the link</div>`
        : w ? `<div class="banner ok"><span class="mini-art">${ART.pin("ok")}</span>Approximate pin near ${esc(shortArea(area.value))}</div>`
        : area.value || link?.value ? `<div class="banner warn"><span class="mini-art">${ART.pin("warn")}</span>No pin yet. You can add the location later.</div>` : "";
    };
    area.addEventListener("input", show); link?.addEventListener("input", show);
    $("#e-name", el).addEventListener("input", () => { $("#e-error", el).hidden = true; });
    $("[data-save]", el).onclick = () => {
      const name = $("#e-name", el).value.trim();
      if (!name) { $("#e-error", el).hidden = false; $("#e-name", el).focus(); return; }
      const fields = { name, area: area.value.trim(), type: getType() || "Food", price: getPrice() || "Unknown", cuisine: $("#e-cuisine", el).value.trim(), note: $("#e-note", el).value.trim() };
      if (id) { update(id, fields); toast("Saved"); openPlace(id); return; }
      const w = where();
      const place = { id: `u${Date.now().toString(36)}`, ...fields, status: "To visit", outOfBangalore: false, addedBy: currentName(), addedAt: Date.now(),
        lat: w ? +w.lat.toFixed(6) : null, lng: w ? +w.lng.toFixed(6) : null, approximate: w ? w.approximate : false };
      saved.added.push(place); persist(); rebuild(); render();
      toast(`${name} added`); openPlace(place.id);
    };
    $("[data-delete]", el)?.addEventListener("click", () => {
      if (!confirm(`Delete ${p.name} from your list? You can get it back by resetting your changes in settings.`)) return;
      if (saved.added.some((x) => x.id === id)) saved.added = saved.added.filter((x) => x.id !== id);
      else saved.removed.push(id);
      persist(); rebuild(); selectedId = null; closeSheet(); render(); toast("Deleted");
    });
  });
}

function openNeedsLocation() {
  const list = all.filter((p) => p.lat == null).sort((a, b) => a.name.localeCompare(b.name));
  openSheet(`
    <div class="sheet-head"><h3>Places without a pin</h3><button class="icon-btn" data-close aria-label="Close">${icon("x")}</button></div>
    <p class="muted small" style="margin-bottom:6px">Chains, places with several outlets and ideas without a venue have no single spot. Add a location to any you want on the map.</p>
    <ul class="list">${list.map((p) => rowHtml(p, { flag: false })).join("")}</ul>`, (el) => {
    $(".list", el).addEventListener("click", (e) => { const r = e.target.closest(".row"); if (r) openFix(r.dataset.id); });
  });
}

/* ---------- Exact pins from OpenStreetMap (Photon search) ---------- */

let finding = false;
async function findExactPins(el) {
  if (finding) return;
  const todo = all.filter((p) => p.approximate && !p.osmTried && !/several outlets/i.test(p.area || ""));
  if (!todo.length) { toast("Nothing left to look up"); return; }
  finding = true;
  const out = $("#find-status", el);
  let found = 0, done = 0;
  for (const p of todo) {
    if (!document.body.contains(out)) break; // sheet closed: stop
    done++;
    out.textContent = `Looking up ${done} of ${todo.length}: ${p.name} (${found} found)`;
    try {
      const where = shortArea(p.area);
      const q = `${p.name} ${where} ${p.outOfBangalore ? "Karnataka" : "Bengaluru"}`;
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=3&lat=${p.lat}&lon=${p.lng}&bbox=74.0,11.5,78.6,18.5`;
      const res = await fetch(url);
      const data = await res.json();
      const words = p.name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !["the", "and", "cafe", "restaurant", "bar"].includes(w));
      const hit = (data.features || []).find((f) => {
        const n = (f.properties?.name || "").toLowerCase();
        const [lng, lat] = f.geometry.coordinates;
        const close = km({ lat, lng }, p) < (p.outOfBangalore ? 60 : 8);
        return close && words.some((w) => n.includes(w));
      });
      if (hit) {
        const [lng, lat] = hit.geometry.coordinates;
        update(p.id, { lat: +lat.toFixed(6), lng: +lng.toFixed(6), approximate: false, osmTried: true });
        found++;
      } else update(p.id, { osmTried: true });
    } catch { out.textContent = "The lookup service didn't answer. Try again later."; break; }
    await new Promise((r) => setTimeout(r, 1100)); // be polite: about one request a second
  }
  finding = false;
  if (document.body.contains(out)) out.textContent = `Done: exact pins for ${found} of ${done} places. Download your places to keep them.`;
}

/* ---------- Settings, export and import ---------- */

const currentName = () => saved.names[saved.me ?? 0] || "Riddi";

function openSettings() {
  const approx = all.filter((p) => p.approximate).length, noPin = all.filter((p) => p.lat == null).length;
  const changed = Object.keys(saved.edits).length + saved.added.length + saved.removed.length;
  openSheet(`
    <div class="sheet-head"><h3>Settings</h3><button class="icon-btn" data-close aria-label="Close">${icon("x")}</button></div>
    <div class="field"><p class="label">Names</p>
      <div class="who">${saved.names.map((n, i) => `<label class="who-btn ${saved.me === i ? "on" : ""}"><input type="radio" name="me" value="${i}" ${saved.me === i ? "checked" : ""} class="radio"><input class="nm" data-i="${i}" value="${esc(n)}" aria-label="Name ${i + 1}"></label>`).join("")}</div>
      <p class="muted small gap">The selected name is you on this device.</p></div>
    <div class="group"><h4>Exact pins</h4>
      <p class="body">${approx} places are pinned to the middle of their area, and ${noPin} have no pin. This looks each one up by name and moves the pin when it finds a match. Keep this open while it runs, about ${Math.max(1, Math.round(approx * 1.5 / 60))} minutes.</p>
      <button class="btn block" data-find>${icon("map-pin-check")} Find exact pins</button>
      <p class="muted small" id="find-status" role="status"></p></div>
    <div class="group"><h4>Your changes</h4>
      <p class="body">${changed ? `${changed} change${changed === 1 ? " is" : "s are"} saved on this device only.` : "You haven't changed anything on this device yet."}</p>
      <div class="actions even"><button class="btn" data-export>${icon("download")} Download places</button><label class="btn" tabindex="0">${icon("upload")} Load a file<input type="file" accept=".json,application/json" id="import" hidden></label></div>
      <details class="help"><summary>How do we both see the changes?</summary><p>Download your places, then upload that file to your GitHub repository in place of places.json. Everyone who opens Findlore will then see it.</p></details>
      ${changed ? `<button class="link" data-reset>${icon("trash")} Undo all changes on this device</button>` : ""}</div>
    <p class="muted small">Map © OpenStreetMap contributors · tiles by OpenFreeMap · search by Photon. Made by Riddi.</p>`, (el) => {
    $$(".nm", el).forEach((inp) => inp.addEventListener("change", () => { saved.names[+inp.dataset.i] = inp.value.trim() || saved.names[+inp.dataset.i]; persist(); }));
    $$("input[name=me]", el).forEach((r) => r.addEventListener("change", () => { saved.me = +r.value; persist(); $$(".who-btn", el).forEach((b, i) => b.classList.toggle("on", i === saved.me)); }));
    $("[data-find]", el).onclick = () => findExactPins(el);
    $("[data-export]", el).onclick = exportPlaces;
    $("#import", el).addEventListener("change", (e) => importPlaces(e.target.files[0]));
    $("[data-reset]", el)?.addEventListener("click", () => {
      if (!confirm("Undo every change made on this device and go back to places.json? This can't be undone.")) return;
      Object.assign(saved, { edits: {}, added: [], removed: [] }); persist(); rebuild(); render(); closeSheet(); toast("Back to places.json");
    });
  });
}

function exportPlaces() {
  const clean = all.map(({ osmTried, ...p }) => p);
  const blob = new Blob([JSON.stringify(clean, null, 1)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "places.json" });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast("places.json downloaded");
}

async function importPlaces(file) {
  if (!file) return;
  try {
    const list = JSON.parse(await file.text());
    if (!Array.isArray(list)) throw new Error();
    const baseIds = new Set(base.map((p) => p.id));
    let n = 0;
    for (const p of list) {
      if (!p || typeof p.name !== "string" || !p.id) continue;
      if (baseIds.has(p.id)) saved.edits[p.id] = { ...p };
      else { saved.added = saved.added.filter((x) => x.id !== p.id); saved.added.push(p); }
      n++;
    }
    persist(); rebuild(); render(); closeSheet(); toast(`Imported ${n} places`);
  } catch { toast("That file isn't a Findlore places.json"); }
}

/* ---------- Welcome ---------- */

function showWelcome() {
  let pick = saved.me ?? 0;
  const draw = () => {
    $("#who").innerHTML = saved.names.map((n, i) => `
      <div class="who-btn ${i === pick ? "on" : ""}" data-i="${i}">
        <span class="av" style="background:${i ? "var(--str-bg)" : "var(--act-bg)"};color:${i ? "var(--str-fg)" : "var(--act-fg)"}">${esc((n || "?")[0].toUpperCase())}</span>
        <input value="${esc(n)}" aria-label="Name ${i + 1}">
        ${i === pick ? `<span class="check">${icon("circle-check")}</span>` : ""}
      </div>`).join("");
    $$("#who .who-btn").forEach((b) => {
      b.addEventListener("click", (e) => { if (e.target.tagName === "INPUT" && +b.dataset.i === pick) return; pick = +b.dataset.i; keepNames(); draw(); });
    });
  };
  const keepNames = () => $$("#who input").forEach((inp, i) => { saved.names[i] = inp.value.trim() || saved.names[i]; });
  $("#welcome-art").innerHTML = ART.welcome();
  draw();
  $("#welcome").hidden = false;
  $("#welcome-go").onclick = () => { keepNames(); saved.me = pick; persist(); $("#welcome").hidden = true; toast(`Hi ${currentName()}`); };
}

/* ---------- Views, toasts, events ---------- */

function setView(v) {
  if (v === "add") { openEditor(); return; }
  $("#app").dataset.view = v;
  $$(".tabbar button").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
  if (v === "map" && map) setTimeout(() => map.resize(), 0);
}

let toastTimer;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

function fillIcons(root = document) { $$("[data-icon]", root).forEach((el) => { el.innerHTML = icon(el.dataset.icon); el.removeAttribute("data-icon"); }); }

function wire() {
  $("#search").addEventListener("input", (e) => { filters.q = e.target.value.trim(); render(); });
  $("#open-filters").onclick = openFilters;
  $("#open-settings").onclick = openSettings;
  $("#add-desktop").onclick = () => openEditor();
  $("#needs-banner").onclick = openNeedsLocation;
  $("#pick-cancel").onclick = stopPicking;
  $("#scrim").onclick = closeSheet;
  $("#sheet").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (pickingId) stopPicking(); else closeSheet(); } });
  $$(".tabbar button").forEach((b) => (b.onclick = () => setView(b.dataset.view)));
  $("#list").addEventListener("click", (e) => { const r = e.target.closest(".row"); if (r) openPlace(r.dataset.id); });
  $("#empty").addEventListener("click", (e) => { if (e.target.closest("[data-clear]")) { $("#search").value = ""; filters.q = ""; clearFilters(); } });
  $("#preview").addEventListener("click", (e) => { if (!e.target.closest("a")) openPlace(selectedId); });
  $("#sort-btn").onclick = () => {
    const order = ["az", "near", "recent"], next = order[(order.indexOf(saved.sort) + 1) % order.length];
    saved.sort = next; persist();
    if (next === "near" && !myLocation) locateMe(); else render();
  };
  $("#quick-chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    if (b.dataset.status) filters.status = filters.status === b.dataset.status ? "All" : b.dataset.status;
    else if (b.dataset.type) { const t = b.dataset.type; filters.types.has(t) ? filters.types.delete(t) : filters.types.add(t); }
    else if ("wanted" in b.dataset) filters.wanted = !filters.wanted;
    else if ("near" in b.dataset) {
      if (filters.nearKm) filters.nearKm = 0;
      else { filters.nearKm = 5; if (!myLocation) { locateMe(); return; } }
    }
    render();
  });
}

/* ---------- Illustrations (flat inline SVG in the app's pastels) ---------- */

const ART = {
  welcome: () => `<svg viewBox="0 0 180 110" aria-hidden="true">
    <circle cx="150" cy="22" r="12" fill="#FCD9A0"/>
    <path d="M0 95 Q45 70 90 92 T180 88 L180 110 L0 110Z" fill="#DFF4EC"/>
    <path d="M40 38 L68 30 L96 38 L124 30 L124 82 L96 90 L68 82 L40 90Z" fill="#fff" stroke="#EADFD3" stroke-width="1.5"/>
    <path d="M68 30 L68 82 M96 38 L96 90" stroke="#EADFD3" stroke-width="1.5"/>
    <path d="M54 72 Q75 50 92 62 T112 46" stroke="#D85A30" stroke-width="1.8" stroke-dasharray="3 3" fill="none"/>
    <circle cx="54" cy="72" r="5" fill="#5A50C2"/>
    <path d="M112 30 C104 30 104 41 112 50 C120 41 120 30 112 30Z" fill="#D85A30"/><circle cx="112" cy="37" r="2.6" fill="#fff"/>
    <path d="M83 52 c-3 -4 -9 -1 -6 3 l6 6 l6 -6 c3 -4 -3 -7 -6 -3z" fill="#F4A3B8"/>
    <rect x="138" y="70" width="16" height="13" rx="3" fill="#fff" stroke="#9A6512" stroke-width="1.5"/><path d="M154 74 q5 2 0 6" stroke="#9A6512" stroke-width="1.5" fill="none"/>
    <path d="M142 66 q2 -3 0 -6 M148 66 q2 -3 0 -6" stroke="#C9B9AA" stroke-width="1.2" fill="none"/>
    <path d="M18 92 L18 74" stroke="#7FB46A" stroke-width="2"/><circle cx="18" cy="70" r="8" fill="#A9D69A"/></svg>`,

  pin: (kind) => kind === "ok"
    ? `<svg viewBox="0 0 24 24"><path d="M12 2 C6 2 6 10 12 18 C18 10 18 2 12 2Z" fill="#9FE1CB" stroke="#16775B" stroke-width="1.2"/><path d="M9 8.5 l2 2 l4 -4" stroke="#16775B" stroke-width="1.5" fill="none" stroke-linecap="round"/><ellipse cx="12" cy="21" rx="4" ry="1.2" fill="#BFE6D6"/></svg>`
    : `<svg viewBox="0 0 24 24"><path d="M12 2 C6 2 6 10 12 18 C18 10 18 2 12 2Z" fill="#FCD9A0" stroke="#C98A1B" stroke-width="1.2"/><text x="12" y="11.5" font-size="8" text-anchor="middle" fill="#8A5A0B" font-family="sans-serif">?</text><ellipse cx="12" cy="21" rx="4" ry="1.2" fill="#EAD7B4"/></svg>`,

  empty: () => `<svg viewBox="0 0 160 100" aria-hidden="true">
    <ellipse cx="80" cy="88" rx="56" ry="7" fill="#F3ECE3"/>
    <path d="M40 30 L64 24 L88 30 L112 24 L112 76 L88 82 L64 76 L40 82Z" fill="#fff" stroke="#EADFD3" stroke-width="1.5"/>
    <path d="M64 24 L64 76 M88 30 L88 82" stroke="#EADFD3" stroke-width="1.5"/>
    <circle cx="118" cy="40" r="13" fill="none" stroke="#7A6F66" stroke-width="3"/><path d="M127 50 L138 62" stroke="#7A6F66" stroke-width="4" stroke-linecap="round"/>
    <text x="118" y="45" font-size="13" text-anchor="middle" fill="#A89C91" font-family="sans-serif">?</text></svg>`,

  hero: (type) => {
    const s = {
      "Bowl": `<circle cx="170" cy="22" r="30" fill="#FBD3C4"/>
        <path d="M62 70 Q100 104 138 70 Z" fill="#fff" stroke="#B4482A" stroke-width="1.6"/>
        <path d="M66 70 Q100 56 134 70" fill="#FBD3C4" stroke="#B4482A" stroke-width="1.4"/>
        <path d="M104 64 L132 30 M112 66 L140 34" stroke="#B4482A" stroke-width="2" stroke-linecap="round"/>
        <path d="M88 50 q3 -6 0 -12 M98 48 q3 -6 0 -12" stroke="#E7A992" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
      "Plate": `<circle cx="34" cy="106" r="30" fill="#FBD3C4"/>
        <circle cx="100" cy="64" r="32" fill="#fff" stroke="#B4482A" stroke-width="1.6"/><circle cx="100" cy="64" r="21" fill="#FBD3C4"/>
        <path d="M54 36 V52 M49 36 V46 Q49 52 54 52 Q59 52 59 46 V36 M54 52 V94" stroke="#B4482A" stroke-width="2" fill="none" stroke-linecap="round"/>
        <path d="M146 94 V36 Q155 46 153 66 H146" stroke="#B4482A" stroke-width="2" fill="#fff" stroke-linecap="round" stroke-linejoin="round"/>`,
      "Pizza": `<circle cx="168" cy="26" r="28" fill="#FBD3C4"/>
        <path d="M62 42 Q100 22 138 42 L100 106 Z" fill="#FCD9A0" stroke="#B4482A" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M58 42 Q100 18 142 42" stroke="#B4482A" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M58 42 Q100 18 142 42" stroke="#F0B27A" stroke-width="4" fill="none" stroke-linecap="round"/>
        <circle cx="88" cy="54" r="6" fill="#D85A30"/><circle cx="112" cy="52" r="5" fill="#D85A30"/><circle cx="101" cy="75" r="5.5" fill="#D85A30"/><path d="M98 60 l5 3 M86 68 l4 -2" stroke="#4C7A18" stroke-width="2" stroke-linecap="round"/>`,
      "Burger": `<circle cx="32" cy="28" r="28" fill="#FBD3C4"/>
        <path d="M66 58 Q68 32 100 32 Q132 32 134 58 Z" fill="#F0B27A" stroke="#B4482A" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M88 44 l4 -2 M102 40 l4 1 M114 48 l4 -1" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
        <path d="M62 64 q6 7 12 0 t13 0 t13 0 t13 0 t13 0 t12 0" stroke="#7FB46A" stroke-width="4" fill="none" stroke-linecap="round"/>
        <rect x="66" y="70" width="68" height="10" rx="5" fill="#B4482A"/><path d="M66 85 H134 Q134 98 122 98 H78 Q66 98 66 85 Z" fill="#F0B27A" stroke="#B4482A" stroke-width="1.6" stroke-linejoin="round"/>`,
      "Beer": `<circle cx="168" cy="98" r="30" fill="#FBD3C4"/>
        <path d="M78 46 H118 L115 100 H81 Z" fill="#FCD9A0" stroke="#B4482A" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M117 56 H128 Q134 56 133 63 L131 80 Q130 86 124 86 H116" stroke="#B4482A" stroke-width="1.6" fill="none"/>
        <path d="M76 48 Q70 38 80 35 Q84 24 96 29 Q106 22 112 32 Q124 34 120 48 Z" fill="#fff" stroke="#B4482A" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M90 60 V88 M99 60 V88 M108 60 V88" stroke="#E9B565" stroke-width="2.4" stroke-linecap="round"/>`,
      "Café": `<circle cx="30" cy="24" r="26" fill="#F8E0B4"/>
        <rect x="76" y="48" width="44" height="38" rx="8" fill="#fff" stroke="#9A6512" stroke-width="1.6"/>
        <path d="M120 58 q14 4 0 16" stroke="#9A6512" stroke-width="1.6" fill="none"/>
        <path d="M86 40 q4 -8 0 -16 M98 40 q4 -8 0 -16 M110 40 q4 -8 0 -16" stroke="#D6B98A" stroke-width="1.6" fill="none" stroke-linecap="round"/>
        <ellipse cx="98" cy="92" rx="34" ry="5" fill="#F3DDB2"/>`,
      "Activity": `<circle cx="168" cy="26" r="28" fill="#DCD8FB"/>
        <path d="M70 92 L96 40 L122 92 Z" fill="#fff" stroke="#5A50C2" stroke-width="1.6"/>
        <circle cx="60" cy="34" r="4" fill="#F4A3B8"/><circle cx="140" cy="30" r="3.5" fill="#FCD9A0"/><circle cx="150" cy="62" r="4" fill="#9FE1CB"/>
        <rect x="46" y="58" width="7" height="7" rx="1.5" fill="#FCD9A0" transform="rotate(20 49 61)"/><rect x="128" y="46" width="6" height="6" rx="1.5" fill="#F4A3B8" transform="rotate(-15 131 49)"/>
        <path d="M96 40 q10 -14 24 -10" stroke="#5A50C2" stroke-width="1.6" fill="none"/>`,
      "Stroll": `<circle cx="36" cy="24" r="16" fill="#FCD9A0"/>
        <path d="M0 96 Q60 70 120 88 T200 80 L200 128 L0 128Z" fill="#BFE6D6"/>
        <path d="M70 128 Q92 96 120 88" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/>
        <path d="M150 84 L150 60" stroke="#16775B" stroke-width="2.5"/><circle cx="150" cy="54" r="13" fill="#9FE1CB"/>
        <path d="M172 80 L172 64" stroke="#16775B" stroke-width="2"/><circle cx="172" cy="60" r="9" fill="#9FE1CB"/>
        <path d="M44 84 L44 66" stroke="#16775B" stroke-width="2"/><circle cx="44" cy="61" r="10" fill="#9FE1CB"/>`,
      "Sightseeing": `<circle cx="168" cy="24" r="26" fill="#CFE4F8"/>
        <rect x="68" y="56" width="64" height="34" fill="#fff" stroke="#2A6BB0" stroke-width="1.6"/>
        <path d="M62 56 L100 34 L138 56 Z" fill="#fff" stroke="#2A6BB0" stroke-width="1.6"/>
        <path d="M80 60 V86 M93 60 V86 M107 60 V86 M120 60 V86" stroke="#2A6BB0" stroke-width="1.6"/>
        <path d="M60 92 H140" stroke="#2A6BB0" stroke-width="2"/><circle cx="100" cy="48" r="3" fill="#2A6BB0"/>`,
      "Day trip": `<circle cx="160" cy="26" r="14" fill="#FCD9A0"/>
        <path d="M0 110 L60 46 L100 84 L130 56 L200 110 Z" fill="#CFE5B4"/>
        <path d="M60 46 L48 59 L58 56 L66 62 L72 58 Z" fill="#fff"/>
        <path d="M0 128 Q100 96 200 120 L200 128 Z" fill="#A9D69A"/>
        <path d="M120 98 q14 -10 30 -4" stroke="#fff" stroke-width="3" fill="none" stroke-dasharray="4 4"/>`,
    }[type] || "";
    return `<svg viewBox="0 0 200 128" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${s}</svg>`;
  },
};

/* ---------- Start ---------- */

async function start() {
  fillIcons();
  $("#needs-art").innerHTML = ART.pin("warn");
  wire();
  setView(window.matchMedia("(min-width: 900px)").matches ? "list" : "map");
  try {
    // The single-file version carries its places inside the page.
    if (window.FINDLORE_PLACES) base = window.FINDLORE_PLACES;
    else base = await (await fetch("places.json", { cache: "no-cache" })).json();
  } catch {
    toast("Couldn't load places.json");
    base = [];
  }
  rebuild();
  initMap();
  render();
  if (saved.me == null) showWelcome();
}
start();

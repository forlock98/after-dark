// ============================================================
//  App logic. Content lives in cards.js and positions.js.
// ============================================================

const LEVELS = {
  1: { name: "Simple", tag: "Flirt & Laugh", color: "var(--lvl1)" },
  2: { name: "Mid", tag: "Get connected & intimate", color: "var(--lvl2)" },
  3: { name: "Hard", tag: "Romantic & sexual", color: "var(--lvl3)" },
  4: { name: "Taboo", tag: "Spicy, daring & kinky", color: "var(--lvl4)" }
};
const TYPES = {
  answer: { label: "Answer", color: "var(--answer)" },
  action: { label: "Action", color: "var(--action)" },
  special: { label: "Special", color: "var(--special)" }
};
const TYPE_WEIGHTS = { answer: 45, action: 45, special: 10 };
const SPECIAL_LABELS = ["Redeem later", "Picture request", "Video request", "Punishment"];

// ---------- storage ----------
const KEY_SESSION = "ad.session";
const KEY_CUSTOM = "ad.customCards";
const KEY_FILTERS = "ad.posFilters";

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

// ---------- card data ----------
// Default cards come from cards.js. Changes made in the app are stored as:
//   added:  cards created (or edited copies) on this phone
//   hidden: ids of default cards deleted/edited on this phone
function hash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function getCustom() {
  const c = load(KEY_CUSTOM, null);
  return c && Array.isArray(c.added) && Array.isArray(c.hidden) ? c : { added: [], hidden: [] };
}

function allCards() {
  const custom = getCustom();
  const hidden = new Set(custom.hidden);
  const out = [];
  for (const level of [1, 2, 3, 4]) {
    for (const type of Object.keys(TYPES)) {
      const list = (CARDS[level] && CARDS[level][type]) || [];
      for (const text of list) {
        const id = "d" + hash(level + "|" + type + "|" + text);
        if (!hidden.has(id)) out.push({ id, level, type, text, custom: false });
      }
    }
  }
  for (const c of custom.added) out.push({ ...c, custom: true });
  return out;
}

function splitSpecial(text) {
  for (const label of SPECIAL_LABELS) {
    const prefix = label.toLowerCase() + ":";
    if (text.toLowerCase().startsWith(prefix)) {
      return { label, body: text.slice(prefix.length).trim() };
    }
  }
  return { label: null, body: text };
}

// ---------- helpers ----------
const $ = (sel) => document.querySelector(sel);
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "style") node.style.cssText = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const child of children) {
    if (child == null) continue;
    node.append(child instanceof Node ? child : document.createTextNode(child));
  }
  return node;
}
function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// ---------- navigation ----------
function go(screen) {
  document.querySelectorAll(".screen").forEach((s) => (s.hidden = s.id !== screen));
  window.scrollTo(0, 0);
  if (screen === "game") renderGame();
  if (screen === "positions") renderFilters();
  if (screen === "manage") renderManage();
}
document.querySelectorAll("[data-go]").forEach((b) =>
  b.addEventListener("click", () => go(b.dataset.go))
);

// ============================================================
//  CARD GAME
// ============================================================
let session = load(KEY_SESSION, null);
if (!session || !Array.isArray(session.used)) session = { used: [], level: 1, current: null };

function remainingFor(level, cards) {
  const used = new Set(session.used);
  return cards.filter((c) => c.level === level && !used.has(c.id));
}

function renderGame() {
  const cards = allCards();
  const picker = $("#levelPicker");
  picker.innerHTML = "";
  for (const lv of [1, 2, 3, 4]) {
    const left = remainingFor(lv, cards).length;
    const btn = el("button", {
      class: "level" + (session.level === lv ? " active" : "") + (left === 0 ? " done" : ""),
      style: "--lc:" + LEVELS[lv].color,
      onclick: () => { session.level = lv; save(KEY_SESSION, session); renderGame(); }
    },
      el("span", { class: "lv-name" }, LEVELS[lv].name),
      el("span", { class: "lv-left" }, left === 0 ? "done" : left + " left")
    );
    picker.append(btn);
  }
  let tag = picker.nextElementSibling;
  if (!tag || !tag.classList.contains("level-tag")) {
    tag = el("p", { class: "level-tag" });
    picker.after(tag);
  }
  tag.textContent = LEVELS[session.level].tag;

  const left = remainingFor(session.level, cards).length;
  const draw = $("#drawBtn");
  draw.disabled = left === 0;
  draw.textContent = left === 0 ? "Level finished" : "Draw a card";

  renderCurrentCard(cards);
}

function renderCurrentCard(cards) {
  const box = $("#card");
  box.innerHTML = "";
  box.style.removeProperty("--accent");
  const card = session.current && cards.find((c) => c.id === session.current);
  if (!card) {
    box.append(el("p", { class: "card-empty" }, "Pick a level and draw a card."));
    return;
  }
  const t = TYPES[card.type];
  box.style.setProperty("--accent", t.color);
  const { label, body } = card.type === "special" ? splitSpecial(card.text) : { label: null, body: card.text };
  box.append(
    el("div", { class: "card-meta" },
      el("span", { class: "badge", style: "--bc:" + t.color }, t.label),
      el("span", { class: "card-level" }, card.level + " · " + LEVELS[card.level].name)
    ),
    ...(label ? [el("p", { class: "card-sub" }, label)] : []),
    renderBody(body)
  );
}

// "If you're the woman: ... If you're the man: ..." becomes two labelled blocks.
function renderBody(text) {
  // "For her: ..." / "For him: ..." = a card for one person, whoever drew it.
  const single = text.match(/^For (her|him):\s*/i);
  if (single) {
    return el("div", { class: "card-text split" },
      el("div", { class: "split-part" },
        el("span", { class: "split-who" }, "For " + single[1].toLowerCase()),
        el("p", {}, text.slice(single[0].length))
      )
    );
  }
  const parts = text.split(/If you're the (man|woman):\s*/i);
  if (parts.length < 3) return el("p", { class: "card-text" }, text);
  const wrap = el("div", { class: "card-text split" });
  if (parts[0].trim()) wrap.append(el("p", { class: "split-intro" }, parts[0].trim()));
  for (let i = 1; i < parts.length; i += 2) {
    const who = parts[i].toLowerCase() === "woman" ? "Her" : "Him";
    const line = parts[i + 1].trim();
    wrap.append(el("div", { class: "split-part" },
      el("span", { class: "split-who" }, who),
      el("p", {}, line.charAt(0).toUpperCase() + line.slice(1))
    ));
  }
  return wrap;
}

function drawCard() {
  const cards = allCards();
  const pool = remainingFor(session.level, cards);
  if (!pool.length) return renderGame();

  // choose a type by weight among types that still have cards
  const byType = {};
  for (const c of pool) (byType[c.type] ||= []).push(c);
  const types = Object.keys(byType);
  const total = types.reduce((s, t) => s + TYPE_WEIGHTS[t], 0);
  let roll = Math.random() * total;
  let chosen = types[types.length - 1];
  for (const t of types) {
    roll -= TYPE_WEIGHTS[t];
    if (roll < 0) { chosen = t; break; }
  }
  const card = pickRandom(byType[chosen]);
  session.used.push(card.id);
  session.current = card.id;
  save(KEY_SESSION, session);
  renderGame();
}

$("#drawBtn").addEventListener("click", drawCard);
$("#newGameBtn").addEventListener("click", () => {
  if (!confirm("Start a new game? All cards will be back in the deck.")) return;
  session = { used: [], level: session.level, current: null };
  save(KEY_SESSION, session);
  renderGame();
});

// ============================================================
//  POSITION DECIDER
// ============================================================
const FILTER_LABELS = { type: "Position", location: "Location", intimacy: "Intimacy", intensity: "Intensity" };
let filters = Object.assign({ type: "Any", location: "Any", intimacy: "Any", intensity: "Any" }, load(KEY_FILTERS, {}));

function matchingPositions() {
  return POSITIONS.filter((p) =>
    Object.keys(FILTER_LABELS).every((k) => filters[k] === "Any" || (p[k] || []).includes(filters[k]))
  );
}

function renderFilters() {
  const wrap = $("#filters");
  wrap.innerHTML = "";
  for (const key of Object.keys(FILTER_LABELS)) {
    const chips = el("div", { class: "chips" });
    for (const value of ["Any", ...POSITION_FILTERS[key]]) {
      chips.append(el("button", {
        class: "chip" + (filters[key] === value ? " active" : ""),
        onclick: () => { filters[key] = value; save(KEY_FILTERS, filters); renderFilters(); }
      }, value));
    }
    wrap.append(el("div", { class: "filter-group" }, el("p", { class: "filter-label" }, FILTER_LABELS[key]), chips));
  }
  const n = matchingPositions().length;
  $("#posCount").textContent = n === 0
    ? "Nothing matches. Set a filter back to Any."
    : n + (n === 1 ? " position matches" : " positions match");
  $("#posBtn").disabled = n === 0;
}

function generatePosition() {
  const list = matchingPositions();
  if (!list.length) return;
  const p = pickRandom(list);
  const box = $("#posCard");
  box.innerHTML = "";
  box.style.setProperty("--accent", "var(--rose)");
  box.append(
    el("div", { class: "card-meta" },
      el("span", { class: "badge", style: "--bc:var(--rose)" }, p.type[0]),
      el("span", { class: "card-level" }, p.intensity.join(" / "))
    ),
    el("h3", { class: "card-title" }, p.name),
    el("p", { class: "card-tags" }, [p.location.join(", "), p.intimacy.join(", ")].join(" · ")),
    el("p", { class: "card-desc" }, p.desc)
  );
  $("#posBtn").scrollIntoView({ block: "end" });
}
$("#posBtn").addEventListener("click", generatePosition);

// ============================================================
//  MANAGE CARDS
// ============================================================
let manageLevel = 1;
let manageType = "all";
let editing = null; // card being edited, or null when adding

function renderManage() {
  const cards = allCards();
  const seg = $("#manageLevels");
  seg.innerHTML = "";
  for (const lv of [1, 2, 3, 4]) {
    const count = cards.filter((c) => c.level === lv).length;
    seg.append(el("button", {
      class: "level" + (manageLevel === lv ? " active" : ""),
      style: "--lc:" + LEVELS[lv].color,
      onclick: () => { manageLevel = lv; renderManage(); }
    }, el("span", { class: "lv-name" }, LEVELS[lv].name), el("span", { class: "lv-left" }, count + " cards")));
  }

  const types = $("#manageTypes");
  types.innerHTML = "";
  for (const [key, label] of [["all", "All"], ["answer", "Answer"], ["action", "Action"], ["special", "Special"]]) {
    const n = cards.filter((c) => c.level === manageLevel && (key === "all" || c.type === key)).length;
    types.append(el("button", {
      class: "chip" + (manageType === key ? " active" : ""),
      onclick: () => { manageType = key; renderManage(); }
    }, label + " (" + n + ")"));
  }

  const list = $("#cardList");
  list.innerHTML = "";
  const shown = cards.filter((c) => c.level === manageLevel && (manageType === "all" || c.type === manageType));
  if (!shown.length) list.append(el("li", { class: "list-empty" }, "No cards here yet."));
  for (const c of shown) {
    const t = TYPES[c.type];
    list.append(el("li", { class: "card-item" },
      el("div", { class: "row" },
        el("span", { class: "badge", style: "--bc:" + t.color }, t.label + (c.custom ? " · yours" : "")),
        el("div", { class: "actions" },
          el("button", { onclick: () => openEditor(c) }, "Edit"),
          el("button", { class: "del", onclick: () => deleteCard(c) }, "Delete")
        )
      ),
      el("p", {}, c.text)
    ));
  }
}

function openEditor(card) {
  editing = card;
  $("#editTitle").textContent = card ? "Edit card" : "New card";
  $("#editLevel").value = String(card ? card.level : manageLevel);
  $("#editType").value = card ? card.type : (manageType === "all" ? "answer" : manageType);
  $("#editText").value = card ? card.text : "";
  $("#editDialog").showModal();
}

function deleteCard(card) {
  if (!confirm("Delete this card?\n\n" + card.text)) return;
  const custom = getCustom();
  if (card.custom) custom.added = custom.added.filter((c) => c.id !== card.id);
  else custom.hidden.push(card.id);
  save(KEY_CUSTOM, custom);
  renderManage();
}

$("#addCardBtn").addEventListener("click", () => openEditor(null));
$("#editCancel").addEventListener("click", () => $("#editDialog").close());
$("#editForm").addEventListener("submit", (e) => {
  const text = $("#editText").value.trim();
  if (!text) { e.preventDefault(); return; }
  const level = Number($("#editLevel").value);
  const type = $("#editType").value;
  const custom = getCustom();

  if (editing && editing.custom) {
    const target = custom.added.find((c) => c.id === editing.id);
    if (target) Object.assign(target, { level, type, text });
  } else {
    if (editing) custom.hidden.push(editing.id); // replace a default card
    custom.added.push({ id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), level, type, text });
  }
  save(KEY_CUSTOM, custom);
  editing = null;
  renderManage();
});

$("#resetCardsBtn").addEventListener("click", () => {
  if (!confirm("Restore the default deck? All cards you added, edited or deleted on this phone will be reset.")) return;
  save(KEY_CUSTOM, { added: [], hidden: [] });
  renderManage();
});

// ---------- offline support ----------
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

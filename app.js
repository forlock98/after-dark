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
const SPECIAL_LABELS = ["Redeem later", "Keep this", "Finale", "Picture request", "Video request", "Voice note", "Punishment"];
// "Redeem later" = you owe it to your partner. "Keep this" = a coupon you keep for yourself.
// "Finale" = keep it until someone is ready to finish tonight, then do exactly what it says.
const LABEL_COLORS = { "Keep this": "var(--answer)", "Finale": "var(--rose)" };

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
let currentScreen = "home";
let invReturn = "home"; // where the inventory's Back button goes
let posReturn = "home"; // where the Position Decider's Back button goes
function go(screen) {
  if (screen === "game" && !hasPlayers()) screen = "setup";
  if (screen === "inventory" && currentScreen !== "inventory") invReturn = currentScreen;
  if (screen === "positions" && currentScreen !== "positions") posReturn = currentScreen;
  currentScreen = screen;
  document.querySelectorAll(".screen").forEach((s) => (s.hidden = s.id !== screen));
  window.scrollTo(0, 0);
  if (screen === "game") renderGame();
  if (screen === "setup") renderSetup();
  if (screen === "inventory") renderInventory();
  if (screen === "positions") renderFilters();
  if (screen === "manage") renderManage();
}
document.querySelectorAll("[data-go]").forEach((b) =>
  b.addEventListener("click", () => go(b.dataset.go))
);

// ============================================================
//  CARD GAME
// ============================================================
// session = {
//   used, level, current          the deck
//   players: { her, him }         names, asked before each new game
//   turn: "her" | "him"           who draws next
//   currentBy, currentSaved       who drew the shown card, whose inventory it went to
//   inventory: [{ id, label, text, level, kind, holder, from, redeemed }]
// }
function freshSession(level = 1) {
  return { used: [], level, current: null, players: null, turn: "her", currentBy: null, currentSaved: null, coinNote: false, inventory: [] };
}
let session = load(KEY_SESSION, null);
if (!session || !Array.isArray(session.used)) session = freshSession();
session = Object.assign(freshSession(session.level || 1), session);
if (!Array.isArray(session.inventory)) session.inventory = [];

// ---------- players & turns ----------
const PLAYERS = ["her", "him"];
const other = (g) => (g === "her" ? "him" : "her");
function hasPlayers() { return !!(session.players && session.players.her && session.players.him); }
function playerName(g) {
  return (session.players && session.players[g]) || (g === "her" ? "Her" : "Him");
}

function renderSetup() {
  $("#herName").value = "";
  $("#himName").value = "";
}
$("#setupForm").addEventListener("submit", (e) => {
  e.preventDefault();
  session.players = {
    her: $("#herName").value.trim() || "Her",
    him: $("#himName").value.trim() || "Him"
  };
  session.turn = Math.random() < 0.5 ? "her" : "him"; // coin flip
  session.coinNote = true;
  save(KEY_SESSION, session);
  go("game");
});

function renderPlayers() {
  const strip = $("#playerStrip");
  strip.innerHTML = "";
  // highlight whose turn it is right now: the one who drew the card on screen,
  // or, before the first draw, the one who starts
  const now = session.current && session.currentBy ? session.currentBy : session.turn;
  for (const g of PLAYERS) {
    const open = session.inventory.filter((i) => i.holder === g && !i.redeemed).length;
    strip.append(el("button", {
      class: "player" + (now === g ? " next" : ""),
      onclick: () => { invTab = g; go("inventory"); }
    },
      el("span", { class: "p-main" },
        el("span", { class: "p-name" }, playerName(g)),
        el("span", { class: "p-sub" }, open ? open + " in inventory" : "Inventory empty")
      ),
      now === g ? el("span", { class: "p-next" }, "Your turn") : null
    ));
  }
}

// ---------- inventory ----------
// Which special cards are saved, and how:
//   owed   = the person the card is for owes it; their partner holds it and claims it
//   kept   = the person the card is for keeps it to play later
//   finale = the person the card is for keeps it until they finish tonight
const INVENTORY_KINDS = {
  "Redeem later": "owed", "Picture request": "owed", "Video request": "owed", "Voice note": "owed",
  "Keep this": "kept", "Finale": "finale"
};
function addToInventory(card, by) {
  if (card.type !== "special") return null;
  const { label, body } = splitSpecial(card.text);
  const kind = INVENTORY_KINDS[label];
  if (!kind) return null;
  const forOne = body.match(/^For (her|him):/i);
  const doer = forOne ? forOne[1].toLowerCase() : by;
  const twoSided = /If you're the (woman|man):/i.test(body);
  // two-sided "owed" cards: each of you owes the other, so both of you hold one
  const holders = kind === "owed" ? (twoSided && !forOne ? ["her", "him"] : [other(doer)]) : [doer];
  const added = [];
  for (const holder of holders) {
    const item = {
      id: "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      label, text: body, level: card.level, kind, holder,
      from: kind === "owed" ? other(holder) : null,
      redeemed: false
    };
    session.inventory.push(item);
    added.push({ label, kind, holder, from: item.from });
  }
  return added;
}

// Plain words for who does what with a saved card.
const SENT_LABELS = ["Picture request", "Video request", "Voice note"];
function whoLine(it, forHolder) {
  const holder = forHolder ? "you" : playerName(it.holder);
  if (it.kind === "owed") {
    return SENT_LABELS.includes(it.label)
      ? playerName(it.from) + " sends this to " + holder
      : playerName(it.from) + " owes this to " + holder;
  }
  if (it.kind === "kept") return forHolder ? "Yours to play whenever you want" : playerName(it.holder) + " keeps this to play later";
  return forHolder ? "Your Finale for tonight" : playerName(it.holder) + "'s Finale for tonight";
}

let invTab = "her";
function renderInventory() {
  const tabs = $("#invTabs");
  const list = $("#invList");
  tabs.innerHTML = "";
  list.innerHTML = "";
  if (!hasPlayers()) {
    list.append(el("li", { class: "list-empty" }, "Start a card game and enter your names first. Coupons, Finales and requests land here as you draw them."));
    return;
  }
  for (const g of PLAYERS) {
    const open = session.inventory.filter((i) => i.holder === g && !i.redeemed).length;
    tabs.append(el("button", {
      class: "chip" + (invTab === g ? " active" : ""),
      onclick: () => { invTab = g; renderInventory(); }
    }, playerName(g) + " (" + open + ")"));
  }
  const mine = session.inventory.filter((i) => i.holder === invTab);
  const items = [...mine.filter((i) => !i.redeemed).reverse(), ...mine.filter((i) => i.redeemed)];
  if (!items.length) {
    list.append(el("li", { class: "list-empty" }, playerName(invTab) + "'s inventory is empty. Coupons, Finales and requests land here when they're drawn."));
  }
  for (const it of items) {
    const who = whoLine(it, true);
    list.append(el("li", { class: "card-item inv-item" + (it.redeemed ? " redeemed" : "") },
      el("div", { class: "row" },
        el("span", { class: "badge", style: "--bc:" + (LABEL_COLORS[it.label] || "var(--special)") }, it.label),
        el("button", { class: "inv-toggle", onclick: () => toggleRedeemed(it.id) }, it.redeemed ? "Undo" : "Mark redeemed")
      ),
      el("p", { class: "inv-who" }, (it.redeemed ? "Redeemed · " : "") + who + " · " + LEVELS[it.level].name),
      el("div", { class: "inv-body" }, renderBody(it.text))
    ));
  }
}
function toggleRedeemed(id) {
  const it = session.inventory.find((i) => i.id === id);
  if (!it) return;
  it.redeemed = !it.redeemed;
  save(KEY_SESSION, session);
  renderInventory();
}
$("#invBack").addEventListener("click", () => go(invReturn === "inventory" ? "home" : invReturn));
$("#posBack").addEventListener("click", () => {
  // a roulette card only borrowed the filters: put back the ones you saved
  if (rouletteActive) { filters = savedFilters(); rouletteActive = false; }
  go(posReturn === "positions" ? "home" : posReturn);
});

function remainingFor(level, cards) {
  const used = new Set(session.used);
  return cards.filter((c) => c.level === level && !used.has(c.id));
}

function renderGame() {
  const cards = allCards();
  const picker = $("#levelPicker");
  picker.innerHTML = "";
  const firstDraw = !session.current && session.used.length === 0;
  if (firstDraw && remainingFor(1, cards).length) session.level = 1;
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
    // a finished level can't be picked again until New game,
    // and every game opens with a Simple card
    btn.disabled = left === 0 || (firstDraw && lv !== 1);
    picker.append(btn);
  }
  let tag = picker.nextElementSibling;
  if (!tag || !tag.classList.contains("level-tag")) {
    tag = el("p", { class: "level-tag" });
    picker.after(tag);
  }
  tag.textContent = LEVELS[session.level].tag;

  renderPlayers();

  const left = remainingFor(session.level, cards).length;
  const draw = $("#drawBtn");
  draw.disabled = left === 0;
  draw.textContent = left === 0 ? "Level finished" : "Draw for " + playerName(session.turn);

  renderCurrentCard(cards);
}

function renderCurrentCard(cards) {
  const box = $("#card");
  box.innerHTML = "";
  box.style.removeProperty("--accent");
  const card = session.current && cards.find((c) => c.id === session.current);
  if (!card) {
    box.append(el("p", { class: "card-empty" }, session.coinNote
      ? "The coin says " + playerName(session.turn) + " goes first. The first card is always Simple."
      : session.used.length === 0 ? "The first card is always Simple. Draw to start."
      : "Pick a level and draw a card."));
    return;
  }
  const t = TYPES[card.type];
  box.style.setProperty("--accent", t.color);
  const { label, body } = card.type === "special" ? splitSpecial(card.text) : { label: null, body: card.text };
  const saved = Array.isArray(session.currentSaved) ? session.currentSaved : [];
  box.append(
    el("div", { class: "card-meta" },
      el("span", { class: "badge", style: "--bc:" + t.color }, t.label),
      el("span", { class: "card-level" },
        (session.currentBy ? playerName(session.currentBy) + "'s card · " : card.level + " · ") + LEVELS[card.level].name)
    ),
    ...(label ? [el("p", { class: "card-sub", style: LABEL_COLORS[label] ? "color:" + LABEL_COLORS[label] : "" }, label)] : []),
    renderBody(body),
    ...(/Position Decider/.test(card.text) ? [el("button", { class: "roulette-btn", onclick: () => openRoulette(card.text) }, "Open Position Decider")] : []),
    ...saved.map((it) => typeof it === "string"
      ? el("p", { class: "card-saved" }, "Saved to " + playerName(it) + "'s inventory")
      : el("p", { class: "card-saved" }, whoLine(it, false) + " · saved in " + playerName(it.holder) + "'s inventory"))
  );
}

// "[Label] text [Label] text ..." becomes a list of labelled steps.
const STEP_RE = /\[([^\]]+)\]\s*/;
function renderSteps(text) {
  const parts = text.split(/\[([^\]]+)\]\s*/);
  const wrap = el("div", { class: "steps" });
  if (parts[0].trim()) wrap.append(el("p", { class: "split-intro" }, parts[0].trim()));
  for (let i = 1; i < parts.length; i += 2) {
    wrap.append(el("div", { class: "step" },
      el("span", { class: "split-who" }, parts[i].trim()),
      el("p", {}, (parts[i + 1] || "").trim())
    ));
  }
  return wrap;
}

// "If you're the woman: ... If you're the man: ..." becomes two labelled blocks.
function renderBody(text) {
  // "For her: ..." / "For him: ..." = a card for one person, whoever drew it.
  const single = text.match(/^For (her|him):\s*/i);
  if (single) {
    const rest = text.slice(single[0].length);
    const forWho = "For " + playerName(single[1].toLowerCase());
    if (STEP_RE.test(rest)) {
      return el("div", { class: "card-text split has-steps" },
        el("span", { class: "split-who for-who" }, forWho),
        renderSteps(rest)
      );
    }
    return el("div", { class: "card-text split" },
      el("div", { class: "split-part" },
        el("span", { class: "split-who" }, forWho),
        el("p", {}, rest)
      )
    );
  }
  if (STEP_RE.test(text)) return el("div", { class: "card-text split has-steps" }, renderSteps(text));
  const parts = text.split(/If you're the (man|woman):\s*/i);
  if (parts.length < 3) return el("p", { class: "card-text" }, text);
  const wrap = el("div", { class: "card-text split" });
  if (parts[0].trim()) wrap.append(el("p", { class: "split-intro" }, parts[0].trim()));
  for (let i = 1; i < parts.length; i += 2) {
    const who = playerName(parts[i].toLowerCase() === "woman" ? "her" : "him");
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
  if (session.used.length === 0 && remainingFor(1, cards).length) session.level = 1;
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
  const by = session.turn;
  session.used.push(card.id);
  session.current = card.id;
  session.currentBy = by;
  session.currentSaved = addToInventory(card, by);
  session.turn = other(by);
  session.coinNote = false;
  save(KEY_SESSION, session);
  renderGame();
}

$("#drawBtn").addEventListener("click", drawCard);
$("#newGameBtn").addEventListener("click", () => {
  if (!confirm("Start a new game? Names, both inventories and the deck will all be reset.")) return;
  session = freshSession(1);
  save(KEY_SESSION, session);
  go("setup");
});

// ============================================================
//  POSITION DECIDER
// ============================================================
const FILTER_LABELS = { type: "Position", location: "Location", intimacy: "Intimacy", intensity: "Intensity", lead: "Who leads" };
function savedFilters() {
  const f = Object.assign({ type: "Any", location: "Any", intimacy: "Any", intensity: "Any", lead: "Any" }, load(KEY_FILTERS, {}));
  for (const k of Object.keys(FILTER_LABELS)) if (f[k] !== "Any" && !POSITION_FILTERS[k].includes(f[k])) f[k] = "Any";
  return f;
}
let filters = savedFilters();
let rouletteActive = false;

// Position roulette card: "[Filter] Kinky" sets that one filter (the rest Any),
// without touching the filters you saved, then rolls a position.
function openRoulette(text) {
  const m = text.match(/\[Filter\]\s*([^\[]+)/);
  // older cards just name a filter in the sentence, e.g. "Generate an Athletic position"
  const value = m ? m[1].trim().replace(/\.$/, "")
    : Object.values(POSITION_FILTERS).flat().find((v) => text.includes(v)) || null;
  filters = { type: "Any", location: "Any", intimacy: "Any", intensity: "Any", lead: "Any" };
  for (const k of Object.keys(FILTER_LABELS)) if (value && POSITION_FILTERS[k].includes(value)) filters[k] = value;
  rouletteActive = true;
  go("positions");
  generatePosition();
}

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
        onclick: () => { filters[key] = value; rouletteActive = false; save(KEY_FILTERS, filters); renderFilters(); }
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
    el("p", { class: "card-tags" }, [p.location.join(", "), p.intimacy.join(", "), p.lead.join(", ")].join(" · ")),
    el("p", { class: "card-desc" }, p.desc),
    ...(p.tip ? [el("p", { class: "pos-extra" }, el("span", { class: "split-who" }, "Tip"), p.tip)] : []),
    ...(p.spice ? [el("p", { class: "pos-extra" }, el("span", { class: "split-who" }, "Spice it up"), p.spice)] : [])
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

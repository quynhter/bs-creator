// main.js — сборка приложения bs-creator.

import {
  createDefaultDoc,
  setProp,
  setEdgeMeta,
  insertOnEdge as insertOnEdgeModel,
  removeNode as removeNodeModel,
  moveNode as moveNodeModel,
  duplicateNode as duplicateNodeModel,
  insertInBranch as insertInBranchModel,
  uid,
  deserialize,
} from "./model.js";
import { layout } from "./layout.js";
import { renderScene } from "./render.js";
import { createInteractions } from "./interactions.js";
import { showNodeProps, showEdgeProps, showAddMenu, showBranchAddMenu, showTemplatesList, hidePanel } from "./panels.js";
import { setupIO } from "./io.js";
import { TEMPLATES } from "./templates.js";
import { initI18n, applyStatic, getLocale, setLocale, t } from "./i18n.js";

const svg = document.getElementById("canvas");
initI18n();
applyStatic(document);
const CACHE_KEY = "bs-creator:session:v1";
const CACHE_TTL = 30 * 24 * 60 * 60 * 1000;

function readSessionCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (!cached.document || !cached.expiresAt || Date.now() >= cached.expiresAt) {
      localStorage.removeItem(CACHE_KEY);
      return null;
    }
    return deserialize(JSON.stringify(cached.document));
  } catch {
    try { localStorage.removeItem(CACHE_KEY); } catch { /* local storage unavailable */ }
    return null;
  }
}

const cachedDoc = readSessionCache();
const restoredFromCache = Boolean(cachedDoc);

let doc = cachedDoc || createDefaultDoc();
let selection = null; // {kind:"node"|"edge"|"add", id?}
let currentLayout = null;
let inter = null;
const undoHistory = [];
const redoHistory = [];
const HISTORY_LIMIT = 100;
let lastCheckpointKey = null;
let lastCheckpointAt = 0;
const undoButton = document.getElementById("btnUndo");
const redoButton = document.getElementById("btnRedo");

function updateHistoryButtons() {
  undoButton.disabled = undoHistory.length === 0;
  redoButton.disabled = redoHistory.length === 0;
}

function persistDoc() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ document: doc, expiresAt: Date.now() + CACHE_TTL }));
  } catch { /* storage unavailable or full */ }
}

function checkpoint(coalesceKey = null) {
  const now = Date.now();
  if (coalesceKey && coalesceKey === lastCheckpointKey && now - lastCheckpointAt < 1000) {
    lastCheckpointAt = now;
    return;
  }
  undoHistory.push(JSON.stringify(doc));
  if (undoHistory.length > HISTORY_LIMIT) undoHistory.shift();
  redoHistory.length = 0;
  lastCheckpointKey = coalesceKey;
  lastCheckpointAt = now;
  updateHistoryButtons();
}

function restoreSnapshot(snapshot) {
  doc = JSON.parse(snapshot);
  lastCheckpointKey = null;
  lastCheckpointAt = 0;
  titleInput.value = doc.title;
  persistDoc();
  selection = null;
  hidePanel();
  renderNow();
  updateHistoryButtons();
}

function undo() {
  if (!undoHistory.length) return;
  redoHistory.push(JSON.stringify(doc));
  if (redoHistory.length > HISTORY_LIMIT) redoHistory.shift();
  restoreSnapshot(undoHistory.pop());
}

function redo() {
  if (!redoHistory.length) return;
  undoHistory.push(JSON.stringify(doc));
  if (undoHistory.length > HISTORY_LIMIT) undoHistory.shift();
  restoreSnapshot(redoHistory.pop());
}

function ensureLayout() {
  if (!currentLayout) currentLayout = layout(doc);
  return currentLayout;
}

function getState() {
  return { doc, layout: ensureLayout(), selection };
}

function renderNow(drag = null) {
  currentLayout = layout(doc);
  renderScene(svg, { doc, layout: currentLayout, selection, drag });
  if (inter) inter.applyView();
}

const actions = {
  render: (drag) => renderNow(drag),
  openNode(id) {
    selection = { kind: "node", id };
    showNodeProps(id, actions, getState);
  },
  openEdge(id) {
    selection = { kind: "edge", id };
    showEdgeProps(id, actions, getState);
  },
  openAdd(from, to) {
    selection = { kind: "add", from, to };
    showAddMenu(from, to, actions);
  },
  openBranchAdd(parallelId, branchIndex, position = null) {
    selection = { kind: "add", parallelId, branchIndex, position };
    showBranchAddMenu(parallelId, branchIndex, actions, position);
  },
  closePanel() {
    selection = null;
    hidePanel();
  },
  updateProp(id, patch) {
    checkpoint(`node:${id}:${Object.keys(patch).sort().join(",")}`);
    setProp(doc, id, patch);
    persistDoc();
  },
  updateResponsible(id, patch) {
    checkpoint(`responsible:${id}:${Object.keys(patch).sort().join(",")}`);
    const item = doc.responsibles.find((r) => r.id === id);
    if (!item) return;
    Object.assign(item, patch);
    persistDoc();
    renderNow();
  },
  chooseResponsibleKind(nodeId, kind) {
    checkpoint(`node:${nodeId}:responsible`);
    const node = doc.nodes[nodeId];
    if (!node) return;
    if (kind === "none") {
      setProp(doc, nodeId, { responsibleKind: "none", responsible: null });
    } else {
      const current = doc.responsibles.find((entry) => entry.id === node.responsible && entry.kind === kind);
      const item = current || doc.responsibles.find((entry) => entry.kind === kind);
      setProp(doc, nodeId, { responsibleKind: kind, responsible: item?.id || null });
    }
    persistDoc();
    renderNow();
  },
  setResponsibleNames(kind, values) {
    checkpoint(`responsible-list:${kind}`);
    const previous = doc.responsibles.filter((entry) => entry.kind === kind);
    const names = values.map((value) => String(value).trim()).filter(Boolean);
    const nextOfKind = names.map((name, index) => ({
      id: previous[index]?.id || uid("r"),
      kind,
      name,
    }));
    const retainedIds = new Set(nextOfKind.map((entry) => entry.id));
    for (const node of Object.values(doc.nodes)) {
      if (node.responsibleKind === kind && node.responsible && previous.some((entry) => entry.id === node.responsible) && !retainedIds.has(node.responsible)) {
        node.responsible = nextOfKind[0]?.id || null;
      }
      if (node.responsibleKind === kind && !node.responsible && nextOfKind.length) node.responsible = nextOfKind[0].id;
    }
    const otherKind = doc.responsibles.filter((entry) => entry.kind !== kind);
    doc.responsibles = kind === "human" ? [...nextOfKind, ...otherKind] : [...otherKind, ...nextOfKind];
    persistDoc();
    renderNow();
  },
  addResponsible(kind) {
    checkpoint();
    const item = { id: uid("r"), kind, name: kind === "human" ? t("responsible.newHuman") : t("responsible.newRobot") };
    doc.responsibles.push(item);
    persistDoc();
    renderNow();
    if (selection?.kind === "node") showNodeProps(selection.id, actions, getState);
  },
  removeResponsible(id) {
    checkpoint();
    doc.responsibles = doc.responsibles.filter((r) => r.id !== id);
    for (const node of Object.values(doc.nodes)) if (node.responsible === id) node.responsible = null;
    persistDoc();
    renderNow();
    if (selection?.kind === "node") showNodeProps(selection.id, actions, getState);
  },
  moveResponsible(id, delta) {
    const from = doc.responsibles.findIndex((r) => r.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= doc.responsibles.length) return;
    checkpoint();
    const [item] = doc.responsibles.splice(from, 1);
    doc.responsibles.splice(to, 0, item);
    persistDoc();
    renderNow();
    if (selection?.kind === "node") showNodeProps(selection.id, actions, getState);
  },
  setEdgeMeta(from, to, patch) {
    checkpoint(`edge:${from}:${to}:${Object.keys(patch).sort().join(",")}`);
    setEdgeMeta(doc, from, to, patch);
    persistDoc();
  },
  moveNode(id, container, index) {
    checkpoint();
    moveNodeModel(doc, id, container, index);
    persistDoc();
  },
  duplicateNode(id, container, index) {
    checkpoint();
    const newId = duplicateNodeModel(doc, id, container, index);
    persistDoc();
    selection = { kind: "node", id: newId };
    showNodeProps(newId, actions, getState);
    renderNow();
  },
  insertOnEdge(from, to, type) {
    checkpoint();
    const id = insertOnEdgeModel(doc, from, to, type);
    persistDoc();
    actions.closePanel();
    actions.openNode(id);
    renderNow();
  },
  insertBranchNode(parallelId, branchIndex, type, position = null) {
    checkpoint();
    const id = insertInBranchModel(doc, parallelId, branchIndex, type, position);
    persistDoc();
    actions.closePanel();
    actions.openNode(id);
    renderNow();
  },
  toggleBranchEnd(parentId, branchIndex) {
    checkpoint();
    const parent = doc.nodes[parentId];
    const items = parent?.branchItems?.[branchIndex];
    if (!items) return;
    const terminalId = items.find((id) => doc.nodes[id]?.branchTerminal);
    if (terminalId) removeNodeModel(doc, terminalId);
    else insertInBranchModel(doc, parentId, branchIndex, "end");
    persistDoc();
    renderNow();
  },
  removeNode(id) {
    try {
      checkpoint();
      removeNodeModel(doc, id);
      persistDoc();
    } catch {
      /* элемент уже удалён */
    }
    actions.closePanel();
    renderNow();
  },
  loadTemplate(templateId) {
    const template = TEMPLATES.find((entry) => entry.id === templateId);
    if (!template) return;
    const next = deserialize(JSON.stringify(template.build()));
    next.title = t(template.nameKey);
    actions.replaceDoc(next);
    toast(t("toast.templateLoaded", { title: next.title }));
  },
  replaceDoc(next) {
    checkpoint();
    doc = next;
    persistDoc();
    titleInput.value = doc.title;
    actions.closePanel();
    renderNow();
    inter.fit();
  },
  syncZoom(s) {
    syncZoomSelect(s);
  },
  undo,
  redo,
};

/* ---------- масштаб: выпадающий список ---------- */

const zoomSelect = document.getElementById("zoomSelect");
const ZOOM_PRESETS = [25, 50, 75, 100, 125, 150, 200, 300, 400];

function syncZoomSelect(s) {
  const pct = Math.round(s * 100);
  let presets = ZOOM_PRESETS;
  if (!presets.includes(pct)) presets = [...ZOOM_PRESETS, pct].sort((a, b) => a - b);
  zoomSelect.textContent = "";
  for (const p of presets) {
    const opt = document.createElement("option");
    opt.value = String(p);
    opt.textContent = `${p} %`;
    if (p === pct) opt.selected = true;
    zoomSelect.append(opt);
  }
}

zoomSelect.addEventListener("change", () => inter.setZoom(Number(zoomSelect.value) / 100));

/* ---------- название ---------- */

const titleInput = document.getElementById("docTitle");
let titleOnFocus = doc.title;
titleInput.addEventListener("focus", () => { titleOnFocus = doc.title; });
titleInput.addEventListener("input", () => {
  checkpoint("document-title");
  doc.title = titleInput.value;
  persistDoc();
});
titleInput.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  event.preventDefault();
  doc.title = titleOnFocus;
  titleInput.value = titleOnFocus;
  persistDoc();
  titleInput.blur();
});
titleInput.addEventListener("blur", persistDoc);
document.addEventListener("pointerdown", (event) => {
  if (document.activeElement === titleInput && !titleInput.contains(event.target)) titleInput.blur();
}, true);

/* ---------- тосты ---------- */

const toastEl = document.getElementById("toast");
let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 3000);
}

/* ---------- запуск ---------- */

document.getElementById("panelClose").addEventListener("click", () => {
  actions.closePanel();
  renderNow();
});

inter = createInteractions({ svg, getState, actions });
setupIO({ getState, actions, inter, toast });
undoButton.addEventListener("click", undo);
redoButton.addEventListener("click", redo);
document.getElementById("btnClear").addEventListener("click", () => {
  const fresh = createDefaultDoc();
  fresh.title = doc.title;
  actions.replaceDoc(fresh);
  toast(t("toast.cleared"));
});

document.getElementById("btnTemplates").addEventListener("click", () => {
  showTemplatesList(actions);
});

/* ---------- язык интерфейса ---------- */

const langSelect = document.getElementById("langSelect");
langSelect.value = getLocale();
langSelect.addEventListener("change", () => {
  setLocale(langSelect.value);
  applyStatic(document);
  renderNow();
  if (selection?.kind === "node") showNodeProps(selection.id, actions, getState);
  else if (selection?.kind === "edge") showEdgeProps(selection.id, actions, getState);
  else if (selection) actions.closePanel();
});

window.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  const editingText = e.target?.matches?.("input, textarea, [contenteditable='true']");
  if ((key === "z" || key === "y") && editingText) return;

  if (key === "z" && e.shiftKey || key === "y") {
    e.preventDefault();
    redo();
  } else if (key === "z") {
    e.preventDefault();
    undo();
  } else if (key === "s") {
    e.preventDefault();
    document.getElementById("btnExport").click();
  } else if (key === "i") {
    e.preventDefault();
    document.getElementById("btnImport").click();
  } else if (key === "p") {
    e.preventDefault();
    document.getElementById("btnPrint").click();
  } else if (key === "+" || key === "=" || e.code === "NumpadAdd") {
    e.preventDefault();
    document.getElementById("btnZoomIn").click();
  } else if (key === "-" || key === "_" || e.code === "NumpadSubtract") {
    e.preventDefault();
    document.getElementById("btnZoomOut").click();
  }
});

titleInput.value = doc.title;
updateHistoryButtons();
syncZoomSelect(1);
renderNow();
inter.fit();
if (restoredFromCache) toast(t("toast.restored"));

// PWA: service worker кэширует оболочку приложения для офлайн-режима.
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => { /* офлайн-режим недоступен */ });
}

// Dev-хук: доступ к состоянию и действиям для тестов и скриншотов.
window.bsCreator = {
  doc: () => doc,
  actions,
  model: { insertOnEdge: insertOnEdgeModel, removeNode: removeNodeModel, moveNode: moveNodeModel, duplicateNode: duplicateNodeModel, setProp, insertInBranch: insertInBranchModel },
  fit: () => inter.fit(),
};

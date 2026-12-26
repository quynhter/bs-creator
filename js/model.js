// model.js — модель данных схемы bs-creator.
// Чистый модуль: без DOM, используется и браузером, и тестами Node.

import { t } from "./i18n.js";

export const APP_ID = "bs-creator";
export const VERSION = 1;

export const NODE_TYPES = [
  "start",
  "end",
  "process",
  "universal",
  "input",
  "document",
  "storage",
  "connector",
  "offpage",
  "condition",
  "loop",
  "parallel",
  "separator",
  "group",
];

export const RESPONSIBLE_KINDS = ["none", "human", "robot"];

const NODE_ICON_KEYS = new Set(["wrench", "info", "question", "document", "database", "service", "message", "warning"]);
const RESERVED_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const STRING_FIELDS = ["title", "description", "condition", "trueLabel", "falseLabel", "loopLabel"];

let seq = 0;
export function uid(prefix = "n") {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}-${seq}-${Math.random().toString(36).slice(2, 7)}`;
}

// Значения по умолчанию для полей узла в зависимости от типа.
function typeDefaults(type) {
  const base = {
    id: "",
    type,
    title: "",
    description: "",
    icon: null, // universal: ключ значка из ICONS или null
    condition: "", // condition
    trueLabel: t("defaults.trueLabel"),
    falseLabel: t("defaults.falseLabel"),
    falseTarget: null, // condition: id элемента, куда ведёт «Ложь»
    branches: 2, // parallel
    branchItems: [[], []], // parallel: отдельная последовательность элементов каждой ветки
    loopTarget: null, // loop: id элемента возврата (null — возврат в себя)
    loopLabel: "",
    responsible: null, // id записи из doc.responsibles
    responsibleKind: "none",
    branchTerminal: false,
    children: [], // group
  };
  return base;
}

export function createNode(type, extra = {}) {
  if (!NODE_TYPES.includes(type)) throw new Error(t("model.unknownType", { type }));
  const node = { ...typeDefaults(type), ...extra };
  node.id = extra.id || uid(type === "group" ? "g" : "n");
  node.type = type;
  if (type !== "parallel" && type !== "condition") node.branchItems = [];
  if (type !== "group") node.children = [];
  return node;
}

export function createDefaultDoc() {
  const start = createNode("start");
  const end = createNode("end");
  return {
    app: APP_ID,
    version: VERSION,
    title: "",
    // Пока схема не изменена — кнопка «+» между кружками видна всегда.
    pristine: true,
    chain: [start.id, end.id],
    nodes: { [start.id]: start, [end.id]: end },
    responsibles: [],
    // Метаданные главных стрелок (подпись, Needed-стрелки), ключ "from→to".
    edgeProps: {},
  };
}

/* ---------- вспомогательные ---------- */

export function getNode(doc, id) {
  const n = doc.nodes[id];
  if (!n) throw new Error(t("model.notFound", { id }));
  return n;
}

// Контейнер списка: "top" — верхний уровень, иначе id подложки.
export function containerOf(doc, id) {
  if (doc.chain.includes(id)) return "top";
  for (const n of Object.values(doc.nodes)) {
    if (n.type === "group" && n.children.includes(id)) return n.id;
    if (n.type === "parallel" || n.type === "condition") {
      const branch = (n.branchItems || []).findIndex((items) => items.includes(id));
      if (branch >= 0) return `branch|${n.id}|${branch}`;
    }
  }
  return null;
}

export function listItems(doc, container) {
  if (container === "top") return doc.chain;
  if (container.startsWith("branch|")) {
    const [, parallelId, index] = container.split("|");
    return getNode(doc, parallelId).branchItems[Number(index)];
  }
  return getNode(doc, container).children;
}

function containsFlowEnd(doc, id) {
  const node = doc.nodes[id];
  if (!node) return false;
  if (node.type === "end") return !node.branchTerminal;
  return node.type === "group" && (node.children || []).some((childId) => containsFlowEnd(doc, childId));
}

function terminalUnitIndex(doc, items) {
  return items.findIndex((id) => containsFlowEnd(doc, id));
}

export function branchContainer(parallelId, index) {
  return `branch|${parallelId}|${index}`;
}

export function insertInBranch(doc, parallelId, index, type, position = null) {
  const parallel = getNode(doc, parallelId);
  if (parallel.type !== "parallel" && parallel.type !== "condition") throw new Error(t("model.noBranches"));
  if (type === "group") throw new Error(t("model.groupInBranch"));
  if (!parallel.branchItems[index]) throw new Error(t("model.branchNotFound"));
  if (type === "end" && parallel.branchItems[index].some((id) => doc.nodes[id]?.branchTerminal)) {
    throw new Error(t("model.branchHasEnd"));
  }
  touch(doc);
  const node = createNode(type, type === "end" ? { branchTerminal: true } : {});
  doc.nodes[node.id] = node;
  const items = parallel.branchItems[index];
  const terminalIndex = items.findIndex((itemId) => doc.nodes[itemId]?.branchTerminal);
  let at;
  if (type === "end") at = terminalIndex < 0 ? items.length : terminalIndex;
  else if (position == null) at = terminalIndex < 0 ? items.length : terminalIndex;
  else {
    at = Math.max(0, Math.min(Math.trunc(Number(position)) || 0, items.length));
    if (terminalIndex >= 0) at = Math.min(at, terminalIndex);
  }
  items.splice(at, 0, node.id);
  return node.id;
}

// Все пары главных (последовательных) стрелок: [{container, from, to}]
export function mainEdges(doc) {
  const out = [];
  const walk = (container, ids) => {
    for (let i = 0; i + 1 < ids.length; i += 1) {
      out.push({ container, from: ids[i], to: ids[i + 1] });
    }
  };
  walk("top", doc.chain);
  for (const n of Object.values(doc.nodes)) {
    if (n.type === "group") walk(n.id, n.children);
    if (n.type === "parallel" || n.type === "condition") (n.branchItems || []).slice(0, n.type === "condition" ? 2 : n.branches).forEach((items, i) => walk(branchContainer(n.id, i), items));
  }
  return out;
}

// Все «переходные» стрелки, производные от свойств элементов.
export function jumpEdges(doc) {
  const out = [];
  for (const n of Object.values(doc.nodes)) {
    if (n.type === "condition" && n.falseTarget) {
      out.push({ from: n.id, to: n.falseTarget, label: n.falseLabel, kind: "false" });
    }
    if (n.type === "loop") {
      out.push({ from: n.id, to: n.loopTarget || n.id, label: n.loopLabel, kind: "loop" });
    }
  }
  return out;
}

export function edgeMeta(doc, from, to) {
  // По умолчанию стрелка только в конце (как в классических блок-схемах).
  return doc.edgeProps[`${from}→${to}`] || { label: "", startHead: false, endHead: true };
}

export function setEdgeMeta(doc, from, to, patch) {
  const key = `${from}→${to}`;
  doc.edgeProps[key] = { ...edgeMeta(doc, from, to), ...patch };
}

/* ---------- изменения схемы ---------- */

function touch(doc) {
  doc.pristine = false;
}

// Удалить id из списка-контейнера.
function detach(doc, container, id) {
  const list = listItems(doc, container);
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
  return i;
}

// Верхнеуровневый элемент, которому принадлежит id (сам id, если он на top).
function topLevelAncestor(doc, id) {
  let cur = id;
  const seen = new Set();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const container = containerOf(doc, cur);
    if (!container) return null;
    if (container === "top") return cur;
    if (container.startsWith("branch|")) cur = container.split("|")[1];
    else cur = container;
  }
  return null;
}

// Является ли nodeId потомком ancestorId по вложенности веток/подложек.
function isDescendantNode(doc, ancestorId, nodeId) {
  let cur = nodeId;
  const seen = new Set();
  while (cur && !seen.has(cur)) {
    if (cur === ancestorId) return true;
    seen.add(cur);
    const container = containerOf(doc, cur);
    if (!container || container === "top") return false;
    if (container.startsWith("branch|")) cur = container.split("|")[1];
    else cur = container;
  }
  return false;
}

// Вставить элемент между from и to (главная стрелка from→to).
// Тип "group" — создаёт подложку, оборачивающую элемент `to`.
export function insertOnEdge(doc, from, to, type) {
  const container = containerOf(doc, from);
  if (!container) throw new Error(t("model.noInsertPlace"));
  const list = listItems(doc, container);
  const idx = list.indexOf(from);
  if (idx < 0) throw new Error(t("model.sourceNotFound"));

  if (type === "group") {
    // Подложки живут только на верхнем уровне. Если стрелка выходит из
    // элемента внутри подложки/ветки, новую подложку ставим после
    // верхнеуровневого предка и по возможности оборачиваем следующий top-элемент.
    const anchor = topLevelAncestor(doc, from);
    const topList = doc.chain;
    const anchorIdx = anchor ? topList.indexOf(anchor) : -1;
    if (anchorIdx < 0) throw new Error(t("model.noInsertPlace"));
    touch(doc);
    const group = createNode("group", { title: t("render.groupDefault") });
    doc.nodes[group.id] = group;
    topList.splice(anchorIdx + 1, 0, group.id);
    // Оборачиваем to только если он реально следующий top-элемент после from
    // (а не лежит внутри существующей подложки/ветки).
    const toContainer = containerOf(doc, to);
    const toInTop = toContainer === "top" && topList.indexOf(to) === topList.indexOf(group.id) + 1;
    if (toInTop && to !== from) {
      group.children = [to];
      detach(doc, "top", to);
    }
    return group.id;
  }

  touch(doc);
  const node = createNode(type);
  doc.nodes[node.id] = node;
  list.splice(idx + 1, 0, node.id);
  return node.id;
}

// Собрать все элементы внутри веток удаляемого блока (рекурсивно).
function collectBranchDescendants(doc, id, out) {
  const n = doc.nodes[id];
  if (!n || (n.type !== "parallel" && n.type !== "condition")) return;
  for (const items of n.branchItems || []) {
    for (const childId of items) {
      if (childId === id || out.has(childId) || !doc.nodes[childId]) continue;
      out.add(childId);
      collectBranchDescendants(doc, childId, out);
    }
  }
}

export function removeNode(doc, id) {
  touch(doc);
  const n = getNode(doc, id);
  const container = containerOf(doc, id);
  if (!container) throw new Error(t("model.notInStructure"));

  const removed = new Set([id]);
  collectBranchDescendants(doc, id, removed);

  if (n.type === "group") {
    // Дети подложки возвращаются на верхний уровень на её место.
    const idx = detach(doc, "top", id);
    const children = (n.children || []).filter((childId) => doc.nodes[childId] && !removed.has(childId));
    doc.chain.splice(idx < 0 ? doc.chain.length : idx, 0, ...children);
    // На случай, если подложка была не на top (повреждённый документ).
    if (container !== "top") detach(doc, container, id);
  } else {
    detach(doc, container, id);
  }
  for (const rid of removed) delete doc.nodes[rid];

  // Чистим ссылки на удалённые элементы (включая элементы удалённых веток).
  for (const other of Object.values(doc.nodes)) {
    if (removed.has(other.falseTarget)) other.falseTarget = null;
    if (removed.has(other.loopTarget)) other.loopTarget = null;
    if (other.type === "parallel" || other.type === "condition") {
      other.branchItems = (other.branchItems || []).map((items) => items.filter((itemId) => !removed.has(itemId)));
    }
    if (other.type === "group") {
      other.children = (other.children || []).filter((childId) => !removed.has(childId));
    }
  }
  for (const key of Object.keys(doc.edgeProps)) {
    if (key.split("→").some((part) => removed.has(part))) delete doc.edgeProps[key];
  }
}

// Переместить элемент в контейнер `container` на позицию `index`.
export function moveNode(doc, id, container, index) {
  const moving = getNode(doc, id);
  const isBranchTerminal = moving.type === "end" && moving.branchTerminal;
  const sourceContainer = containerOf(doc, id);
  const canExtractEnd = moving.type === "end" && !isBranchTerminal && sourceContainer !== "top" && !sourceContainer?.startsWith("branch|") && container === "top";
  if (moving.type === "start" || (moving.type === "end" && !isBranchTerminal && !canExtractEnd)) {
    throw new Error(t("model.cannotMoveStartEnd"));
  }
  const isBranch = container.startsWith("branch|");
  if (isBranchTerminal && !isBranch) throw new Error(t("model.branchEndOnlyBranch"));
  if (isBranch) {
    const [, parentId, branchIndex] = container.split("|");
    const parent = doc.nodes[parentId];
    if (!parent || !["parallel", "condition"].includes(parent.type) || !parent.branchItems[Number(branchIndex)] || parentId === id || isDescendantNode(doc, id, parentId)) {
      throw new Error(parent && ["parallel", "condition"].includes(parent.type) && parentId !== id && parent.branchItems[Number(branchIndex)] ? t("model.targetInsideSelf") : t("model.targetBranchNotFound"));
    }
    if (isBranchTerminal && parent.branchItems[Number(branchIndex)].some((itemId) => itemId !== id && doc.nodes[itemId]?.branchTerminal)) {
      throw new Error(t("model.targetBranchHasEnd"));
    }
  } else if (container !== "top" && (!doc.nodes[container] || doc.nodes[container].type !== "group")) {
    throw new Error(t("model.targetNotFound"));
  }
  if (moving.type === "group" && container !== "top") {
    throw new Error(t("model.groupTopOnly"));
  }
  if (!isBranch && container !== "top" && isDescendantNode(doc, id, container)) {
    throw new Error(t("model.targetInsideSelf"));
  }
  touch(doc);
  const from = containerOf(doc, id);
  const fromIdx = detach(doc, from, id);
  const list = listItems(doc, container);
  let at = index;
  if (from === container && fromIdx >= 0 && fromIdx < index) at = index - 1;
  if (container === "top") {
    const min = doc.nodes[list[0]]?.type === "start" ? 1 : 0;
    const endIndex = terminalUnitIndex(doc, list);
    const max = endIndex >= 0 ? endIndex : list.length;
    at = Math.max(min, Math.min(at, max));
  } else if (!isBranch) {
    const endIndex = terminalUnitIndex(doc, list);
    if (endIndex >= 0) at = Math.min(at, endIndex);
  }
  if (container === "top" && containsFlowEnd(doc, id)) at = list.length;
  if (isBranch) {
    const terminalIndex = list.findIndex((itemId) => itemId !== id && doc.nodes[itemId]?.branchTerminal);
    if (isBranchTerminal) at = terminalIndex < 0 ? list.length : terminalIndex;
    else if (terminalIndex >= 0) at = Math.min(at, terminalIndex);
  }
  at = Math.max(0, Math.min(at, list.length));
  list.splice(at, 0, id);
}

// Создать независимую копию узла вместе с содержимым подложки/веток и вставить её.
export function duplicateNode(doc, id, container, index) {
  const source = getNode(doc, id);
  if (source.type === "start" || source.type === "end") {
    throw new Error(t("model.cannotDupStartEnd"));
  }
  if (source.type === "group" && container !== "top") {
    throw new Error(t("model.groupDupTopOnly"));
  }
  const targetList = listItems(doc, container);
  const copies = new Map();
  const cloneTree = (sourceId) => {
    const original = getNode(doc, sourceId);
    const clone = { ...JSON.parse(JSON.stringify(original)), id: uid(original.type === "group" ? "g" : "n") };
    copies.set(sourceId, clone.id);
    doc.nodes[clone.id] = clone;
    if (original.type === "group") clone.children = original.children.map(cloneTree);
    if (original.type === "parallel" || original.type === "condition") clone.branchItems = original.branchItems.map((items) => items.map(cloneTree));
    return clone.id;
  };

  touch(doc);
  const cloneId = cloneTree(id);
  for (const originalId of copies.keys()) {
    const clone = getNode(doc, copies.get(originalId));
    const original = getNode(doc, originalId);
    if (copies.has(original.falseTarget)) clone.falseTarget = copies.get(original.falseTarget);
    if (copies.has(original.loopTarget)) clone.loopTarget = copies.get(original.loopTarget);
  }
  let at = Math.max(0, Math.min(Number(index) || 0, targetList.length));
  if (container === "top") {
    const min = doc.nodes[targetList[0]]?.type === "start" ? 1 : 0;
    const max = doc.nodes[targetList.at(-1)]?.type === "end" ? targetList.length - 1 : targetList.length;
    at = Math.max(min, Math.min(at, max));
  }
  targetList.splice(at, 0, cloneId);
  return cloneId;
}

// Удалить элементы, недостижимые из цепочки (например, после уменьшения
// числа веток параллельного блока), и подчистить ссылки на них.
function pruneUnreachable(doc) {
  const reachable = new Set();
  const queue = [];
  const add = (id) => {
    if (typeof id === "string" && doc.nodes[id] && !reachable.has(id)) {
      reachable.add(id);
      queue.push(id);
    }
  };
  for (const id of doc.chain) add(id);
  for (let i = 0; i < queue.length; i += 1) {
    const node = doc.nodes[queue[i]];
    if (node.type === "group") (node.children || []).forEach(add);
    else if (node.type === "parallel" || node.type === "condition") {
      (node.branchItems || []).forEach((items) => items.forEach(add));
    }
  }
  for (const id of Object.keys(doc.nodes)) {
    if (!reachable.has(id)) delete doc.nodes[id];
  }
  for (const node of Object.values(doc.nodes)) {
    if (node.type === "condition" && node.falseTarget && !doc.nodes[node.falseTarget]) node.falseTarget = null;
    if (node.type === "loop" && node.loopTarget && !doc.nodes[node.loopTarget]) node.loopTarget = null;
  }
  if (doc.edgeProps) {
    for (const key of Object.keys(doc.edgeProps)) {
      const [from, to] = key.split("→");
      if (!doc.nodes[from] || !doc.nodes[to]) delete doc.edgeProps[key];
    }
  }
}

export function setProp(doc, id, patch) {
  touch(doc);
  const n = getNode(doc, id);
  const safePatch = { ...(patch || {}) };
  // Структурные поля меняются только операциями модели, не setProp.
  delete safePatch.id;
  delete safePatch.type;
  Object.assign(n, safePatch);
  if (n.type === "parallel") {
    const count = Math.max(1, Math.min(6, Math.trunc(Number(n.branches)) || 2));
    n.branches = count;
    const items = n.branchItems || [];
    n.branchItems = Array.from({ length: count }, (_, i) => items[i] || []);
    // Ветки сверх нового числа не должны оставаться скрытыми в документе.
    pruneUnreachable(doc);
  }
  if (n.type === "condition") {
    n.branches = 2;
    n.branchItems = [n.branchItems?.[0] || [], n.branchItems?.[1] || []];
    const target = n.falseTarget ? doc.nodes[n.falseTarget] : null;
    if (!target || target.type === "group" || target.id === n.id) n.falseTarget = null;
  }
  if (n.type === "loop") {
    const target = n.loopTarget ? doc.nodes[n.loopTarget] : null;
    // Возврат в себя хранится как null (см. typeDefaults/jumpEdges).
    if (!target || target.type === "group" || target.id === n.id) n.loopTarget = null;
  }
  if (n.type === "universal" && n.icon && !NODE_ICON_KEYS.has(n.icon)) n.icon = null;
  if (typeof n.branchTerminal !== "boolean") n.branchTerminal = Boolean(n.branchTerminal);
}

/* ---------- сериализация ---------- */

export function serialize(doc) {
  return JSON.stringify(doc, null, 2);
}

export function deserialize(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(t("deser.badJson"));
  }
  if (!raw || typeof raw !== "object") throw new Error(t("deser.empty"));
  if (raw.app !== APP_ID) throw new Error(t("deser.notBs"));
  if (!raw.nodes || typeof raw.nodes !== "object") throw new Error(t("deser.noNodes"));
  if (!Array.isArray(raw.chain)) throw new Error(t("deser.noChain"));

  const validId = (id) => typeof id === "string" && id.length > 0 && !RESERVED_KEYS.has(id);

  // Нормализация: приводим каждый узел к полным свойствам и безопасным типам.
  const candidates = {};
  for (const [id, n] of Object.entries(raw.nodes)) {
    if (!validId(id) || !n || !NODE_TYPES.includes(n.type)) {
      throw new Error(t("deser.unknownNodeType", { id }));
    }
    const base = typeDefaults(n.type);
    const node = { ...base, ...n, id, type: n.type };
    for (const key of STRING_FIELDS) {
      if (typeof node[key] !== "string") node[key] = typeof base[key] === "string" ? base[key] : String(node[key] ?? "");
    }
    node.branchTerminal = Boolean(node.branchTerminal);
    node.responsibleKind = ["human", "robot"].includes(node.responsibleKind) ? node.responsibleKind : "none";
    if (node.type === "universal") {
      if (!NODE_ICON_KEYS.has(node.icon)) node.icon = null;
    } else if (node.icon !== null && node.icon !== undefined) {
      node.icon = null;
    }
    if (node.type === "group") {
      node.children = Array.isArray(n.children) ? n.children.filter(validId) : [];
    } else {
      node.children = [];
    }
    if (node.type === "condition") {
      node.branches = 2;
      node.branchItems = [0, 1].map((i) => (Array.isArray(n.branchItems?.[i]) ? n.branchItems[i].filter(validId) : []));
      node.falseTarget = validId(n.falseTarget) ? n.falseTarget : null;
    } else if (node.type === "parallel") {
      const count = Math.max(1, Math.min(6, Math.trunc(Number(n.branches)) || 2));
      node.branches = count;
      node.branchItems = Array.from({ length: count }, (_, i) =>
        (Array.isArray(n.branchItems?.[i]) ? n.branchItems[i].filter(validId) : []));
    } else {
      node.branchItems = [];
    }
    if (node.type === "loop") {
      node.loopTarget = validId(n.loopTarget) && n.loopTarget !== id ? n.loopTarget : null;
    }
    candidates[id] = node;
  }

  // Верхний уровень: уникальные существующие id в исходном порядке.
  const chain = [];
  const owned = new Set();
  for (const id of raw.chain) {
    if (validId(id) && candidates[id] && !owned.has(id)) {
      owned.add(id);
      chain.push(id);
    }
  }
  if (!chain.length) throw new Error(t("deser.emptyChain"));

  // Обход достижимых контейнеров. Узел принадлежит только одному месту:
  // дубликаты, самоссылки и циклы веток отбрасываются, недостижимые узлы
  // удаляются. Поэтому даже повреждённый/старый файл не роняет компоновку.
  const queue = [...chain];
  for (let qi = 0; qi < queue.length; qi += 1) {
    const id = queue[qi];
    const node = candidates[id];
    if (!node) continue;
    if (node.type === "group") {
      const kept = [];
      for (const childId of node.children) {
        if (childId === id || owned.has(childId) || !candidates[childId] || candidates[childId].type === "group") continue;
        owned.add(childId);
        kept.push(childId);
        queue.push(childId);
      }
      node.children = kept;
    } else if (node.type === "parallel" || node.type === "condition") {
      node.branchItems = node.branchItems.map((items) => {
        const kept = [];
        for (const childId of items) {
          if (childId === id || owned.has(childId) || !candidates[childId] || candidates[childId].type === "group") continue;
          owned.add(childId);
          kept.push(childId);
          queue.push(childId);
        }
        return kept;
      });
    }
  }

  let nodes = {};
  for (const id of owned) nodes[id] = candidates[id];

  // Завершения веток: только end-элемент и только один на ветку.
  for (const n of Object.values(nodes)) {
    if (n.type === "end") n.branchTerminal = false;
  }
  for (const n of Object.values(nodes)) {
    if (n.type !== "parallel" && n.type !== "condition") continue;
    n.branchItems = n.branchItems.map((items) => {
      const kept = [];
      let ended = false;
      for (const childId of items) {
        const child = nodes[childId];
        if (!child || ended) continue;
        if (child.type === "end") {
          child.branchTerminal = true;
          ended = true;
        }
        kept.push(childId);
      }
      return kept;
    });
  }

  // После чистки веток часть узлов могла стать недостижимой — убираем их.
  const reachable = new Set();
  const rq = [];
  for (const id of chain) {
    if (!reachable.has(id)) {
      reachable.add(id);
      rq.push(id);
    }
  }
  for (let qi = 0; qi < rq.length; qi += 1) {
    const node = nodes[rq[qi]];
    if (!node) continue;
    const ids = node.type === "group" ? node.children : (node.branchItems || []).flat();
    for (const childId of ids) {
      if (nodes[childId] && !reachable.has(childId)) {
        reachable.add(childId);
        rq.push(childId);
      }
    }
  }
  const cleanNodes = {};
  for (const id of reachable) cleanNodes[id] = nodes[id];
  nodes = cleanNodes;

  // Чистим ссылки переходов на отсутствующие/недопустимые элементы.
  for (const n of Object.values(nodes)) {
    if (n.type === "condition") {
      const target = n.falseTarget ? nodes[n.falseTarget] : null;
      if (!target || target.type === "group" || target.id === n.id) n.falseTarget = null;
    }
    if (n.type === "loop") {
      const target = n.loopTarget ? nodes[n.loopTarget] : null;
      if (!target || target.type === "group" || target.id === n.id) n.loopTarget = null;
    }
  }

  // Подпись/стрелки: только валидные пары существующих элементов.
  const edgeProps = {};
  if (raw.edgeProps && typeof raw.edgeProps === "object" && !Array.isArray(raw.edgeProps)) {
    for (const [key, value] of Object.entries(raw.edgeProps)) {
      if (RESERVED_KEYS.has(key) || !value || typeof value !== "object") continue;
      const parts = key.split("→");
      if (parts.length !== 2 || !validId(parts[0]) || !validId(parts[1]) || !nodes[parts[0]] || !nodes[parts[1]]) continue;
      edgeProps[key] = {
        label: typeof value.label === "string" ? value.label : "",
        startHead: Boolean(value.startHead),
        endHead: value.endHead === undefined ? true : Boolean(value.endHead),
      };
    }
  }

  const responsibles = Array.isArray(raw.responsibles) ? raw.responsibles
    .filter((r) => r && validId(r.id) && typeof r.name === "string" && ["human", "robot"].includes(r.kind))
    .map((r) => ({ id: r.id, name: r.name, kind: r.kind })) : [];
  const legacyKinds = new Set(Object.values(nodes).map((n) => n.responsible).filter((v) => v === "human" || v === "robot"));
  for (const kind of legacyKinds) {
    const id = `legacy-${kind}`;
    if (!responsibles.some((r) => r.id === id)) responsibles.push({ id, kind, name: kind === "human" ? t("props.responsible.human") : t("props.responsible.robot") });
  }
  for (const n of Object.values(nodes)) {
    if (n.responsible === "human" || n.responsible === "robot") n.responsible = `legacy-${n.responsible}`;
    else if (!responsibles.some((r) => r.id === n.responsible)) n.responsible = null;
    if (!n.responsible && ["human", "robot"].includes(n.responsibleKind)) {
      n.responsible = responsibles.find((r) => r.kind === n.responsibleKind)?.id || null;
    }
    n.responsibleKind = n.responsible ? responsibles.find((r) => r.id === n.responsible)?.kind || "none" : (["human", "robot"].includes(n.responsibleKind) ? n.responsibleKind : "none");
  }
  return {
    app: APP_ID,
    version: VERSION,
    title: typeof raw.title === "string" ? raw.title : "",
    pristine: false,
    chain,
    nodes,
    responsibles,
    edgeProps,
  };
}

// layout.js — автоматическая вертикальная компоновка схемы.
// Чистый модуль: без DOM. Получает документ, возвращает геометрию.

import { jumpEdges, edgeMeta, getNode, containerOf } from "./model.js";

export const GAP = 72; // вертикальный зазор между элементами (под стрелку и «+»)
export const BRANCH_GAP = 60; // горизонтальный зазор между колонками веток
const GROUP_TITLE_H = 34;
export const GROUP_PAD = 26;
const GROUP_MIN_W = 360;
export const GROUP_TITLE_WRAP = 320;
const MIN_BRANCH_W = 260;
const BRANCH_SPLIT_DROP = 32;
const BRANCH_TOP_GAP = 88;
const BRANCH_MERGE_GAP = 104;
const BRANCH_STUB_DROP = BRANCH_MERGE_GAP / 2;
const LANE_MARGIN = 16;
const LANE_STEP = 48;
const GAP_HALF = 36;

// Приближённая ширина символа для переноса строк.
const CHAR_W = 0.55;

const TITLE_LINE_H = 18;
const DESC_LINE_H = 17;
const TEXT_GAP = 4;

// Приближённая ширина строки в пикселях (для расчёта подложек и границ).
export function textWidth(text, fontPx) {
  return [...String(text || "")].length * fontPx * CHAR_W;
}

export function wrapLines(text, maxWidth, fontPx) {
  if (!text) return [];
  const perLine = Math.max(8, Math.floor(maxWidth / (fontPx * CHAR_W)));
  const lines = [];
  for (const paragraph of String(text).split("\n")) {
    if (!paragraph.trim()) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length > perLine && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

// Заголовок подложки переносится так, чтобы не заходить на центральную
// вертикаль (там проходит стрелка, входящая в первый элемент подложки).
export function groupTitleWrapWidth(groupWidth) {
  return Math.max(110, Math.min(GROUP_TITLE_WRAP, Math.floor(groupWidth / 2 - 24)));
}

const BLOCK_TITLE_FONT = 14;
const BLOCK_DESC_FONT = 13;

// Доступная ширина текста внутри фигуры блока.
function blockTextWidth(node, boxWidth) {
  if (node.type === "input" || node.type === "document" || node.type === "storage") return boxWidth - 50;
  if (node.type === "universal" && node.icon) return boxWidth - 58;
  return boxWidth - 40;
}

export function blockTitleLines(node, boxWidth) {
  if (!node.title) return [];
  return wrapLines(node.title, blockTextWidth(node, boxWidth), BLOCK_TITLE_FONT);
}

export function blockDescLines(node, boxWidth) {
  return wrapLines(node.description, blockTextWidth(node, boxWidth), BLOCK_DESC_FONT);
}

const CONDITION_WRAP = 140;

export function conditionLines(node) {
  return wrapLines(node.condition, CONDITION_WRAP, 12);
}

function blockTextHeight(node, boxWidth, minH, bottomPad) {
  const titleRows = Math.max(1, blockTitleLines(node, boxWidth).length);
  const descRows = blockDescLines(node, boxWidth).length;
  return Math.max(minH, 28 + titleRows * TITLE_LINE_H + (descRows ? TEXT_GAP + descRows * DESC_LINE_H : 0) + bottomPad);
}

const f = (v) => Math.round(v * 10) / 10;

function nextFlowTarget(doc, ids, startIndex) {
  for (let i = startIndex; i < ids.length; i += 1) {
    const id = ids[i];
    const n = getNode(doc, id);
    if (n.type === "separator") continue;
    if (n.type === "group") {
      const child = nextFlowTarget(doc, n.children || [], 0);
      if (child) return child;
      continue;
    }
    return id;
  }
  return null;
}

export function layout(doc) {
  const placed = new Map();
  const containers = [];
  const branchJoins = [];

  const measureCache = new Map();
  const widthCache = new Map();
  const activeMeasure = new Set();
  const activeWidth = new Set();

  function branchItemsOf(n) {
    const count = n.type === "condition" ? 2 : Math.max(1, Math.min(6, Math.trunc(Number(n.branches)) || 1));
    if (n.type !== "condition" && n.type !== "parallel") return [];
    return Array.from({ length: count }, (_, i) => n.branchItems?.[i] || []);
  }

  function groupTitleLines(n, groupWidth) {
    return n.title ? wrapLines(n.title, groupTitleWrapWidth(groupWidth), 15) : [""];
  }

  function laneWidthsOf(items) {
    return items.map((list) => {
      let maxW = 0;
      for (const id of list) maxW = Math.max(maxW, flowWidth(id));
      return Math.max(maxW, MIN_BRANCH_W);
    });
  }

  function flowWidth(id) {
    if (widthCache.has(id)) return widthCache.get(id);
    if (activeWidth.has(id)) return 0;
    activeWidth.add(id);
    const n = getNode(doc, id);
    let w;
    if (n.type === "condition" || n.type === "parallel") {
      const items = branchItemsOf(n);
      const widths = laneWidthsOf(items);
      const total = widths.reduce((sum, item) => sum + item, 0) + BRANCH_GAP * (items.length - 1);
      w = Math.max(measure(id).w, total);
    } else {
      w = measure(id).w;
    }
    activeWidth.delete(id);
    widthCache.set(id, w);
    return w;
  }

  // Габариты элемента без учёта подложек.
  function measure(id) {
    if (measureCache.has(id)) return measureCache.get(id);
    if (activeMeasure.has(id)) return { w: 200, h: 90 };
    activeMeasure.add(id);
    const n = getNode(doc, id);
    let m;
    switch (n.type) {
      case "start":
      case "end": {
        const desc = wrapLines(n.description, 240, 13);
        const descriptionBottom = desc.length ? 61 + (desc.length - 1) * 16 + 5 : 0;
        m = { w: 90, h: Math.max(n.type === "end" ? 138 : 116, descriptionBottom) };
        break;
      }
      case "process":
      case "universal":
        m = { w: 260, h: blockTextHeight(n, 260, 76, 14) };
        break;
      case "input":
      case "document":
      case "storage":
        m = { w: 260, h: blockTextHeight(n, 260, n.type === "storage" ? 116 : 104, 16) };
        break;
      case "connector": {
        const lines = wrapLines(n.title, 76, 12);
        const size = Math.max(112, 28 + lines.length * 15);
        m = { w: size, h: size };
        break;
      }
      case "offpage": {
        const lines = wrapLines(n.title, 92, 12);
        m = { w: 144, h: Math.max(104, 38 + lines.length * 15) };
        break;
      }
      case "condition": {
        const lines = conditionLines(n);
        const maxW = lines.reduce((max, line) => Math.max(max, textWidth(line, 12)), 0);
        // Ширина ромба растёт под текст, а высота — так, чтобы строки
        // не выходили за наклонные грани (проверяем все строки).
        const w = Math.max(124, Math.ceil(maxW * 1.7 + 20));
        const rx = w / 2;
        let ry = 45;
        lines.forEach((line, i) => {
          const hw = textWidth(line, 12) * 0.55;
          const dy = 16 * (i - (lines.length - 1) / 2) - 1;
          const ratio = hw / rx;
          if (ratio < 0.9) ry = Math.max(ry, (Math.abs(dy) + 10) / (1 - ratio));
        });
        m = { w, h: Math.max(90, Math.ceil(2 * (ry + 2))) };
        break;
      }
      case "loop":
        m = { w: 240, h: blockTextHeight(n, 240, 90, 14) };
        break;
      case "parallel":
        m = { w: 116, h: 76 };
        break;
      case "separator":
        m = { w: 560, h: 48 };
        break;
      case "group": {
        const children = n.children || [];
        let innerH = 56; // пустая подложка с кнопкой добавления внутри
        let maxW = 160;
        for (const cid of children) maxW = Math.max(maxW, flowWidth(cid));
        if (children.length) innerH = listHeight(children);
        const w = Math.max(GROUP_MIN_W, maxW + GROUP_PAD * 2);
        const titleBand = GROUP_TITLE_H + (groupTitleLines(n, w).length - 1) * TITLE_LINE_H;
        m = {
          w,
          h: titleBand + GROUP_PAD + innerH + GROUP_PAD,
        };
        break;
      }
      default:
        m = { w: 200, h: 90 };
    }
    activeMeasure.delete(id);
    measureCache.set(id, m);
    return m;
  }

  const isBranchBlock = (n) => n.type === "parallel" || n.type === "condition";

  // Зазор после элемента до следующего в списке: у ветвящихся блоков он
  // больше, чтобы уместить линию слияния веток.
  function tailGap(id) {
    return isBranchBlock(getNode(doc, id)) ? BRANCH_MERGE_GAP : GAP;
  }

  // Высота «потока» элемента: сам блок и (для ветвлений) его ветки,
  // без зазора до следующего элемента.
  const activeFlowHeight = new Set();
  function flowHeight(id) {
    if (activeFlowHeight.has(id)) return 0;
    const n = getNode(doc, id);
    if (!isBranchBlock(n)) return measure(id).h;
    activeFlowHeight.add(id);
    const branches = branchItemsOf(n);
    const longest = branches.reduce((h, items) => Math.max(h, listHeight(items)), 0);
    activeFlowHeight.delete(id);
    return measure(id).h + BRANCH_TOP_GAP + longest;
  }

  // Высота списка от верха первого элемента до низа последнего.
  function listHeight(ids) {
    let sum = 0;
    for (let i = 0; i < ids.length; i += 1) {
      sum += flowHeight(ids[i]);
      if (i + 1 < ids.length) sum += tailGap(ids[i]);
    }
    return sum;
  }

  const activeLists = new Set();
  // afterTarget — куда ведёт поток после последнего элемента списка
  // (например, элемент после подложки для её последнего ребёнка).
  const placeList = (containerId, ids, y0, offsetX = 0, afterTarget = null) => {
    if (activeLists.has(containerId)) return { endY: y0 };
    activeLists.add(containerId);
    let y = y0;
    let lastBottom = y0;
    for (let itemIndex = 0; itemIndex < ids.length; itemIndex += 1) {
      const id = ids[itemIndex];
      if (placed.has(id)) continue;
      const m = measure(id);
      const n = getNode(doc, id);
      const nextInList = nextFlowTarget(doc, ids, itemIndex + 1);
      const defaultTarget = nextInList || afterTarget;
      if (n.type === "group") {
        placed.set(id, { x: offsetX - m.w / 2, y, w: m.w, h: m.h });
        const titleBand = GROUP_TITLE_H + (groupTitleLines(n, m.w).length - 1) * TITLE_LINE_H;
        const innerTop = y + titleBand + GROUP_PAD;
        placeList(id, n.children || [], innerTop, offsetX, defaultTarget);
        containers.push({ id, items: [...(n.children || [])], y, h: m.h });
        lastBottom = y + flowHeight(id);
        y = lastBottom + tailGap(id);
      } else {
        placed.set(id, { x: offsetX - m.w / 2, y, w: m.w, h: m.h });
        if (isBranchBlock(n)) {
          const branchItems = branchItemsOf(n);
          const laneWidths = laneWidthsOf(branchItems);
          const totalW = laneWidths.reduce((sum, item) => sum + item, 0) + BRANCH_GAP * (laneWidths.length - 1);
          let cursor = offsetX - totalW / 2;
          const lanes = laneWidths.map((lw) => {
            const center = cursor + lw / 2;
            cursor += lw + BRANCH_GAP;
            return center;
          });
          const branchTop = y + m.h + BRANCH_TOP_GAP;
          branchItems.forEach((items, i) => {
            const lane = lanes[i];
            const h = listHeight(items);
            const branchId = `branch|${id}|${i}`;
            const halfWidth = laneWidths[i] / 2 + BRANCH_GAP / 2;
            if (items.length) {
              placeList(branchId, items, branchTop, lane);
              containers.push({ id: branchId, items: [...items], y: branchTop, h, lane, halfWidth });
            } else {
              containers.push({ id: branchId, items: [], y: branchTop, h: 0, lane, halfWidth });
            }
            const hasOwnEnd = items.some((branchItemId) => doc.nodes[branchItemId]?.branchTerminal);
            branchJoins.push({
              kind: n.type,
              parallelId: id,
              branchIndex: i,
              branchCount: branchItems.length,
              items: [...items],
              lane,
              mergeX: offsetX,
              startY: y + m.h,
              branchTop,
              defaultTarget,
              targetId: hasOwnEnd ? null : (n.type === "condition" && i === 1 ? (n.falseTarget || defaultTarget) : defaultTarget),
              label: n.type === "condition" ? (i === 0 ? n.trueLabel : n.falseLabel) : "",
            });
          });
          lastBottom = y + flowHeight(id);
          y = lastBottom + tailGap(id);
        } else {
          lastBottom = y + m.h;
          y = lastBottom + tailGap(id);
        }
      }
    }
    activeLists.delete(containerId);
    return { endY: lastBottom };
  };

  const top = placeList("top", doc.chain, 0);
  containers.unshift({ id: "top", items: doc.chain, y: 0, h: Math.max(0, top.endY) });

  // Поток для стрелок: разделители пропускаются (линия проходит сквозь них),
  // подложки раскрываются в своих детей (стрелка входит внутрь контейнера).
  const flow = [];
  const walkedGroups = new Set();
  const walkFlow = (ids) => {
    for (const id of ids) {
      const n = doc.nodes[id];
      if (!n) continue;
      if (n.type === "separator") continue;
      if (n.type === "group") {
        if (walkedGroups.has(id)) continue;
        walkedGroups.add(id);
        walkFlow(n.children || []);
      } else if (!flow.includes(id)) {
        flow.push(id);
      }
    }
  };
  walkFlow(doc.chain);

  // ---- стрелки ----
  const edges = { main: [], jump: [] };
  const bounds = { minX: -300, minY: -40, maxX: 300, maxY: Math.max(200, top.endY + 100) };

  const track = (x, y) => {
    bounds.minX = Math.min(bounds.minX, x);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxY = Math.max(bounds.maxY, y);
  };
  const trackPoints = (pts) => {
    for (const [x, y] of pts) track(x, y);
  };

  const addPointsOnVerticalEdge = (x, sy, ey) => {
    const topY = Math.min(sy, ey);
    const bottomY = Math.max(sy, ey);
    const separators = [...placed.entries()]
      .filter(([id, box]) => doc.nodes[id]?.type === "separator" && box.x <= x && box.x + box.w >= x && box.y >= topY && box.y + box.h <= bottomY)
      .map(([, box]) => box)
      .sort((a, b) => a.y - b.y);
    const points = [];
    let segmentStart = topY;
    for (const separator of separators) {
      points.push({ x, y: (segmentStart + separator.y) / 2 });
      segmentStart = separator.y + separator.h;
    }
    points.push({ x, y: (segmentStart + bottomY) / 2 });
    return points.filter((p, i) => i === 0 || p.y !== points[i - 1].y);
  };

  for (const box of placed.values()) {
    track(box.x, box.y);
    track(box.x + box.w, box.y + box.h);
  }
  // Описания «Начала»/«Конца» рисуются справа от круга — учитываем их в границах.
  for (const [id, box] of placed.entries()) {
    const n = doc.nodes[id];
    if ((n.type === "start" || n.type === "end") && n.description) {
      const lines = wrapLines(n.description, 240, 13);
      const maxW = lines.reduce((m, line) => Math.max(m, textWidth(line, 13)), 0);
      track(box.x + box.w + 16 + maxW, box.y);
    }
  }

  for (let i = 0; i + 1 < flow.length; i += 1) {
    const from = flow[i];
    const to = flow[i + 1];
    const a = placed.get(from);
    const b = placed.get(to);
    if (!a || !b) continue;
    // У параллельного блока вместо общей стрелки уходит «веер» веток.
    if (getNode(doc, from).type === "parallel" || getNode(doc, from).type === "condition") continue;
    const sx = 0;
    // У начала/конца стрелка выходит из круга; более высокая карточка лишь
    // оставляет место описанию перед следующим узлом.
    const source = getNode(doc, from);
    const sy = a.y + (source.type === "start" || source.type === "end" ? 116 : a.h);
    const ex = 0;
    const target = getNode(doc, to);
    const ey = b.y + (target.type === "start" || target.type === "end" ? 26 : 0);
    const meta = edgeMeta(doc, from, to);
    let label = meta.label;
    if (!label && getNode(doc, from).type === "condition") label = getNode(doc, from).trueLabel;
    edges.main.push({
      id: `${from}→${to}`,
      from,
      to,
      container: "top",
      path: `M ${sx} ${f(sy)} L ${ex} ${f(ey)}`,
      label: label || "",
      labelX: sx + 10,
      labelY: (sy + ey) / 2 + 4,
      startHead: meta.startHead,
      endHead: meta.endHead,
      addPoints: addPointsOnVerticalEdge(0, sy, ey),
    });
    track(sx, sy);
    track(ex, ey);
  }

  /* ---------- ортогональная трассировка переходов ---------- */

  const placedEntries = [...placed.entries()];
  const usedLanes = new Set();
  const isCircleNode = (n) => n.type === "start" || n.type === "end";
  const shapeTop = (box, n) => box.y + (isCircleNode(n) ? 26 : 0);
  const shapeBottom = (box, n) => box.y + (isCircleNode(n) ? 116 : box.h);
  const shapeSideY = (box, n) => box.y + (isCircleNode(n) ? 71 : box.h / 2);
  const pathString = (pts) => {
    const cleaned = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
    return cleaned.map((p, i) => `${i === 0 ? "M" : "L"} ${f(p[0])} ${f(p[1])}`).join(" ");
  };

  function containerAncestors(id) {
    const out = new Set();
    const seen = new Set();
    let cur = containerOf(doc, id);
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      if (cur === "top") break;
      if (cur.startsWith("branch|")) {
        cur = containerOf(doc, cur.split("|")[1]);
      } else {
        out.add(cur);
        cur = containerOf(doc, cur);
      }
    }
    return out;
  }

  function ignoreSetFor(...ids) {
    const set = new Set();
    for (const id of ids) {
      if (!id) continue;
      set.add(id);
      for (const ancestor of containerAncestors(id)) set.add(ancestor);
    }
    return set;
  }

  function verticalClear(x, y1, y2, ignore = null) {
    const lo = Math.min(y1, y2);
    const hi = Math.max(y1, y2);
    return !placedEntries.some(([id, box]) => {
      if (ignore && ignore.has(id)) return false;
      if (x < box.x - LANE_MARGIN || x > box.x + box.w + LANE_MARGIN) return false;
      if (hi - lo < 0.5) return lo > box.y && lo < box.y + box.h;
      return lo < box.y + box.h && hi > box.y;
    });
  }

  function segHitsBox(a, b, box, pad) {
    const x1 = a[0];
    const y1 = a[1];
    const x2 = b[0];
    const y2 = b[1];
    if (Math.abs(x1 - x2) < 0.01) {
      const lo = Math.min(y1, y2);
      const hi = Math.max(y1, y2);
      return x1 > box.x - pad && x1 < box.x + box.w + pad && lo < box.y + box.h + pad && hi > box.y - pad;
    }
    if (Math.abs(y1 - y2) < 0.01) {
      const lo = Math.min(x1, x2);
      const hi = Math.max(x1, x2);
      return y1 > box.y - pad && y1 < box.y + box.h + pad && lo < box.x + box.w + pad && hi > box.x - pad;
    }
    return false;
  }

  function pathClear(points, ignore, pad = 3) {
    for (let i = 0; i + 1 < points.length; i += 1) {
      for (const [id, box] of placedEntries) {
        if (ignore.has(id)) continue;
        if (segHitsBox(points[i], points[i + 1], box, pad)) return false;
      }
    }
    return true;
  }

  function pointOnVerticalNear(points, segmentIndex = 0, offset = 36) {
    for (let i = segmentIndex; i + 1 < points.length; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      if (Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) > 8) {
        const dy = b[1] - a[1];
        const dist = Math.min(offset, Math.abs(dy) / 2);
        return { x: a[0], y: a[1] + Math.sign(dy) * dist };
      }
    }
    const a = points[0];
    const b = points[1] || points[0];
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
  }

  // Ищет уникальный вертикальный коридор для стороны sign (-1 слева, +1 справа)
  // и проверяет ВЕСЬ ломаный маршрут (включая горизонтальные участки) на
  // пересечение с элементами. Возвращает null, если сторона не подошла.
  function trySideRoute({ edgeXForSign, signs, ignore, variantsForSign }) {
    const signsToTry = signs || [-1, 1];
    for (const sign of signsToTry) {
      const side = sign < 0 ? "left" : "right";
      const variants = variantsForSign(side, sign) || [];
      if (!variants.length) continue;
      const edgeX = edgeXForSign(sign);
      const attempts = [];
      const seen = new Set();
      const push = (x) => {
        if (seen.has(x)) return;
        seen.add(x);
        attempts.push(x);
      };
      push(edgeX + sign * 60);
      for (let k = 1; k <= 14; k += 1) push(edgeX + sign * (60 + LANE_STEP * k));
      for (let d = 20; d <= 480; d += 12) push(edgeX + sign * d);
      for (const laneX of attempts) {
        if (usedLanes.has(laneX)) continue;
        for (const build of variants) {
          const built = build(laneX, side, sign);
          if (!built) continue;
          if (!verticalClear(laneX, built.lo, built.hi, ignore)) continue;
          if (!pathClear(built.pts, ignore)) continue;
          usedLanes.add(laneX);
          return { laneX, side, sign, pts: built.pts };
        }
      }
    }
    // Аварийный дальний коридор: лучше нарисовать стрелку в обход, чем
    // потерять переход целиком в нестандартной вложенной схеме.
    const sign = signsToTry[0];
    const side = sign < 0 ? "left" : "right";
    const variants = variantsForSign(side, sign) || [];
    if (!variants.length) return null;
    let laneX = sign < 0
      ? Math.min(...placedEntries.map(([, b]) => b.x)) - 80
      : Math.max(...placedEntries.map(([, b]) => b.x + b.w)) + 80;
    while (usedLanes.has(laneX)) laneX += sign * LANE_STEP;
    const built = variants[0](laneX, side, sign);
    if (!built) return null;
    usedLanes.add(laneX);
    return { laneX, side, sign, pts: built.pts, fallback: true };
  }

  // Возврат цикла к самому себе: петля уходит вбок от блока, обходит
  // основную нисходящую стрелку и входит в нижнюю грань сбоку от неё.
  function routeSelfLoop(id, label) {
    const a = placed.get(id);
    const shapeBottomY = a.y + a.h;
    const centerX = a.x + a.w / 2;
    const sideX = a.x + a.w;
    const midY = a.y + a.h / 2;
    const laneX = sideX + 26;
    const returnY = shapeBottomY + 26;
    const xIn = Math.min(a.x + a.w - 34, centerX + Math.min(56, a.w * 0.24));
    const pts = [[sideX, midY], [laneX, midY], [laneX, returnY], [xIn, returnY], [xIn, shapeBottomY]];
    return {
      pts,
      laneX,
      path: pathString(pts),
      labelX: (xIn + laneX) / 2,
      labelY: returnY - 7,
      labelAnchor: "middle",
      label: label || "",
    };
  }

  function routeLoopEdge(fromId, toId) {
    const a = placed.get(fromId);
    const b = placed.get(toId);
    if (!a || !b) return null;
    const targetNode = getNode(doc, toId);
    const sy = a.y + a.h / 2;
    const centerX = a.x + a.w / 2;
    const targetCX = b.x + b.w / 2;
    const targetTop = shapeTop(b, targetNode);
    const targetBottom = shapeBottom(b, targetNode);
    const targetSideY = shapeSideY(b, targetNode);
    const ignore = ignoreSetFor(fromId, toId);
    let signs;
    if (targetCX < centerX - 1) signs = [-1, 1];
    else if (targetCX > centerX + 1) signs = [1, -1];
    else signs = [-1, 1];
    const edgeXForSign = (sign) => (sign < 0 ? a.x : a.x + a.w);
    const gapY = b.y - GAP_HALF;
    const gapBelow = b.y + b.h + GAP_HALF;
    const edgeXForLane = (laneX) => (laneX > targetCX ? b.x + b.w : b.x);
    const variantsForSign = (side, sign) => {
      const edgeX = edgeXForSign(sign);
      const list = [];
      if (gapY > sy + 8) {
        // Цель ниже: коридор вниз и вход в верхнюю грань через зазор над целью.
        list.push((laneX) => ({
          pts: [[edgeX, sy], [laneX, sy], [laneX, gapY], [targetCX, gapY], [targetCX, targetTop]],
          lo: sy,
          hi: gapY,
        }));
      }
      // Вход в боковую грань цели (с той стороны, где реально проходит коридор).
      list.push((laneX) => ({
        pts: [[edgeX, sy], [laneX, sy], [laneX, targetSideY], [edgeXForLane(laneX), targetSideY]],
        lo: sy,
        hi: targetSideY,
      }));
      // Цель выше/на той же высоте: заход снизу, если сбоку мешают элементы.
      if (Math.abs(gapBelow - sy) > 8 && gapBelow < sy - 4) {
        list.push((laneX) => ({
          pts: [[edgeX, sy], [laneX, sy], [laneX, gapBelow], [targetCX, gapBelow], [targetCX, targetBottom]],
          lo: sy,
          hi: gapBelow,
        }));
      }
      return list;
    };
    const res = trySideRoute({ edgeXForSign, signs, ignore, variantsForSign });
    if (!res) return null;
    const targetCenterY = b.y + b.h / 2;
    const labelX = res.side === "left" ? res.laneX - 8 : res.laneX + 8;
    return {
      pts: res.pts,
      routeX: res.laneX,
      path: pathString(res.pts),
      labelX,
      labelY: (sy + targetCenterY) / 2 + 4,
      labelAnchor: res.side === "left" ? "end" : "start",
    };
  }

  function routeCustomBranchEntry({ sourceId, startX, startY, sideSign, targetId }) {
    const b = placed.get(targetId);
    if (!b) return null;
    const targetNode = getNode(doc, targetId);
    const ignore = ignoreSetFor(sourceId, targetId);
    const targetCX = b.x + b.w / 2;
    const targetTop = shapeTop(b, targetNode);
    const targetBottom = shapeBottom(b, targetNode);
    const targetSideY = shapeSideY(b, targetNode);
    const gapY = b.y - GAP_HALF;
    const gapBelow = b.y + b.h + GAP_HALF;
    const edgeXForLane = (laneX) => (laneX > targetCX ? b.x + b.w : b.x);
    const variants = [];
    if (gapY > startY + 8) {
      // Цель ниже: выходим из вершины/стороны, идём по коридору и входим в
      // верхнюю грань цели через свободный зазор над ней (не сквозь цепочку).
      variants.push((laneX) => ({
        pts: [[startX, startY], [laneX, startY], [laneX, gapY], [targetCX, gapY], [targetCX, targetTop]],
        lo: startY,
        hi: gapY,
      }));
      variants.push((laneX) => ({
        pts: [[startX, startY], [laneX, startY], [laneX, targetSideY], [edgeXForLane(laneX), targetSideY]],
        lo: startY,
        hi: targetSideY,
      }));
    } else {
      // Цель выше или на той же высоте: боковой вход по коридору вверх.
      variants.push((laneX) => ({
        pts: [[startX, startY], [laneX, startY], [laneX, targetSideY], [edgeXForLane(laneX), targetSideY]],
        lo: startY,
        hi: targetSideY,
      }));
      if (gapBelow < startY - 4) {
        variants.push((laneX) => ({
          pts: [[startX, startY], [laneX, startY], [laneX, gapBelow], [targetCX, gapBelow], [targetCX, targetBottom]],
          lo: startY,
          hi: gapBelow,
        }));
      }
    }
    const res = trySideRoute({
      edgeXForSign: () => startX,
      signs: [sideSign],
      ignore,
      variantsForSign: () => variants,
    });
    if (!res) return null;
    return {
      pts: res.pts,
      laneX: res.laneX,
      path: pathString(res.pts),
      addPoints: [pointOnVerticalNear(res.pts, 1, 36)],
    };
  }

  function routeCustomBranchJoin({ sourceId, sourceBox, startX, startY, targetId }) {
    const b = placed.get(targetId);
    if (!b) return null;
    const targetNode = getNode(doc, targetId);
    const ignore = ignoreSetFor(sourceId, targetId);
    const targetCX = b.x + b.w / 2;
    const targetTop = shapeTop(b, targetNode);
    const targetBottom = shapeBottom(b, targetNode);
    const targetSideY = shapeSideY(b, targetNode);
    const gapY = b.y - GAP_HALF;
    const gapBelow = b.y + b.h + GAP_HALF;

    // Прямой маршрут вниз по своей колонке и вход в цель сверху — если
    // между последним элементом ветки и целью действительно пусто.
    if (gapY > startY + 8) {
      const direct = [[startX, startY], [startX, gapY], [targetCX, gapY], [targetCX, targetTop]];
      if (pathClear(direct, ignore)) {
        return {
          pts: direct,
          path: pathString(direct),
          addPoints: [pointOnVerticalNear(direct, 0, 32)],
        };
      }
    }

    const stubY = startY + 32;
    const sideOrder = targetCX < startX - 1 ? [-1, 1] : [1, -1];
    const edgeXForSign = (sign) => (sign < 0 ? sourceBox.x : sourceBox.x + sourceBox.w);
    const edgeXForLane = (laneX) => (laneX > targetCX ? b.x + b.w : b.x);
    const variantsForSign = () => {
      const list = [];
      if (gapY > stubY + 4) {
        list.push((laneX) => ({
          pts: [[startX, startY], [startX, stubY], [laneX, stubY], [laneX, gapY], [targetCX, gapY], [targetCX, targetTop]],
          lo: Math.min(stubY, gapY),
          hi: Math.max(stubY, gapY),
        }));
      }
      list.push((laneX) => ({
        pts: [[startX, startY], [startX, stubY], [laneX, stubY], [laneX, targetSideY], [edgeXForLane(laneX), targetSideY]],
        lo: Math.min(stubY, targetSideY),
        hi: Math.max(stubY, targetSideY),
      }));
      if (gapBelow < stubY - 4) {
        list.push((laneX) => ({
          pts: [[startX, startY], [startX, stubY], [laneX, stubY], [laneX, gapBelow], [targetCX, gapBelow], [targetCX, targetBottom]],
          lo: Math.min(stubY, gapBelow),
          hi: Math.max(stubY, gapBelow),
        }));
      }
      return list;
    };
    const res = trySideRoute({ edgeXForSign, signs: sideOrder, ignore, variantsForSign });
    if (!res) return null;
    return {
      pts: res.pts,
      laneX: res.laneX,
      path: pathString(res.pts),
      addPoints: [pointOnVerticalNear(res.pts, 0, 28)],
    };
  }

  // Возвраты цикла: самопетля и переход к другому элементу (вверх или вниз).
  for (const j of jumpEdges(doc)) {
    if (j.kind !== "loop") continue;
    const a = placed.get(j.from);
    if (!a) continue;
    if (j.to === j.from) {
      const r = routeSelfLoop(j.from, j.label);
      if (r.laneX != null) usedLanes.add(r.laneX);
      trackPoints(r.pts);
      edges.jump.push({
        id: `j-${j.from}-loop`,
        from: j.from,
        to: j.to,
        kind: "loop",
        path: r.path,
        label: r.label,
        labelX: r.labelX,
        labelY: r.labelY,
        labelAnchor: r.labelAnchor,
      });
      continue;
    }
    const b = placed.get(j.to);
    if (!b) continue;
    const r = routeLoopEdge(j.from, j.to);
    if (!r) continue;
    trackPoints(r.pts);
    edges.jump.push({
      id: `j-${j.from}-loop`,
      from: j.from,
      to: j.to,
      kind: "loop",
      routeX: r.routeX,
      path: r.path,
      label: j.label || "",
      labelX: r.labelX,
      labelY: r.labelY,
      labelAnchor: r.labelAnchor,
    });
  }

  // Ветки параллельных блоков и условий сходятся к следующему элементу; точка «+» вставляет элемент.
  const mergeTargetByParent = new Map();
  for (const parentId of new Set(branchJoins.map((branch) => branch.parallelId))) {
    const siblings = branchJoins.filter((branch) => branch.parallelId === parentId);
    const defaultTarget = siblings[0]?.defaultTarget || null;
    const targets = [...new Set(siblings.map((branch) => branch.targetId).filter(Boolean))];
    // Общая шина слияния имеет смысл только для обычного продолжения
    // (следующий элемент потока). Свои переходы «Ложь»/возвраты трассируются
    // индивидуально, иначе шина может уйти вверх сквозь схему.
    if (targets.length === 1 && defaultTarget && targets[0] === defaultTarget) {
      const branch = siblings.find((item) => item.targetId === targets[0]);
      mergeTargetByParent.set(parentId, { targetId: targets[0], x: branch?.mergeX || 0 });
    }
  }
  // Параллельный блок сначала выводит поток вниз к развилке. Условия
  // отправляют две ветви от боковых вершин ромба; общего третьего выхода нет.
  for (const parentId of new Set(branchJoins.map((branch) => branch.parallelId))) {
    const source = placed.get(parentId);
    if (!source) continue;
    const centerX = source.x + source.w / 2;
    const sourceY = source.y + source.h;
    const parallel = getNode(doc, parentId).type === "parallel";
    const splitY = sourceY + BRANCH_SPLIT_DROP;
    if (parallel) {
      edges.jump.push({
        id: `j-${parentId}-spine`,
        from: parentId,
        kind: "branch-spine",
        path: `M ${f(centerX)} ${f(sourceY)} L ${f(centerX)} ${f(splitY)}`,
        markerEnd: false,
      });
      track(centerX, sourceY);
      track(centerX, splitY);
    }
  }
  const mergePointByParent = new Map();
  for (const parentId of new Set(branchJoins.map((branch) => branch.parallelId))) {
    const merge = mergeTargetByParent.get(parentId);
    if (!merge) continue;
    const targetBox = placed.get(merge.targetId);
    if (!targetBox) continue;
    const targetNode = getNode(doc, merge.targetId);
    const endY = targetBox.y + (targetNode.type === "start" || targetNode.type === "end" ? 26 : 0);
    const source = placed.get(parentId);
    const parallel = getNode(doc, parentId).type === "parallel";
    const splitY = parallel ? source.y + source.h + BRANCH_SPLIT_DROP : source.y + source.h / 2;
    const hasContent = branchJoins.some((branch) => branch.parallelId === parentId && branch.items.length && branch.targetId);
    // Нижняя граница слияния: самый нижний конец элементов веток, которые
    // действительно подключены к общей шине.
    let lowest = splitY + BRANCH_STUB_DROP;
    for (const branch of branchJoins) {
      if (branch.parallelId !== parentId || !branch.targetId || !branch.items.length) continue;
      const lastId = branch.items.at(-1);
      const last = placed.get(lastId);
      if (last) lowest = Math.max(lowest, last.y + flowHeight(lastId));
    }
    mergePointByParent.set(parentId, {
      mergeY: Math.min(lowest + BRANCH_MERGE_GAP / 2, endY - BRANCH_MERGE_GAP / 2),
      endY,
      mergeX: merge.x,
      splitY,
      hasContent,
      parallel,
    });
  }

  for (const branch of branchJoins) {
    const source = placed.get(branch.parallelId);
    if (!source) continue;
    const conditional = branch.kind === "condition";
    const sourceCenterX = source.x + source.w / 2;
    const sourceX = conditional
      ? (branch.branchIndex === 0 ? source.x : source.x + source.w)
      : sourceCenterX;
    const sourceY = conditional ? source.y + source.h / 2 : source.y + source.h;
    const splitY = conditional ? sourceY : sourceY + BRANCH_SPLIT_DROP;
    const first = branch.items.length ? placed.get(branch.items[0]) : null;
    const firstX = first ? first.x + first.w / 2 : branch.lane;
    const targetBox = branch.targetId ? placed.get(branch.targetId) : null;
    const targetNode = branch.targetId ? getNode(doc, branch.targetId) : null;
    const firstNode = first ? getNode(doc, branch.items[0]) : null;
    const firstY = first ? first.y + (firstNode.type === "start" || firstNode.type === "end" ? 26 : 0) : null;
    const merge = mergePointByParent.get(branch.parallelId);
    const hasSharedMerge = Boolean(branch.targetId && merge && mergeTargetByParent.get(branch.parallelId)?.targetId === branch.targetId);
    const sideSign = conditional ? (branch.branchIndex === 0 ? -1 : 1) : 0;

    let labelX = branch.lane + (branch.branchIndex === 0 ? -10 : 10);
    let labelY = conditional ? sourceY - 8 : sourceY + BRANCH_SPLIT_DROP - 6;
    let labelAnchor = branch.branchIndex === 0 ? "end" : "start";

    let entryPath;
    let entryAddPoints;
    let entryMarkerEnd = false;

    if (first) {
      // Вход в первый элемент ветки (он уже стоит в своей колонке).
      entryPath = `M ${f(sourceX)} ${f(splitY)} L ${f(firstX)} ${f(splitY)} L ${f(firstX)} ${f(firstY)}`;
      entryAddPoints = addPointsOnVerticalEdge(firstX, splitY, firstY);
      entryMarkerEnd = true;
      track(firstX, firstY);
    } else if (branch.targetId) {
      if (hasSharedMerge) {
        // Пустая ветка идёт к общей шине слияния (классический веер).
        const turnY = merge.mergeY;
        entryPath = `M ${f(sourceX)} ${f(splitY)} L ${f(branch.lane)} ${f(splitY)} L ${f(branch.lane)} ${f(turnY)} L ${f(branch.mergeX)} ${f(turnY)}`;
        entryAddPoints = addPointsOnVerticalEdge(branch.lane, splitY, turnY);
        track(branch.lane, turnY);
      } else {
        // Свой переход («Ложь» вперёд/назад, true-ветка при нестандартной
        // «Лжи»): трассируем в свободный коридор, не сквозь элементы.
        const routed = routeCustomBranchEntry({
          sourceId: branch.parallelId,
          startX: sourceX,
          startY: splitY,
          sideSign: sideSign || (branch.lane < branch.mergeX ? -1 : 1),
          targetId: branch.targetId,
        });
        if (routed) {
          entryPath = routed.path;
          entryAddPoints = routed.addPoints;
          entryMarkerEnd = true;
          labelX = (sideSign || (branch.lane < branch.mergeX ? -1 : 1)) < 0 ? sourceX - 24 : sourceX + 24;
          labelY = splitY - 8;
          labelAnchor = sideSign < 0 ? "end" : "start";
          trackPoints(routed.pts);
        }
      }
    } else {
      // У ветки нет цели (блок в конце цепочки): короткий обрубок с «+».
      const dropY = splitY + BRANCH_STUB_DROP;
      entryPath = `M ${f(sourceX)} ${f(splitY)} L ${f(branch.lane)} ${f(splitY)} L ${f(branch.lane)} ${f(dropY)}`;
      entryAddPoints = addPointsOnVerticalEdge(branch.lane, splitY, dropY);
      track(branch.lane, dropY);
    }

    edges.jump.push({
      id: `j-${branch.parallelId}-b${branch.branchIndex}`,
      from: branch.parallelId,
      to: branch.items[0] || branch.targetId,
      kind: "branch",
      label: branch.label || "",
      labelX,
      labelY,
      labelAnchor,
      branchIndex: branch.branchIndex,
      insertIndex: 0,
      splitY,
      path: entryPath || "",
      markerEnd: entryMarkerEnd,
      stub: !branch.items.length && !branch.targetId,
      addPoints: entryAddPoints || [],
    });
    track(sourceX, splitY);
    const entryLast = entryPath ? entryPath.trim().split(/\s+/).slice(-2).map(Number) : [];
    if (entryLast.length === 2 && Number.isFinite(entryLast[1])) track(entryLast[0], entryLast[1]);

    // Главные стрелки внутри ветки между её элементами.
    for (let i = 0; i + 1 < branch.items.length; i += 1) {
      const from = branch.items[i];
      const to = branch.items[i + 1];
      const a = placed.get(from);
      const b = placed.get(to);
      if (!a || !b) continue;
      const fromNode = getNode(doc, from);
      const target = getNode(doc, to);
      const ey = b.y + (target.type === "start" || target.type === "end" ? 26 : 0);
      const sy = a.y + (fromNode.type === "start" || fromNode.type === "end" ? 116 : a.h);
      edges.main.push({
        id: `${from}→${to}`, from, to, container: `branch|${branch.parallelId}|${branch.branchIndex}`,
        path: `M ${f(a.x + a.w / 2)} ${f(sy)} L ${f(b.x + b.w / 2)} ${f(ey)}`,
        label: "", labelX: a.x + a.w / 2 + 10, labelY: (sy + ey) / 2 + 4,
        startHead: false, endHead: true,
        addPoints: addPointsOnVerticalEdge(a.x + a.w / 2, sy, ey),
      });
    }

    if (branch.targetId && branch.items.length) {
      const lastId = branch.items.at(-1);
      const last = placed.get(lastId);
      if (!last) continue;
      const lastNode = getNode(doc, lastId);
      const startX = last.x + last.w / 2;
      const startY = last.y + (lastNode.type === "start" || lastNode.type === "end" ? 116 : last.h);

      if (hasSharedMerge) {
        const turnY = merge.mergeY;
        const joinX = conditional ? branch.lane : branch.mergeX;
        let joinPath = `M ${f(startX)} ${f(startY)} L ${f(startX)} ${f(turnY)} L ${f(joinX)} ${f(turnY)}`;
        if (conditional && joinX !== branch.mergeX) joinPath += ` L ${f(branch.mergeX)} ${f(turnY)}`;
        edges.jump.push({
          id: `j-${branch.parallelId}-b${branch.branchIndex}-join`,
          from: lastId,
          to: branch.targetId,
          kind: "branch-join",
          branchIndex: branch.branchIndex,
          insertIndex: branch.items.length,
          path: joinPath,
          markerEnd: false,
          parallelId: branch.parallelId,
          addPoints: addPointsOnVerticalEdge(startX, startY, turnY),
        });
        track(startX, startY);
        track(branch.mergeX, turnY);
      } else {
        const routed = routeCustomBranchJoin({
          sourceId: lastId,
          sourceBox: last,
          startX,
          startY,
          targetId: branch.targetId,
        });
        if (routed) {
          edges.jump.push({
            id: `j-${branch.parallelId}-b${branch.branchIndex}-join`,
            from: lastId,
            to: branch.targetId,
            kind: "branch-join",
            branchIndex: branch.branchIndex,
            insertIndex: branch.items.length,
            path: routed.path,
            markerEnd: true,
            parallelId: branch.parallelId,
            addPoints: routed.addPoints,
          });
          trackPoints(routed.pts);
        }
      }
    }
  }

  // Единственная стрелка в целевой элемент: треугольник касается вершины
  // цели и не дублируется на горизонтальных линиях веток.
  for (const [parentId, merge] of mergePointByParent) {
    const { targetId } = mergeTargetByParent.get(parentId);
    const { mergeX, endY } = merge;
    const startY = merge.mergeY;
    const meta = edgeMeta(doc, parentId, targetId);
    edges.main.push({
      id: `${parentId}→${targetId}`,
      from: parentId,
      to: targetId,
      kind: "branch-merge",
      container: "top",
      path: `M ${f(mergeX)} ${f(startY)} L ${f(mergeX)} ${f(endY)}`,
      label: meta.label || "",
      labelX: mergeX + 10,
      labelY: (startY + endY) / 2 + 4,
      startHead: meta.startHead,
      endHead: meta.endHead,
      addPoints: addPointsOnVerticalEdge(mergeX, startY, endY),
    });
    track(mergeX, startY);
    track(mergeX, endY);
  }

  return { placed, containers, edges, bounds };
}

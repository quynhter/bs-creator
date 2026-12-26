// render.js — отрисовка схемы в SVG.
// Чистое построение DOM из (doc, layout, состояние UI). Обработчики вешает interactions.js.

import { getNode } from "./model.js";
import { wrapLines, textWidth, blockTitleLines, blockDescLines, conditionLines, groupTitleWrapWidth } from "./layout.js";
import { ICONS } from "./icons.js";
import { t } from "./i18n.js";

const NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined) continue;
    node.append(c);
  }
  return node;
}

function textEl(content, attrs = {}) {
  const t = el("text", attrs);
  t.textContent = content;
  return t;
}

function iconEl(name, size, x, y, color = "#111") {
  const ic = ICONS[name];
  const g = el("g", { transform: `translate(${x} ${y}) scale(${size / ic.vb})`, fill: color });
  for (const d of ic.paths) g.append(el("path", { d }));
  return g;
}

function questionIcon(size, x, y, color = "#111") {
  return textEl("?", {
    x,
    y: y + size * 0.82,
    "font-size": size,
    "font-weight": 700,
    fill: color,
    "text-anchor": "middle",
    "font-family": "system-ui, sans-serif",
  });
}

/* ---------- формы элементов ---------- */

function shapeFor(doc, id, box, opts = {}) {
  const n = getNode(doc, id);
  const { x, y, w, h } = box;
  const cx = x + w / 2;
  switch (n.type) {
    case "start":
    case "end": {
      const r = 45;
      const cy = y + 26 + r;
      // Подпись «Конец» размещаем снизу, если от круга не уходит стрелка.
      const capY = n.type === "end" && opts.captionBelow ? y + 134 : y + 16;
      return [
        textEl(t(n.type === "start" ? "render.start" : "render.end"), {
          x: cx,
          y: capY,
          "text-anchor": "middle",
          class: "node-caption",
        }),
        el("circle", { cx, cy, r, class: "node-shape", filter: "url(#softShadow)" }),
      ];
    }
    case "process": {
      return [el("rect", { x, y, width: w, height: h, rx: 12, class: "node-shape", filter: "url(#softShadow)" }),
        el("path", { d: `M ${x + 16} ${y} V ${y + h} M ${x + w - 16} ${y} V ${y + h}`, class: "node-detail", "stroke-width": 1.5, fill: "none" })];
    }
    case "universal":
      return [el("rect", { x, y, width: w, height: h, rx: 10, class: "node-shape", filter: "url(#softShadow)" })];
    case "input": {
      const slant = Math.min(34, w * 0.16);
      return [el("path", { d: `M ${x + slant} ${y} H ${x + w} L ${x + w - slant} ${y + h} H ${x} Z`, class: "node-shape", filter: "url(#softShadow)" })];
    }
    case "document": {
      const wave = Math.min(18, h * 0.18);
      const base = y + h - wave;
      return [el("path", {
        d: `M ${x} ${y} H ${x + w} V ${base} C ${x + w * 0.78} ${y + h}, ${x + w * 0.68} ${base - wave}, ${cx} ${base} C ${x + w * 0.32} ${y + h}, ${x + w * 0.22} ${base - wave}, ${x} ${base} Z`,
        class: "node-shape", filter: "url(#softShadow)",
      })];
    }
    case "storage": {
      const ry = Math.min(18, h * 0.16);
      return [el("path", {
        d: `M ${x} ${y + ry} C ${x} ${y}, ${x + w} ${y}, ${x + w} ${y + ry} V ${y + h - ry} C ${x + w} ${y + h}, ${x} ${y + h}, ${x} ${y + h - ry} Z M ${x} ${y + ry} C ${x} ${y + ry * 2}, ${x + w} ${y + ry * 2}, ${x + w} ${y + ry} M ${x} ${y + h / 2} C ${x} ${y + h / 2 + ry}, ${x + w} ${y + h / 2 + ry}, ${x + w} ${y + h / 2}`,
        class: "node-shape", filter: "url(#softShadow)",
      })];
    }
    case "connector": {
      const r = Math.min(w, h) / 2;
      return [el("circle", { cx, cy: y + h / 2, r, class: "node-shape", filter: "url(#softShadow)" })];
    }
    case "offpage":
      return [el("path", { d: `M ${x} ${y} H ${x + w} V ${y + h * 0.62} L ${cx} ${y + h} L ${x} ${y + h * 0.62} Z`, class: "node-shape", filter: "url(#softShadow)" })];
    case "condition":
      return [el("path", { d: `M ${cx} ${y} L ${x + w} ${y + h / 2} L ${cx} ${y + h} L ${x} ${y + h / 2} Z`, class: "node-shape", filter: "url(#softShadow)" })];
    case "loop": {
      const tip = 30;
      const my = y + h / 2;
      return [el("path", { d: `M ${x} ${my} L ${x + tip} ${y} L ${x + w - tip} ${y} L ${x + w} ${my} L ${x + w - tip} ${y + h} L ${x + tip} ${y + h} Z`, class: "node-shape", filter: "url(#softShadow)" })];
    }
    case "parallel": {
      const branchCount = Math.max(1, Math.min(6, n.branches | 0));
      const railStart = x + 24;
      const railEnd = x + w - 24;
      const branchXs = Array.from({ length: branchCount }, (_, index) =>
        branchCount === 1 ? cx : railStart + (railEnd - railStart) * index / (branchCount - 1));
      const railY = y + 25;
      const branches = branchXs.map((branchX) => `M ${branchX} ${railY} V ${y + 39}`).join(" ");
      const arrows = branchXs.map((branchX) => `M ${branchX - 4} ${y + 36} L ${branchX} ${y + 41} L ${branchX + 4} ${y + 36}`).join(" ");
      return [
        el("rect", { x, y, width: w, height: h, rx: 16, class: "node-shape", filter: "url(#softShadow)" }),
        el("path", {
          d: `M ${cx} ${y + 13} V ${railY} M ${branchXs[0]} ${railY} H ${branchXs.at(-1)} ${branches}`,
          fill: "none", class: "node-detail", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round",
        }),
        el("path", { d: arrows, fill: "none", class: "node-detail", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round" }),
        textEl(t("render.parallel"), { x: cx, y: y + 61, "text-anchor": "middle", class: "node-caption" }),
      ];
    }
    case "separator":
      return [el("path", { d: `M ${x} ${y + 34} H ${x + w}`, stroke: "#111", "stroke-width": 2.5 })];
    case "group":
      return [el("rect", { x, y, width: w, height: h, rx: 8, class: "group-rect" })];
    default:
      return [el("rect", { x, y, width: w, height: h, class: "node-shape" })];
  }
}

function textsFor(doc, id, box) {
  const n = getNode(doc, id);
  const { x, y, w, h } = box;
  const cx = x + w / 2;
  const out = [];

  if (n.type === "start" || n.type === "end") {
    const desc = wrapLines(n.description, 240, 13);
    desc.forEach((line, i) => {
      out.push(textEl(line, { x: x + w + 16, y: y + 26 + 45 - 10 + i * 16, class: "node-text" }));
    });
    return out;
  }

  if (n.type === "condition") {
    const lines = conditionLines(n);
    const startY = y + h / 2 - ((lines.length - 1) * 16) / 2 + 4;
    lines.forEach((line, i) => {
      out.push(textEl(line, { x: cx, y: startY + i * 16, "text-anchor": "middle", class: "node-text" }));
    });
    return out;
  }

  if (n.type === "parallel") return out;

  if (n.type === "connector" || n.type === "offpage") {
    const lines = wrapLines(n.title, n.type === "connector" ? 76 : 92, 12);
    const centerY = y + h / 2;
    const startY = centerY - ((lines.length - 1) * 15) / 2 + 4;
    lines.forEach((line, i) => out.push(textEl(line, { x: cx, y: startY + i * 15, "text-anchor": "middle", class: "node-text" })));
    return out;
  }

  if (n.type === "separator") {
    if (n.title) out.push(textEl(n.title, { x: x, y: y + 20, class: "node-caption" }));
    return out;
  }

  if (n.type === "group") {
    const groupTitle = n.title || t("render.groupDefault");
    const lines = wrapLines(groupTitle, groupTitleWrapWidth(w), 15);
    const maxLine = lines.reduce((m, line) => Math.max(m, textWidth(line, 15)), 0);
    out.push(el("rect", { x: x + 6, y: y + 6, width: Math.ceil(maxLine) + 14, height: 22 + (lines.length - 1) * 18, rx: 4, fill: "#fff" }));
    lines.forEach((line, i) => out.push(textEl(line, { x: x + 12, y: y + 22 + i * 18, class: "group-title" })));
    return out;
  }

  // process / universal / input / document / storage / loop
  const titleY = y + 28;
  const titleLines = blockTitleLines(n, w);
  const desc = blockDescLines(n, w);
  const withIcon = n.type === "universal" && Boolean(n.icon);
  if (withIcon) {
    if (n.icon === "question") out.push(questionIcon(16, x + 24, y + 14));
    else out.push(iconEl(n.icon, 16, x + 16, y + 14));
  }
  const titleX = withIcon ? x + 40 : cx;
  const titleAnchor = withIcon ? "start" : "middle";
  titleLines.forEach((line, i) => {
    out.push(textEl(line, { x: titleX, y: titleY + i * 18, "text-anchor": titleAnchor, class: "node-title" }));
  });
  const descY = titleY + Math.max(1, titleLines.length) * 18 + 2;
  desc.forEach((line, i) => {
    out.push(textEl(line, { x: cx, y: descY + i * 16, "text-anchor": "middle", class: "node-text" }));
  });
  return out;
}

function responsibleBadge(doc, id, box) {
  const n = getNode(doc, id);
  const responsible = (doc.responsibles || []).find((r) => r.id === n.responsible);
  const kind = n.responsibleKind === "human" || n.responsibleKind === "robot" ? n.responsibleKind : responsible?.kind;
  if (!kind || kind === "none") return null;
  const group = (doc.responsibles || []).filter((r) => r.kind === kind);
  const index = group.findIndex((r) => r.id === n.responsible);
  const showNumber = group.length > 1 && index >= 0;
  const name = kind === "human" ? "user" : "bot";
  const isCircle = n.type === "start" || n.type === "end";
  const bx = isCircle ? box.x + box.w / 2 + 56 : box.x + box.w - 4;
  const by = isCircle ? box.y + 34 : box.y + 4;
  const g = el("g", { class: "responsible-badge", transform: `translate(${bx} ${by})` });
  if (showNumber) {
    g.append(el("rect", { x: -17, y: -13, width: 36, height: 26, rx: 13, fill: "#fff", stroke: "#111", "stroke-width": 1.5 }));
    g.append(iconEl(name, 13, -12, -6.5));
    g.append(textEl(String(index + 1), { x: 7, y: 3.5, "text-anchor": "middle", "font-size": 10, "font-weight": 700, fill: "#111", "font-family": "system-ui, sans-serif" }));
  } else {
    g.append(el("circle", { cx: 0, cy: 0, r: 14, fill: "#fff", stroke: "#111", "stroke-width": 1.5 }));
    g.append(iconEl(name, 15, -7.5, -7.5));
  }
  return g;
}

function nodeGroup(doc, id, box, { selected = false, transform = null, ghost = false, captionBelow = false } = {}) {
  const n = getNode(doc, id);
  const cls = ["node", `node-${n.type}`, selected ? "node-selected" : "", ghost ? "node-ghost" : ""]
    .filter(Boolean)
    .join(" ");
  // Клавиатурная навигация: элемент — фокусируемая «кнопка» с описанием типа.
  const sub = n.title || n.condition || "";
  const ariaLabel = sub ? `${t(`types.${n.type}`)} — ${sub}` : t(`types.${n.type}`);
  const g = el("g", {
    class: cls,
    "data-id": id,
    ...(ghost ? {} : { tabindex: "0", role: "button", "aria-label": ariaLabel }),
    ...(transform ? { transform } : {}),
  });
  for (const child of shapeFor(doc, id, box, { captionBelow })) g.append(child);
  for (const child of textsFor(doc, id, box)) g.append(child);
  const badge = responsibleBadge(doc, id, box);
  if (badge) g.append(badge);
  return g;
}

/* ---------- стрелки ---------- */

function edgeLabelParts(edge) {
  if (!edge.label) return [];
  // Белая «подложка» через paint-order: текст читается поверх линий без.rect-фонa.
  return [
    textEl(edge.label, {
      x: edge.labelX,
      y: edge.labelY,
      "text-anchor": edge.labelAnchor || "start",
      "data-edge-id": edge.id,
      class: "edge-label",
      stroke: "#fff",
      "stroke-width": 4,
      "stroke-linejoin": "round",
      "paint-order": "stroke",
    }),
  ];
}

/* ---------- главная функция ---------- */

export function renderScene(svg, { doc, layout, selection, hoverEdge, drag }) {
  svg.textContent = "";

  const defs = el("defs", {});
  // Компактный остриё-треугольник, как в draw.io/Lucidchart.
  const head = el("path", { d: "M0 0 L10 4 L0 8 Z", fill: "#71859b" });
  defs.append(
    el("marker", { id: "bsEnd", markerUnits: "userSpaceOnUse", markerWidth: 10, markerHeight: 8, refX: 9, refY: 4, orient: "auto" }, head.cloneNode(true)),
    el("marker", { id: "bsStart", markerUnits: "userSpaceOnUse", markerWidth: 10, markerHeight: 8, refX: 9, refY: 4, orient: "auto-start-reverse" }, head.cloneNode(true)),
    el("filter", { id: "softShadow", x: "-30%", y: "-30%", width: "160%", height: "160%" },
      el("feDropShadow", { dx: 0, dy: 1.5, stdDeviation: 2, "flood-color": "#000", "flood-opacity": 0.14 })),
  );
  svg.append(defs);

  const world = el("g", { class: "world" });
  svg.append(world);

  // Подложки (рисуются под остальным).
  const groupsLayer = el("g", { class: "layer-groups" });
  for (const c of layout.containers) {
    // layout.containers также содержит контейнеры веток параллельных блоков
    // (их id имеют вид branch|...), они нужны для drag-and-drop, но не являются узлами.
    if (c.id === "top" || doc.nodes[c.id]?.type !== "group") continue;
    groupsLayer.append(nodeGroup(doc, c.id, layout.placed.get(c.id), {
      selected: selection?.kind === "node" && selection.id === c.id,
    }));
  }
  world.append(groupsLayer);

  // Стрелки.
  const edgesLayer = el("g", { class: "layer-edges" });
  for (const e of layout.edges.main) {
    const attrs = { d: e.path, class: "edge-line", "data-edge-id": e.id };
    if (e.endHead) attrs["marker-end"] = "url(#bsEnd)";
    if (e.startHead) attrs["marker-start"] = "url(#bsStart)";
    const path = el("path", attrs);
    if (selection?.kind === "edge" && selection.id === e.id) path.setAttribute("stroke", "var(--accent)");
    edgesLayer.append(path);
    edgesLayer.append(...edgeLabelParts(e));
    edgesLayer.append(el("path", { d: e.path, class: "edge-hit", "data-edge": e.id }));
  }
  for (const e of layout.edges.jump) {
    edgesLayer.append(el("path", { d: e.path, class: "edge-line", "data-edge-id": e.id, ...(e.markerEnd === false ? {} : { "marker-end": "url(#bsEnd)" }) }));
    if (e.kind === "branch" || e.kind === "branch-join") {
      const parallelId = e.parallelId || e.from;
      edgesLayer.append(el("path", { d: e.path, class: "edge-hit", "data-edge": `branch|${parallelId}|${e.branchIndex}|${e.insertIndex ?? 0}` }));
    }
    edgesLayer.append(...edgeLabelParts(e));
  }
  world.append(edgesLayer);

  // Элементы.
  const nodesLayer = el("g", { class: "layer-nodes" });
  for (const id of Object.keys(doc.nodes)) {
    const box = layout.placed.get(id);
    if (!box) continue;
    const isGroup = doc.nodes[id].type === "group";
    if (isGroup) continue; // подложки уже отрисованы в layer-groups
    const hasOut = layout.edges.main.some((e) => e.from === id);
    nodesLayer.append(nodeGroup(doc, id, box, {
      selected: selection?.kind === "node" && selection.id === id,
      captionBelow: doc.nodes[id].type === "end" && !hasOut,
    }));
  }
  world.append(nodesLayer);

  // Кнопки «+» на главных стрелках.
  const plusLayer = el("g", { class: "layer-plus" });
  const alwaysPlus = doc.pristine;
  for (const e of layout.edges.main) {
    const shown = alwaysPlus || hoverEdge === e.id;
    const points = e.addPoints || (() => {
      const nums = e.path.match(/-?\d+(?:\.\d+)?/g).map(Number);
      return [{ x: (nums[0] + nums[2]) / 2, y: (nums[1] + nums[3]) / 2 }];
    })();
    for (const point of points) {
      const g = el("g", {
        class: `add-btn ${shown ? "plus-shown" : "plus-hidden"}`,
        "data-edge": e.id,
        tabindex: shown ? "0" : "-1",
        role: "button",
        "aria-label": t("a11y.addNode"),
        transform: `translate(${point.x} ${point.y})`,
      });
      g.append(el("circle", { r: 16 }));
      g.append(el("path", { d: "M -7 0 H 7 M 0 -7 V 7", fill: "none" }));
      plusLayer.append(g);
    }
  }
  for (const e of layout.edges.jump) {
    if (!((e.kind === "branch" || e.kind === "branch-join") && e.addPoints?.length)) continue;
    const parallelId = e.parallelId || e.from;
    const branchKey = `branch|${parallelId}|${e.branchIndex}|${e.insertIndex ?? 0}`;
    const shown = alwaysPlus || hoverEdge === branchKey;
    for (const point of e.addPoints) {
      const g = el("g", {
        class: `add-btn ${shown ? "plus-shown" : "plus-hidden"}`,
        "data-edge": branchKey,
        tabindex: shown ? "0" : "-1",
        role: "button",
        "aria-label": t("a11y.addBranchNode", { n: e.branchIndex + 1 }),
        transform: `translate(${point.x} ${point.y})`,
      });
      g.append(el("circle", { r: 16 }));
      g.append(el("path", { d: "M -7 0 H 7 M 0 -7 V 7", fill: "none" }));
      plusLayer.append(g);
    }
  }
  world.append(plusLayer);

  // Перетаскивание: зоны сброса и «призрак» элемента.
  if (drag) {
    const dragLayer = el("g", { class: "layer-drag" });
    for (const z of drag.zones) {
      const active = drag.zone === z.key;
      let destination = z.label || t("drag.insert");
      if (z.container.startsWith("branch|")) {
        const [, , branchIndex] = z.container.split("|");
        destination = t("drag.insertBranch", { n: Number(branchIndex) + 1 });
      } else if (z.container !== "top") {
        const group = doc.nodes[z.container];
        destination = t("drag.insertGroup", { title: group?.title || t("render.groupDefault") });
      }
      const marker = el("path", {
        d: "M -14 -8 L 14 -8 L 0 10 Z",
        fill: active ? "#176dc1" : z.container === "top" ? "#c2ccd7" : "#a9cbed",
        stroke: "#fff",
        "stroke-width": active ? 2.5 : 1.5,
      });
      const children = active
        ? [
          el("path", { d: "M -74 0 H 74", fill: "none", stroke: "#176dc1", "stroke-width": 3, "stroke-linecap": "round" }),
          marker,
          el("rect", { x: 82, y: -25, width: destination.length * 6.4 + 14, height: 20, rx: 5, fill: "#fff", stroke: "#176dc1", "stroke-width": 1 }),
          textEl(destination, { x: 89, y: -11, fill: "#176dc1", "font-size": 10.5, "font-weight": 600, "font-family": "system-ui, sans-serif" }),
        ]
        : [marker];
      dragLayer.append(el("g", {
        class: `drop-zone ${active ? "drop-zone-active" : ""}`,
        "data-zone": z.key,
        transform: `translate(${z.x || 0} ${z.y})`,
      }, children));
    }
    if (drag.ghost) {
      dragLayer.append(drag.ghost);
    }
    world.append(dragLayer);
  }
}

export { nodeGroup };

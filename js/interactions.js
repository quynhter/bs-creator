// interactions.js — поведение холста: масштаб, панорама, перетаскивание, выбор.

import { GAP, GROUP_PAD } from "./layout.js";
import { nodeGroup } from "./render.js";
import { containerOf } from "./model.js";
import { t } from "./i18n.js";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;

function containsFlowEnd(doc, id, ignoreId = null) {
  if (id === ignoreId) return false;
  const node = doc.nodes[id];
  if (!node) return false;
  if (node.type === "end") return !node.branchTerminal;
  return node.type === "group" && (node.children || []).some((childId) => containsFlowEnd(doc, childId, ignoreId));
}

export function createInteractions({ svg, getState, actions }) {
  const view = { s: 1, tx: 0, ty: 0 };

  function applyView() {
    const world = svg.querySelector(".world");
    if (world) world.setAttribute("transform", `translate(${view.tx} ${view.ty}) scale(${view.s})`);
    actions.syncZoom(view.s);
  }

  function fitTo(width, height, padding = 80, minScale = MIN_ZOOM) {
    const { layout } = getState();
    const b = layout.bounds;
    const w = Math.max(1, b.maxX - b.minX);
    const h = Math.max(1, b.maxY - b.minY);
    view.s = Math.min(1, Math.max(minScale, Math.min((width - padding) / w, (height - padding) / h)));
    view.tx = width / 2 - ((b.minX + b.maxX) / 2) * view.s;
    view.ty = height / 2 - ((b.minY + b.maxY) / 2) * view.s;
    applyView();
  }

  function toWorld(clientX, clientY) {
    const r = svg.getBoundingClientRect();
    return [(clientX - r.left - view.tx) / view.s, (clientY - r.top - view.ty) / view.s];
  }

  function zoomAt(clientX, clientY, factor) {
    const r = svg.getBoundingClientRect();
    const px = clientX - r.left;
    const py = clientY - r.top;
    const s2 = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.s * factor));
    const wx = (px - view.tx) / view.s;
    const wy = (py - view.ty) / view.s;
    view.s = s2;
    view.tx = px - wx * s2;
    view.ty = py - wy * s2;
    applyView();
  }

  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.1 : 1 / 1.1);
    } else {
      view.ty -= e.deltaY;
      view.tx -= e.deltaX;
      applyView();
    }
  }, { passive: false });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => fitTo(svg.getBoundingClientRect().width, svg.getBoundingClientRect().height), 120);
  });

  /* ---------- зоны сброса ---------- */

  function computeZones(dragId) {
    const { doc, layout } = getState();
    const zones = [];
    const moving = doc.nodes[dragId];
    const sourceContainer = containerOf(doc, dragId);
    const extractingEnd = moving?.type === "end" && !moving.branchTerminal && sourceContainer !== "top" && !sourceContainer?.startsWith("branch|");
    for (const c of layout.containers) {
      const items = c.items;
      const first = items.length ? layout.placed.get(items[0]) : null;
      const last = items.length ? layout.placed.get(items[items.length - 1]) : null;
      if (extractingEnd && c.id !== "top") continue;
      if (extractingEnd) {
        const groupIndex = items.indexOf(sourceContainer);
        const groupBox = layout.placed.get(sourceContainer);
        if (groupIndex >= 0 && groupBox) {
          const title = doc.nodes[sourceContainer]?.title || t("render.groupDefault");
          zones.push({
            key: `top:${groupIndex + 1}`,
            container: "top",
            index: groupIndex + 1,
            x: 0,
            y: groupBox.y + groupBox.h + GAP / 2,
            label: t("drag.afterGroup", { title }),
          });
        }
        continue;
      }
      if (c.id.startsWith("branch|")) {
        const [, parentId, branchIndexText] = c.id.split("|");
        const branchIndex = Number(branchIndexText);
        const entry = layout.edges.jump.find((edge) => edge.kind === "branch" && edge.from === parentId && edge.branchIndex === branchIndex);
        const join = layout.edges.jump.find((edge) => edge.kind === "branch-join" && edge.parallelId === parentId && edge.branchIndex === branchIndex);
        const addBranchZone = (index, point, fallbackY) => {
          const p = point || { x: c.lane || 0, y: fallbackY };
          zones.push({ key: `${c.id}:${index}`, container: c.id, index, x: p.x, y: p.y });
        };
        if (!items.length) {
          addBranchZone(0, entry?.addPoints?.[0], c.y + GAP / 2);
          continue;
        }
        addBranchZone(0, entry?.addPoints?.[0], first.y - GAP / 2);
        for (let i = 0; i + 1 < items.length; i += 1) {
          const edge = layout.edges.main.find((item) => item.from === items[i] && item.to === items[i + 1]);
          addBranchZone(i + 1, edge?.addPoints?.[0], layout.placed.get(items[i]).y + layout.placed.get(items[i]).h + GAP / 2);
        }
        const lastNode = doc.nodes[items.at(-1)];
        if (!lastNode?.branchTerminal) {
          addBranchZone(items.length, join?.addPoints?.[0], last.y + last.h + GAP / 2);
        }
        continue;
      }
      const hasStart = c.id === "top" && doc.nodes[items[0]]?.type === "start";
      const endIndex = items.findIndex((id) => containsFlowEnd(doc, id, dragId));
      const hasEnd = endIndex >= 0;
      const addZone = (index, y) => {
        if (hasStart && index === 0) return;
        // Конечный блок остаётся последним и в подложках тоже.
        if (hasEnd && index > endIndex) return;
        zones.push({ key: `${c.id}:${index}`, container: c.id, index, y, x: c.lane || 0 });
      };
      const isGroup = doc.nodes[c.id]?.type === "group";
      if (!items.length) {
        addZone(0, isGroup ? c.y + c.h - GROUP_PAD / 2 : c.y + GAP / 2);
        continue;
      }
      addZone(0, isGroup ? first.y - GROUP_PAD / 2 : (first ? first.y : c.y) - GAP / 2);
      for (let i = 0; i + 1 < items.length; i += 1) {
        const sourceType = doc.nodes[items[i]]?.type;
        const a = layout.placed.get(items[i]);
        const mergeEdge = layout.edges.main.find((edge) => edge.kind === "branch-merge" && edge.from === items[i]);
        if ((sourceType === "condition" || sourceType === "parallel") && !mergeEdge) continue;
        const mergePoint = mergeEdge?.addPoints?.[0];
        addZone(i + 1, mergePoint?.y ?? (a.y + a.h + GAP / 2));
      }
      const lastNode = doc.nodes[items.at(-1)];
      const terminalEdge = layout.edges.main.find((edge) => edge.kind === "branch-merge" && edge.from === lastNode?.id);
      if (!lastNode?.branchTerminal && (lastNode?.type !== "condition" && lastNode?.type !== "parallel" || terminalEdge)) {
        // В подложке нижняя зона — в её нижнем отступе (после веток, если они там есть).
        addZone(items.length, isGroup ? c.y + c.h - GROUP_PAD / 2 : (last ? last.y + last.h : c.y) + GAP / 2);
      }
    }
    return zones;
  }

  function groupUnder(point) {
    const { doc, layout } = getState();
    for (const c of layout.containers) {
      if (c.id === "top") continue;
      if (c.id.startsWith("branch|")) {
        const [, parentId, branchIndexText] = c.id.split("|");
        const branchIndex = Number(branchIndexText);
        const entry = layout.edges.jump.find((edge) => edge.kind === "branch" && edge.from === parentId && edge.branchIndex === branchIndex);
        const half = c.halfWidth || 125;
        const left = (c.lane || 0) - half;
        const right = (c.lane || 0) + half;
        // У пустой ветки нет собственного элемента, поэтому старая зона
        // начиналась ниже конца короткого входящего участка. При наведении
        // на этот участок курсор попадал в цепочку перед/после условия.
        // Расширяем зону до точки, где ветка отходит от родительского блока.
        const top = Math.min(c.y - GAP / 2 - 12, entry?.splitY ?? c.y);
        const bottom = c.y + c.h + GAP / 2 + 12;
        if (point[0] >= left && point[0] <= right && point[1] >= top && point[1] <= bottom) return c.id;
        continue;
      }
      const b = layout.placed.get(c.id);
      if (!b) continue;
      if (point[0] >= b.x && point[0] <= b.x + b.w && point[1] >= b.y && point[1] <= b.y + b.h) return c.id;
    }
    return "top";
  }

  /* ---------- перетаскивание и панорама ---------- */

  let pan = null; // {startX, startY, tx, ty}
  let drag = null; // {id, startClient, zones, ghostDelta, zone}
  let pinch = null;

  function startPointer(e) {
    const addBtn = e.target.closest(".add-btn");
    if (addBtn) return; // клик обработается отдельно
    const nodeEl = e.target.closest(".node");
    const hit = e.target.closest(".edge-hit");

    if (nodeEl && !e.target.closest(".responsible-badge")) {
      const { doc } = getState();
      const id = nodeEl.getAttribute("data-id");
      const box = getState().layout.placed.get(id);
      const start = toWorld(e.clientX, e.clientY);
      drag = {
        id,
        startClient: [e.clientX, e.clientY],
        startWorld: start,
        box,
        zones: null,
        zone: null,
        moved: false,
        duplicate: e.ctrlKey || e.shiftKey,
      };
      e.preventDefault();
      return;
    }
    if (!nodeEl && !hit) {
      pan = { startX: e.clientX, startY: e.clientY, tx: view.tx, ty: view.ty };
      svg.classList.add("panning");
      e.preventDefault();
    }
  }

  function handlePointerMove(e) {
    if (pan) {
      view.tx = pan.tx + (e.clientX - pan.startX);
      view.ty = pan.ty + (e.clientY - pan.startY);
      applyView();
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.startClient[0];
    const dy = e.clientY - drag.startClient[1];
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;

    const { doc, layout } = getState();
    if (!drag.zones) drag.zones = computeZones(drag.id);
    const worldNow = toWorld(e.clientX, e.clientY);
    const container = groupUnder(worldNow);
    const candidates = drag.zones.filter((z) => z.container === container);
    let best = null;
    for (const z of candidates) {
      if (!best || Math.abs(z.y - worldNow[1]) < Math.abs(best.y - worldNow[1])) best = z;
    }
    drag.zone = best ? best.key : null;

    const ghost = nodeGroup(doc, drag.id, drag.box, {
      ghost: true,
      transform: `translate(${(worldNow[0] - drag.startWorld[0])} ${(worldNow[1] - drag.startWorld[1])})`,
    });
    ghost.setAttribute("opacity", "0.55");
    ghost.setAttribute("pointer-events", "none");
    actions.render({ zones: drag.zones, zone: drag.zone, ghost });
  }

  function finishPointer() {
    if (pan) {
      pan = null;
      svg.classList.remove("panning");
    }
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.moved) {
      // Клик по элементу — открыть свойства.
      actions.openNode(d.id);
      actions.render();
      return;
    }
    const { doc } = getState();
    if (d.zone) {
      const [container, indexStr] = d.zone.split(":");
      try {
        if (d.duplicate) actions.duplicateNode(d.id, container, Number(indexStr));
        else actions.moveNode(d.id, container, Number(indexStr));
      } catch {
        // Недопустимое перемещение или дублирование — оставляем исходную схему.
      }
    }
    actions.render();
  }

  svg.addEventListener("mousedown", (e) => {
    if (e.button === 0) startPointer(e);
  });
  window.addEventListener("mousemove", handlePointerMove);
  window.addEventListener("mouseup", finishPointer);

  svg.addEventListener("touchstart", (e) => {
    if (e.touches.length > 1) {
      e.preventDefault();
      drag = null;
      pan = null;
      const rect = svg.getBoundingClientRect();
      const [a, b] = [e.touches[0], e.touches[1]];
      const midX = (a.clientX + b.clientX) / 2 - rect.left;
      const midY = (a.clientY + b.clientY) / 2 - rect.top;
      pinch = {
        distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        scale: view.s,
        worldX: (midX - view.tx) / view.s,
        worldY: (midY - view.ty) / view.s,
      };
      return;
    }
    const t = e.touches[0];
    startPointer({
      target: e.target,
      clientX: t.clientX,
      clientY: t.clientY,
      button: 0,
      ctrlKey: false,
      shiftKey: false,
      preventDefault: () => e.preventDefault(),
    });
  }, { passive: false });

  window.addEventListener("touchmove", (e) => {
    if (pinch && e.touches.length > 1) {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const [a, b] = [e.touches[0], e.touches[1]];
      const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const midX = (a.clientX + b.clientX) / 2 - rect.left;
      const midY = (a.clientY + b.clientY) / 2 - rect.top;
      view.s = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, pinch.scale * distance / pinch.distance));
      view.tx = midX - pinch.worldX * view.s;
      view.ty = midY - pinch.worldY * view.s;
      applyView();
      return;
    }
    if (e.touches.length === 1) {
      e.preventDefault();
      handlePointerMove(e.touches[0]);
    }
  }, { passive: false });

  window.addEventListener("touchend", (e) => {
    if (pinch) {
      pinch = null;
      if (e.touches.length === 1) {
        const t = e.touches[0];
        pan = { startX: t.clientX, startY: t.clientY, tx: view.tx, ty: view.ty };
      }
      return;
    }
    finishPointer();
  });

  window.addEventListener("touchcancel", () => {
    pinch = null;
    pan = null;
    drag = null;
    svg.classList.remove("panning");
    actions.render();
  });

  /* ---------- клики и наведение ---------- */

  // Открытие меню добавления по ключу стрелки (клик мыши или клавиатура).
  function parseBranchEdge(edge) {
    const [, parallelId, branchIndex, position] = edge.split("|");
    return {
      parallelId,
      branchIndex: Number(branchIndex),
      position: position === undefined ? null : Number(position),
    };
  }

  function openEdgeAddMenu(edge) {
    if (edge.startsWith("branch|")) {
      const { parallelId, branchIndex, position } = parseBranchEdge(edge);
      actions.openBranchAdd(parallelId, branchIndex, position);
    } else {
      const [from, to] = edge.split("→");
      actions.openAdd(from, to);
    }
  }

  svg.addEventListener("click", (e) => {
    const addBtn = e.target.closest(".add-btn");
    if (addBtn) {
      openEdgeAddMenu(addBtn.getAttribute("data-edge"));
      return;
    }
    const hit = e.target.closest(".edge-hit");
    if (hit) {
      const edge = hit.getAttribute("data-edge");
      if (edge.startsWith("branch|")) {
        const { parallelId, branchIndex, position } = parseBranchEdge(edge);
        actions.openBranchAdd(parallelId, branchIndex, position);
      } else actions.openEdge(edge);
      return;
    }
    if (!e.target.closest(".node")) {
      actions.closePanel();
    }
  });

  // Кнопка «+» видна на наведении стрелки, при фокусе элемента или всегда
  // для первичной схемы. Скрытая кнопка исключается из tabIndex, чтобы
  // клавиатура не спотыкалась о невидимые остановки.
  function updatePlusVisibility(targetEdge, focusedNodeId = null) {
    const { doc } = getState();
    const always = doc.pristine && svg.querySelectorAll(".layer-plus .add-btn").length === 1;
    svg.querySelectorAll(".layer-plus .add-btn").forEach((b) => {
      const edge = b.getAttribute("data-edge");
      let show = always;
      if (!show && targetEdge) show = edge === targetEdge;
      if (!show && focusedNodeId) {
        show = edge.startsWith("branch|")
          ? edge.split("|")[1] === focusedNodeId
          : edge.split("→")[0] === focusedNodeId;
      }
      b.classList.toggle("plus-shown", show);
      b.classList.toggle("plus-hidden", !show);
      b.setAttribute("tabindex", show ? "0" : "-1");
    });
  }

  svg.addEventListener("mousemove", (e) => {
    if (drag || pan) return;
    const btn = e.target.closest(".add-btn");
    const hit = e.target.closest(".edge-hit");
    updatePlusVisibility((btn || hit)?.getAttribute("data-edge") || null);
  });

  // Фокус элемента подсвечивает его исходящие стрелки с кнопками «+».
  svg.addEventListener("focusin", (e) => {
    const nodeEl = e.target.closest?.(".node");
    if (nodeEl) updatePlusVisibility(null, nodeEl.getAttribute("data-id"));
  });

  function moveFocusBetweenNodes(delta) {
    const nodes = [...svg.querySelectorAll(".node")];
    const idx = nodes.indexOf(document.activeElement?.closest?.(".node"));
    const next = nodes[idx + delta];
    if (next) next.focus();
  }

  function removeNodeKeepingFocus(id) {
    const nodes = [...svg.querySelectorAll(".node")];
    const idx = nodes.findIndex((n) => n.getAttribute("data-id") === id);
    actions.removeNode(id);
    const nextNodes = [...svg.querySelectorAll(".node")];
    const target = nextNodes[Math.min(Math.max(idx, 0), nextNodes.length - 1)];
    if (target) target.focus();
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      actions.closePanel();
      actions.render();
      return;
    }
    const active = document.activeElement;
    if (!active || typeof active.closest !== "function") return;

    const addBtn = active.closest(".add-btn");
    if (addBtn && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      openEdgeAddMenu(addBtn.getAttribute("data-edge"));
      return;
    }

    const nodeEl = active.closest(".node");
    if (!nodeEl) return;
    const id = nodeEl.getAttribute("data-id");
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      actions.openNode(id);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeNodeKeepingFocus(id);
    } else if (e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      moveFocusBetweenNodes(e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1);
    }
  });

  /* ---------- кнопки масштаба ---------- */

  document.getElementById("btnZoomIn").addEventListener("click", () => {
    const r = svg.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.2);
  });
  document.getElementById("btnZoomOut").addEventListener("click", () => {
    const r = svg.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1 / 1.2);
  });

  return {
    view,
    applyView,
    setZoom(target) {
      const r = svg.getBoundingClientRect();
      const s = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, target));
      const px = r.width / 2;
      const py = r.height / 2;
      const wx = (px - view.tx) / view.s;
      const wy = (py - view.ty) / view.s;
      view.s = s;
      view.tx = px - wx * s;
      view.ty = py - wy * s;
      applyView();
    },
    setView(v) {
      view.s = v.s;
      view.tx = v.tx;
      view.ty = v.ty;
      applyView();
    },
    fit() {
      const r = svg.getBoundingClientRect();
      fitTo(r.width, r.height);
    },
    fitTo,
  };
}

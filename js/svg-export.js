// svg-export.js — сборка автономного SVG из сцены холста и растеризация в PNG.
// Используется экспортом (SVG/PNG/буфер обмена); границы сцены общие с печатью.

import { SCENE_STYLE } from "./scene-style.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const EXPORT_PADDING = 24;

// Точные границы контента (узлы, стрелки, подписи) с fallback на геометрию layout.
export function sceneBounds(svg, layout) {
  const world = svg.querySelector(".world");
  let measurement = null;
  try {
    measurement = document.createElementNS(SVG_NS, "g");
    for (const selector of [".layer-groups", ".layer-edges", ".layer-nodes"]) {
      const layer = world.querySelector(selector);
      if (layer) measurement.append(layer.cloneNode(true));
    }
    world.append(measurement);
    const box = measurement.getBBox();
    measurement.remove();
    measurement = null;
    if (box.width > 0 && box.height > 0) return { x: box.x, y: box.y, width: box.width, height: box.height };
  } catch { measurement?.remove(); /* геометрия SVG недоступна — считаем по layout */ }
  return {
    x: layout.bounds.minX,
    y: layout.bounds.minY,
    width: layout.bounds.maxX - layout.bounds.minX,
    height: layout.bounds.maxY - layout.bounds.minY,
  };
}

// Удаляем из клона всё служебное:pan/zoom-трансформ, кнопки «+», зоны сброса,
// hit-области стрелок, признаки выделения и aria-атрибуты холста.
function sanitizeForExport(clone) {
  clone.removeAttribute("transform");
  for (const selector of [".layer-plus", ".layer-drag", ".edge-hit"]) {
    for (const node of clone.querySelectorAll(selector)) node.remove();
  }
  for (const node of clone.querySelectorAll(".node-selected, .group-selected, .node-ghost")) {
    node.classList.remove("node-selected", "group-selected", "node-ghost");
  }
  for (const node of clone.querySelectorAll('[stroke="var(--accent)"]')) {
    node.removeAttribute("stroke");
  }
  for (const node of clone.querySelectorAll(".node, .add-btn")) {
    node.removeAttribute("tabindex");
    node.removeAttribute("role");
    node.removeAttribute("aria-label");
  }
  for (const node of clone.querySelectorAll("*")) {
    for (const attr of [...node.attributes]) {
      if (attr.name.startsWith("data-")) node.removeAttribute(attr.name);
    }
  }
}

// Автономный SVG-документ: встроенные стили, defs (маркеры, тень), фон по желанию.
export function buildSceneSvg(svg, layout, { background = "#ffffff", padding = EXPORT_PADDING } = {}) {
  const world = svg.querySelector(".world");
  if (!world) throw new Error("scene not rendered");
  const bounds = sceneBounds(svg, layout);
  const width = Math.ceil(bounds.width + padding * 2);
  const height = Math.ceil(bounds.height + padding * 2);
  const viewBox = `${bounds.x - padding} ${bounds.y - padding} ${width} ${height}`;

  const doc = document.createElementNS(SVG_NS, "svg");
  doc.setAttribute("xmlns", SVG_NS);
  doc.setAttribute("viewBox", viewBox);
  doc.setAttribute("width", String(width));
  doc.setAttribute("height", String(height));

  const style = document.createElementNS(SVG_NS, "style");
  style.textContent = SCENE_STYLE;
  doc.append(style);

  const defs = svg.querySelector("defs");
  if (defs) doc.append(defs.cloneNode(true));

  if (background && background !== "transparent") {
    const bg = document.createElementNS(SVG_NS, "rect");
    bg.setAttribute("x", String(bounds.x - padding));
    bg.setAttribute("y", String(bounds.y - padding));
    bg.setAttribute("width", String(width));
    bg.setAttribute("height", String(height));
    bg.setAttribute("fill", background);
    doc.append(bg);
  }

  const clone = world.cloneNode(true);
  sanitizeForExport(clone);
  doc.append(clone);

  return { svgString: new XMLSerializer().serializeToString(doc), width, height };
}

function svgSize(svgString) {
  const match = svgString.match(/viewBox="([^"]+)"/);
  if (!match) return { width: 1000, height: 1000 };
  const [, , , w, h] = match[1].split(/\s+/).map(Number);
  return { width: w || 1000, height: h || 1000 };
}

// Рендер SVG в PNG через canvas; scale — множитель чёткости, background — цвет подложки.
export function svgToPngBlob(svgString, { scale = 2, background = "#ffffff" } = {}) {
  return new Promise((resolve, reject) => {
    const { width, height } = svgSize(svgString);
    const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("canvas 2d unavailable");
        if (background && background !== "transparent") {
          ctx.fillStyle = background;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((png) => {
          URL.revokeObjectURL(url);
          if (png) resolve(png);
          else reject(new Error("PNG encoding failed"));
        }, "image/png");
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("SVG rasterization failed"));
    };
    img.src = url;
  });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function copyPngToClipboard(blob) {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    return Promise.reject(new Error("clipboard image API unavailable"));
  }
  return navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}
// io.js — импорт, экспорт и печать схемы.

import { serialize, deserialize } from "./model.js";
import { ICONS } from "./icons.js";
import { t } from "./i18n.js";
import { SCENE_STYLE } from "./scene-style.js";
import { sceneBounds, buildSceneSvg, svgToPngBlob, downloadBlob, copyPngToClipboard } from "./svg-export.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const PRINT_MARGIN_MM = 10;
const PRINT_TOP_GAP = 42;
const PRINT_BOTTOM_GAP = 42;

function connectorLetter(index) {
  const letters = [...t("print.alphabet")];
  if (index < letters.length) return letters[index];
  const first = Math.floor(index / letters.length) - 1;
  return `${letters[first % letters.length]}${letters[index % letters.length]}`;
}

function treeIds(doc, id, result = []) {
  if (result.includes(id)) return result;
  result.push(id);
  const node = doc.nodes[id];
  if (node?.type === "group") node.children.forEach((child) => treeIds(doc, child, result));
  if (node?.type === "parallel" || node?.type === "condition") node.branchItems.flat().forEach((child) => treeIds(doc, child, result));
  return result;
}

function printUnits(doc, layout) {
  return doc.chain.map((id) => {
    const ids = treeIds(doc, id, []);
    const boxes = ids.map((nodeId) => layout.placed.get(nodeId)).filter(Boolean);
    return {
      id,
      ids,
      start: Math.min(...boxes.map((box) => box.y)),
      end: Math.max(...boxes.map((box) => box.y + box.h)),
    };
  });
}

function pagePlan(units, bounds, scale, pageHeight) {
  const pages = [];
  const worldPageHeight = pageHeight / scale;
  let startIndex = 0;
  let originY = bounds.y - 12 / scale;
  let topLetter = null;
  let letterIndex = 0;

  while (startIndex < units.length) {
    const pageEnd = originY + worldPageHeight;
    let fullFit = startIndex;
    while (fullFit < units.length && units[fullFit].end <= pageEnd) fullFit += 1;
    if (fullFit === units.length) {
      pages.push({ startIndex, endIndex: units.length, originY, scale, topLetter, bottomLetter: null });
      break;
    }

    const reservedEnd = pageEnd - PRINT_BOTTOM_GAP / scale;
    let breakIndex = startIndex;
    while (breakIndex < units.length && units[breakIndex].end <= reservedEnd) breakIndex += 1;

    if (breakIndex > startIndex) {
      const letter = connectorLetter(letterIndex++);
      pages.push({ startIndex, endIndex: breakIndex, originY, scale, topLetter, bottomLetter: letter });
      startIndex = breakIndex;
      originY = units[startIndex].start - PRINT_TOP_GAP / scale;
      topLetter = letter;
      continue;
    }

    // Один особенно высокий блок получает отдельную страницу; масштаб остаётся
    // ограничен шириной, а повторяющийся коннектор занимает свободное место сверху.
    const unit = units[startIndex];
    const hasNext = startIndex + 1 < units.length;
    const topGap = topLetter ? PRINT_TOP_GAP : 12;
    const localScale = Math.min(scale, (pageHeight - topGap - (hasNext ? PRINT_BOTTOM_GAP : 12)) / Math.max(1, unit.end - unit.start));
    const bottomLetter = hasNext ? connectorLetter(letterIndex++) : null;
    pages.push({
      startIndex,
      endIndex: startIndex + 1,
      originY: unit.start - topGap / localScale,
      scale: localScale,
      topLetter,
      bottomLetter,
    });
    startIndex += 1;
    if (hasNext) {
      topLetter = bottomLetter;
      originY = units[startIndex].start - PRINT_TOP_GAP / scale;
    }
  }
  return pages;
}

function drawConnector(svg, x, y, letter, toY = null) {
  const g = document.createElementNS(SVG_NS, "g");
  g.setAttribute("class", "print-connector");
  if (toY !== null && Math.abs(toY - y) > 12) {
    const line = document.createElementNS(SVG_NS, "path");
    line.setAttribute("d", `M ${x} ${y < toY ? y + 12 : y - 12} L ${x} ${toY}`);
    line.setAttribute("class", "print-connector-line");
    g.append(line);
  }
  const circle = document.createElementNS(SVG_NS, "circle");
  circle.setAttribute("cx", x);
  circle.setAttribute("cy", y);
  circle.setAttribute("r", "12");
  g.append(circle);
  const text = document.createElementNS(SVG_NS, "text");
  text.setAttribute("x", x);
  text.setAttribute("y", y + 5);
  text.textContent = letter;
  g.append(text);
  svg.append(g);
}

function buildPrintPages({ doc, layout, paperWidthMm, paperHeightMm, printRoot }) {
  const sourceSvg = document.getElementById("canvas");
  const sourceWorld = sourceSvg.querySelector(".world");
  const bounds = sceneBounds(sourceSvg, layout);
  const innerWidthMm = paperWidthMm - PRINT_MARGIN_MM * 2;
  const innerHeightMm = paperHeightMm - PRINT_MARGIN_MM * 2;
  const pxPerMm = 96 / 25.4;
  const pageWidth = innerWidthMm * pxPerMm;
  const pageHeight = innerHeightMm * pxPerMm;
  const scale = Math.min(1, pageWidth / (bounds.width + 24));
  const units = printUnits(doc, layout);
  const responsibles = doc.responsibles || [];
  const responsibleIds = new Set(Object.values(doc.nodes).map((node) => node.responsible).filter(Boolean));
  const usedResponsibles = responsibles.filter((item) => responsibleIds.has(item.id));
  const legendRows = [];
  const legendColumnWidth = (pageWidth - 30) / 2;
  const legendTextWidth = Math.max(60, legendColumnWidth - 52);
  const legendCharsPerLine = Math.max(10, Math.floor(legendTextWidth / 5.5));
  for (let i = 0; i < usedResponsibles.length; i += 2) {
    const rowItems = usedResponsibles.slice(i, i + 2);
    const lines = rowItems.map((item) => {
      const name = item.name || (item.kind === "human" ? t("props.responsible.human") : t("props.responsible.robot"));
      return Math.max(1, Math.ceil([...name].length / legendCharsPerLine));
    });
    legendRows.push(Math.max(22, ...lines.map((count) => count * 12)));
  }
  // Резервируем место под заголовок, отступы и фактическую высоту строк
  // с переносами длинных имён, чтобы нижняя часть легенды не обрезалась.
  const legendHeight = legendRows.length
    ? 24 + legendRows.reduce((sum, height) => sum + height, 0) + Math.max(0, legendRows.length - 1) * 3
    : 0;
  const flowHeight = pageHeight - legendHeight;
  const pages = pagePlan(units, bounds, scale, flowHeight);
  const defs = sourceSvg.querySelector("defs");
  const edgeDescriptors = [...layout.edges.main, ...layout.edges.jump];

  printRoot.textContent = "";
  const legendStyle = document.createElement("style");
  legendStyle.textContent = `
    .print-responsible-title { grid-column: 1 / -1; margin: 0; color: #526a83; font-size: 9px; font-weight: 700; line-height: 1.2; }
    .print-responsible-badge.has-number { width: auto; min-width: 32px; box-sizing: border-box; padding: 0 4px; justify-content: center; gap: 3px; }
    .print-responsible-badge.has-number svg { display: block; flex: none; }
    .print-responsible-badge.has-number b { display: block; min-width: 1ch; line-height: 1; text-align: center; font-variant-numeric: tabular-nums; }
    .print-responsible-item > span:last-child { line-height: 1.25; }
  `;
  printRoot.append(legendStyle);
  for (const [pageIndex, page] of pages.entries()) {
    const section = document.createElement("section");
    section.className = "print-page";
    section.style.width = `${innerWidthMm}mm`;
    section.style.height = `${innerHeightMm}mm`;

    const pageSvg = document.createElementNS(SVG_NS, "svg");
    pageSvg.setAttribute("viewBox", `0 0 ${pageWidth} ${flowHeight}`);
    pageSvg.setAttribute("preserveAspectRatio", "none");
    pageSvg.style.width = "100%";
    pageSvg.style.height = `${flowHeight}px`;
    pageSvg.setAttribute("role", "img");
    pageSvg.setAttribute("aria-label", t("print.page", { n: pageIndex + 1 }));
    if (defs) pageSvg.append(defs.cloneNode(true));
    // Печатная копия SVG не должна зависеть от стилей холста: браузерные
    // диалоги печати иногда не применяют внешний CSS к клонированным SVG.
    const printSvgStyle = document.createElementNS(SVG_NS, "style");
    printSvgStyle.textContent = SCENE_STYLE;
    pageSvg.append(printSvgStyle);

    const world = document.createElementNS(SVG_NS, "g");
    world.setAttribute("class", "print-world");
    const pageX = (pageWidth - bounds.width * page.scale) / 2 - bounds.x * page.scale;
    const pageY = -page.originY * page.scale;
    world.setAttribute("transform", `translate(${pageX} ${pageY}) scale(${page.scale})`);

    const hiddenIds = new Set();
    for (let i = 0; i < units.length; i += 1) {
      if (i < page.startIndex || i >= page.endIndex) units[i].ids.forEach((id) => hiddenIds.add(id));
    }

    for (const selector of [".layer-groups", ".layer-edges", ".layer-nodes"]) {
      const layer = sourceWorld.querySelector(selector);
      if (!layer) continue;
      const clone = layer.cloneNode(true);
      clone.querySelectorAll("[filter]").forEach((element) => element.removeAttribute("filter"));
      clone.querySelectorAll(".node[data-id]").forEach((node) => {
        if (hiddenIds.has(node.getAttribute("data-id"))) node.remove();
      });
      if (selector === ".layer-edges") {
        const hiddenEdges = new Set(edgeDescriptors
          // Сохраняем участок стрелки, если один из её концов на этой
          // странице виден. SVG-страница сама обрежет путь по краю листа;
          // это оставляет непрерывную линию до/после разрыва печати.
          .filter((edge) => hiddenIds.has(edge.from) && hiddenIds.has(edge.to))
          .map((edge) => edge.id));
        clone.querySelectorAll("[data-edge-id]").forEach((edge) => {
          if (hiddenEdges.has(edge.getAttribute("data-edge-id"))) edge.remove();
        });
      }
      world.append(clone);
    }
    pageSvg.append(world);

    const topUnit = units[page.startIndex];
    const bottomUnit = units[page.endIndex - 1];
    const connectorX = (pageWidth - bounds.width * page.scale) / 2 - bounds.x * page.scale;
    if (page.topLetter) {
      const topY = 20;
      const nodeY = (topUnit.start - page.originY) * page.scale;
      drawConnector(pageSvg, connectorX, topY, page.topLetter, nodeY > topY + 13 ? nodeY : null);
    }
    if (page.bottomLetter) {
      const bottomY = flowHeight - 20;
      const nodeY = (bottomUnit.end - page.originY) * page.scale;
      drawConnector(pageSvg, connectorX, bottomY, page.bottomLetter, nodeY < bottomY - 13 ? nodeY : null);
    }
    section.append(pageSvg);
    if (usedResponsibles.length) {
      const visibleIds = new Set(units.slice(page.startIndex, page.endIndex).flatMap((unit) => unit.ids));
      const pageResponsibles = responsibles.map((item) => {
        const sameKind = responsibles.filter((entry) => entry.kind === item.kind);
        return { ...item, number: sameKind.findIndex((entry) => entry.id === item.id) + 1, showNumber: sameKind.length > 1 };
      })
        .filter((item) => usedResponsibles.some((used) => used.id === item.id) && Object.values(doc.nodes).some((node) => visibleIds.has(node.id) && node.responsible === item.id));
      const legend = document.createElement("div");
      legend.className = "print-responsible-legend";
      const legendTitle = document.createElement("div");
      legendTitle.className = "print-responsible-title";
      legendTitle.textContent = t("print.responsibles");
      legend.append(legendTitle);
      for (const item of pageResponsibles) {
        const row = document.createElement("div");
        row.className = "print-responsible-item";
        const badge = document.createElement("span");
        badge.className = `print-responsible-badge ${item.showNumber ? "has-number" : "icon-only"}`;
        const iconName = item.kind === "human" ? "user" : "bot";
        const icon = document.createElementNS(SVG_NS, "svg");
        icon.setAttribute("viewBox", `0 0 ${ICONS[iconName].vb} ${ICONS[iconName].vb}`);
        for (const d of ICONS[iconName].paths) {
          const path = document.createElementNS(SVG_NS, "path");
          path.setAttribute("d", d);
          icon.append(path);
        }
        badge.append(icon);
        if (item.showNumber) {
          const number = document.createElement("b");
          number.textContent = String(item.number);
          badge.append(number);
        }
        const dash = document.createElement("span");
        dash.className = "print-responsible-dash";
        dash.textContent = "-";
        const name = document.createElement("span");
        name.textContent = item.name || (item.kind === "human" ? t("props.responsible.human") : t("props.responsible.robot"));
        row.append(badge, dash, name);
        legend.append(row);
      }
      section.append(legend);
    }
    printRoot.append(section);
  }
  return { pageWidthMm: paperWidthMm, pageHeightMm: paperHeightMm, count: pages.length };
}

export function setupIO({ getState, actions, inter, toast }) {
  const fileInput = document.getElementById("fileImport");

  document.getElementById("btnImport").addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const doc = deserialize(String(reader.result));
        actions.replaceDoc(doc);
        toast(t("toast.loaded", { title: doc.title || t("toast.untitled") }));
      } catch (err) {
        toast(t("toast.importFailed", { error: err.message }));
      }
    };
    reader.onerror = () => toast(t("toast.readFailed"));
    reader.readAsText(file);
  });

  /* ---------- экспорт: JSON / SVG / PNG и буфер обмена ---------- */

  const exportDialog = document.getElementById("exportDialog");
  const exportFormat = document.getElementById("exportFormat");
  const exportScale = document.getElementById("exportScale");
  const exportBg = document.getElementById("exportBg");
  const exportScaleField = document.getElementById("exportScaleField");
  const exportBgField = document.getElementById("exportBgField");

  function exportFileName() {
    const { doc } = getState();
    return (doc.title || "bs-creator").replace(/[^\wа-яА-ЯёЁ -]+/g, "").trim() || "bs-creator";
  }

  function syncExportFields() {
    const format = exportFormat.value;
    exportScaleField.hidden = format !== "png";
    exportBgField.hidden = format === "json";
  }

  document.getElementById("btnExport").addEventListener("click", () => {
    syncExportFields();
    exportDialog.showModal();
  });
  exportFormat.addEventListener("change", syncExportFields);
  document.getElementById("exportCancel").addEventListener("click", () => exportDialog.close());

  document.getElementById("exportConfirm").addEventListener("click", async () => {
    const format = exportFormat.value;
    const { doc, layout } = getState();
    const name = exportFileName();
    try {
      if (format === "json") {
        downloadBlob(new Blob([serialize(doc)], { type: "application/json" }), `${name}.json`);
        toast(t("toast.exportedJson"));
      } else {
        const background = exportBg.value;
        // Фон рисует сам SVG; canvas PNG не перекрашивает поверх.
        const { svgString } = buildSceneSvg(document.getElementById("canvas"), layout, { background });
        if (format === "svg") {
          downloadBlob(new Blob([svgString], { type: "image/svg+xml;charset=utf-8" }), `${name}.svg`);
          toast(t("toast.exportedSvg"));
        } else {
          const scale = Number(exportScale.value) || 2;
          const png = await svgToPngBlob(svgString, { scale, background: "transparent" });
          downloadBlob(png, `${name}.png`);
          toast(t("toast.exportedPng"));
        }
      }
      exportDialog.close();
    } catch (err) {
      toast(t("toast.imageFailed", { error: err.message }));
    }
  });

  document.getElementById("exportCopy").addEventListener("click", async () => {
    try {
      const { layout } = getState();
      const { svgString } = buildSceneSvg(document.getElementById("canvas"), layout, { background: exportBg.value });
      const png = await svgToPngBlob(svgString, { scale: 2, background: "transparent" });
      await copyPngToClipboard(png);
      toast(t("toast.copied"));
    } catch (err) {
      toast(t("toast.copyFailed", { error: err.message }));
    }
  });

  const printDialog = document.getElementById("printDialog");
  const printRoot = document.getElementById("printDocument");
  const paperSelect = document.getElementById("printPaper");
  const orientationSelect = document.getElementById("printOrientation");

  document.getElementById("btnPrint").addEventListener("click", () => printDialog.showModal());
  document.getElementById("printCancel").addEventListener("click", () => printDialog.close());
  document.getElementById("printConfirm").addEventListener("click", () => {
    const sizes = { A4: [210, 297], A3: [297, 420], A5: [148, 210], Letter: [216, 279] };
    let [paperWidthMm, paperHeightMm] = sizes[paperSelect.value] || sizes.A4;
    if (orientationSelect.value === "landscape") [paperWidthMm, paperHeightMm] = [paperHeightMm, paperWidthMm];

    const pageStyle = document.createElement("style");
    pageStyle.id = "activePrintPageStyle";
    pageStyle.textContent = `@page { size: ${paperWidthMm}mm ${paperHeightMm}mm; margin: ${PRINT_MARGIN_MM}mm; }`;
    document.head.append(pageStyle);

    try {
      const { doc, layout } = getState();
      buildPrintPages({ doc, layout, paperWidthMm, paperHeightMm, printRoot });
      printDialog.close();
      printRoot.hidden = false;
      let cleanupTimer = null;
      const cleanup = () => {
        clearTimeout(cleanupTimer);
        window.removeEventListener("afterprint", cleanup);
        printRoot.hidden = true;
        printRoot.textContent = "";
        pageStyle.remove();
      };
      window.addEventListener("afterprint", cleanup, { once: true });
      cleanupTimer = setTimeout(cleanup, 15000);
      window.print();
    } catch (error) {
      pageStyle.remove();
      printRoot.hidden = true;
      printRoot.textContent = "";
      toast(t("toast.printFailed", { error: error.message }));
    }
  });
}
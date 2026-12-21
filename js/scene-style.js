// scene-style.js — стили сцены для автономных SVG (печать и экспорт).
// Копия визуальных правил холста из css/main.css, встроенная в SVG, чтобы
// печатные страницы и экспортированные файлы не зависели от внешнего CSS.

export const SCENE_STYLE = `
  .node-shape { fill: #fff; stroke: #60758d; stroke-width: 1.7; }
  .node-start .node-shape, .node-end .node-shape, .node-condition .node-shape { fill: #eff6ff; stroke: #4a86c5; }
  .node-universal .node-shape { fill: #f7fbff; }
  .node-parallel .node-shape { fill: #f3f8ff; }
  .node-detail { stroke: #8095ad; }
  .node-title { fill: #20344a; font: 600 14px system-ui, sans-serif; }
  .node-text { fill: #42566c; font: 12.5px system-ui, sans-serif; }
  .node-caption { fill: #344a62; font: 500 14px system-ui, sans-serif; }
  .group-rect { fill: rgba(40, 120, 208, .035); stroke: #819ab5; stroke-width: 1.7; stroke-dasharray: 10 8; }
  .group-title { fill: #111; font: 15px system-ui, sans-serif; }
  .edge-line { fill: none; stroke: #71859b; stroke-width: 1.8; }
  .edge-label { fill: #111; font: 12.5px system-ui, sans-serif; }
`;
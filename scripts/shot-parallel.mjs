// Скриншоты схемы с параллельным блоком — для проверки отрисовки веток и стрелок.
// Запуск: PLAYWRIGHT_BROWSERS_PATH=$PWD/.browsers node scripts/shot-parallel.mjs

import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

mkdirSync(".tmp-shots", { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));
page.on("console", (m) => {
  if (m.type() === "error") console.log("CONSOLE ERROR:", m.text());
});

await page.goto("http://127.0.0.1:8080", { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector(".layer-nodes .node");

// Схема как в референсе: параллельный блок на 3 ветки;
// ветки: универсальный, универсальный, «Конец ветки»; далее общий «Конец».
await page.evaluate(() => {
  const bs = window.bsCreator;
  const d = bs.doc();
  const [start, end] = d.chain;
  const p = bs.model.insertOnEdge(d, start, end, "parallel");
  bs.model.setProp(d, p, { branches: 3, title: "Параллельно" });
  const a = bs.model.insertInBranch(d, p, 0, "universal");
  bs.model.setProp(d, a, { title: "Ветка А", description: "Действие A" });
  const b = bs.model.insertInBranch(d, p, 1, "universal");
  bs.model.setProp(d, b, { title: "Ветка Б", description: "Действие Б" });
  const c = bs.model.insertInBranch(d, p, 2, "end"); // конец ветки — круг без выхода
  // общий конец: добавим элемент в цепочку после параллельного блока? end уже в цепочке.
  bs.actions.render();
  bs.fit();
});
await page.waitForTimeout(200);
await page.screenshot({ path: ".tmp-shots/p1-reference-like.png" });

// Пустые ветки (как в 05-full): параллельный блок с 3 пустыми ветками.
await page.evaluate(() => {
  const bs = window.bsCreator;
  const d = bs.doc();
  const p = Object.values(d.nodes).find((n) => n.type === "parallel");
  p.branchItems = [[], [], []];
  bs.actions.render();
  bs.fit();
});
await page.waitForTimeout(200);
await page.screenshot({ path: ".tmp-shots/p2-empty-branches.png" });

await browser.close();
console.log("parallel shots done");
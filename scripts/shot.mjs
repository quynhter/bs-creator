// Скрипт визUAL-проверки: открывает страницу в headless Chromium и делает скриншоты.
// Запуск: PLAYWRIGHT_BROWSERS_PATH=$PWD/.browsers node scripts/shot.mjs

import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

mkdirSync(".tmp-shots", { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));
page.on("console", (m) => {
  if (m.type() === "error") console.log("CONSOLE ERROR:", m.text());
});

await page.goto("http://127.0.0.1:8080", { waitUntil: "networkidle" });
await page.waitForSelector(".layer-nodes .node");
await page.screenshot({ path: ".tmp-shots/01-initial.png" });

// Свойства элемента: клик по кругу «Начало».
await page.click(".layer-nodes .node circle");
await page.waitForTimeout(150);
await page.screenshot({ path: ".tmp-shots/02-props.png" });
await page.keyboard.press("Escape");

// Наведение на стрелку — появляется «+».
const hit = page.locator(".edge-hit").first();
const bb = await hit.boundingBox();
await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
await page.waitForTimeout(150);
await page.screenshot({ path: ".tmp-shots/03-hover-plus.png" });

// Клик по «+» — меню добавления.
await page.click(".add-btn");
await page.waitForTimeout(150);
await page.screenshot({ path: ".tmp-shots/04-add-menu.png" });
await page.keyboard.press("Escape");

// Соберём содержательную схему через dev-хук.
await page.evaluate(() => {
  const bs = window.bsCreator;
  const d = bs.doc();
  const [start, end] = d.chain;
  const u = bs.model.insertOnEdge(d, start, end, "universal");
  bs.model.setProp(d, u, {
    title: "Подготовка данных",
    description: "Собрать и очистить набор данных",
    icon: "wrench",
    responsible: "human",
  });
  const c = bs.model.insertOnEdge(d, u, end, "condition");
  bs.model.setProp(d, c, {
    condition: "Данные достаточны?",
    trueLabel: "Да",
    falseLabel: "Нет",
    falseTarget: start,
  });
  const l = bs.model.insertOnEdge(d, c, end, "loop");
  bs.model.setProp(d, l, { title: "Обучение модели", description: "Шаг итерации", loopLabel: "эпоха" });
  const p = bs.model.insertOnEdge(d, l, end, "parallel");
  bs.model.setProp(d, p, { branches: 3 });
  const s = bs.model.insertOnEdge(d, p, end, "separator");
  bs.model.setProp(d, s, { title: "Этап 2: проверка" });
  bs.model.insertOnEdge(d, s, end, "group");
  bs.actions.render();
  bs.fit();
});
await page.waitForTimeout(200);
await page.screenshot({ path: ".tmp-shots/05-full.png" });

await browser.close();
console.log("shots done");
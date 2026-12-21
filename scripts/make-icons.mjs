// Генерация PNG-иконок для манифеста PWA из SVG через headless Chromium.
// Запуск: PLAYWRIGHT_BROWSERS_PATH=$PWD/.browsers node scripts/make-icons.mjs

import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#2878d0"/>
  <circle cx="256" cy="118" r="50" fill="#fff"/>
  <path d="M256 168v52" stroke="#fff" stroke-width="18" stroke-linecap="round"/>
  <rect x="152" y="220" width="208" height="86" rx="18" fill="#fff"/>
  <path d="M256 306v52" stroke="#fff" stroke-width="18" stroke-linecap="round"/>
  <circle cx="256" cy="392" r="34" fill="none" stroke="#fff" stroke-width="18"/>
</svg>`;

mkdirSync("icons", { recursive: true });

const browser = await chromium.launch({ headless: true });
try {
  for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const dataUri = `data:image/svg+xml;base64,${Buffer.from(ICON_SVG).toString("base64")}`;
    await page.setContent(
      `<body style="margin:0"><img id="icon" src="${dataUri}" width="${size}" height="${size}" style="display:block;width:${size}px;height:${size}px"></body>`
    );
    await page.waitForFunction(() => {
      const img = document.getElementById("icon");
      return img && img.complete && img.naturalWidth > 0;
    });
    const buffer = await page.locator("#icon").screenshot();
    writeFileSync(`icons/icon-${size}.png`, buffer);
    console.log(`icons/icon-${size}.png written (${buffer.length} bytes)`);
    await page.close();
  }
} finally {
  await browser.close();
}
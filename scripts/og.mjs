// The picture a shared link shows (og:image): node scripts/og.mjs → public/og.png (1200×630).
// Drawn in the site's own fonts and colours; run it again when the look or the headline changes.
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// Fonts inline: a page drawn from a string may not fetch files.
const face = (family, file, style = "normal") =>
  `@font-face { font-family: "${family}"; font-style: ${style}; font-weight: 300 700;
    src: url(data:font/woff2;base64,${readFileSync(`${root}public/fonts/${file}`).toString("base64")}) format("woff2"); }`;
const fonts = [
  face("Space Grotesk", "SpaceGrotesk-normal-latin.woff2"),
  face("STIX Two Text", "STIXTwoText-normal-latin.woff2"),
  face("STIX Two Text", "STIXTwoText-italic-latin.woff2", "italic"),
].join("\n");

const html = `<!doctype html><html><head><style>
${fonts}
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; background: #f6f4ef; color: #1d1b26; font-family: "Space Grotesk", sans-serif;
  padding: 64px 80px; display: flex; flex-direction: column; }
.logo { font-weight: 700; font-size: 38px; }
.logo span, .feel, .moved { color: #5b3df5; }
h1 { font-size: 92px; line-height: 1.05; margin-top: 52px; font-weight: 700; }
.feel { font-family: "STIX Two Text", serif; font-style: italic; font-weight: 400; }
p { font-size: 30px; color: #5d5a6b; margin-top: 18px; }
.math { font-family: "STIX Two Text", serif; font-size: 60px; margin-top: auto; display: flex; align-items: center; gap: 36px; }
.math .x { font-style: italic; }
.arrow { font-family: "Space Grotesk", sans-serif; font-size: 48px; color: #5d5a6b; }
</style></head><body>
<div class="logo">DragDropMath<span>.</span></div>
<h1>Algebra you can <span class="feel">feel</span>.</h1>
<p>Drag any part of an equation. It only moves the ways the maths allows.</p>
<div class="math">
  <span><span class="x">x</span> + <span class="moved">3</span> = 10</span>
  <span class="arrow">→</span>
  <span><span class="x">x</span> = 10 − <span class="moved">3</span></span>
</div>
</body></html>`;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${root}public/og.png` });
await browser.close();
console.log("wrote public/og.png");

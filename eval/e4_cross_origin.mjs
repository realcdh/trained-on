// E4: a page on a second origin calls Trained On's bridge in a real browser.
// Serve the site on one port and examples/model-shortlist on another, then:
//   CHROME=<chrome binary> node eval/e4_cross_origin.mjs <shortlist url> <bridge url> <out.json> [screenshot.png]
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const [pageUrl, bridgeUrl, outPath, shot] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const t0 = Date.now();
await page.goto(`${pageUrl}?bridge=${encodeURIComponent(bridgeUrl)}`);
await page.waitForFunction(() => window.__shortlist?.done === true, null, { timeout: 300000 });
const out = await page.evaluate(() => window.__shortlist);
out.seconds = Math.round((Date.now() - t0) / 1000);
out.console_errors = errors;
if (shot) await page.screenshot({ path: shot, fullPage: true });
writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ origin: out.page_origin, bridge: out.bridge, catalog: out.catalog, answered: out.results.filter((r) => r.ok).length, of: out.results.length, seconds: out.seconds, verdicts: out.results.map((r) => r.verdict || r.error) }));
await browser.close();

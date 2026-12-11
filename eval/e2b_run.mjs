// E2: does the prose-reading assistant find ancestors that the hub's tags miss?
// NOT RUN YET. Needs an OpenAI-compatible server at http://127.0.0.1:8090/v1 (start it yourself),
// the site served locally, and the playwright npm package (proto/trained-on/_dev has it).
//
//   node serve_site.mjs proto/trained-on --port 8093        # agentify-website skill script
//   MODEL=<name served at :8090> CHROME=<chrome path> node e2_run.mjs [--limit N]
//
// For each case in e2_cases.json it opens the page, points the assistant at the local provider,
// asks: "Trace <id> for a closed-source commercial product and check its card for ancestors the
// tags miss", waits for the turn to end, reads the page state (App.page.getState via the page's
// own export), and counts lineage nodes whose evidence.type is "card".
// Baselines: card-only = 0 ancestors from tags, tags-only = the deterministic walk (no assistant).
// Score per case: truth ids found / truth ids; plus wrong additions (card nodes not in truth).
import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";

const SITE = process.env.SITE || "http://127.0.0.1:8093/";
const BASE_URL = process.env.PROVIDER_URL || "http://127.0.0.1:8090/v1";
const MODEL = process.env.MODEL;
const LIMIT = Number(process.argv.includes("--limit") ? process.argv[process.argv.indexOf("--limit") + 1] : 1000);
const TURN_TIMEOUT_MS = 240000;
if (!MODEL) { console.error("Set MODEL to the model name your server serves."); process.exit(2); }

// E2b (2026-12-12): pre-registered random sample; truth = every ancestor the blind labeller found in the card (e2b_labels.json, sha256 fixed before this run).
const cases = JSON.parse(await readFile(new URL("./e2b_labels.json", import.meta.url), "utf8")).cases.slice(0, LIMIT).map((c) => ({ id: c.id, truth: c.ancestors.map((a) => ({ id: a.id })) }));
const browser = await chromium.launch({ executablePath: process.env.CHROME });
console.log("cases", cases.length, "model", MODEL);
const results = [];

async function pageState(page) {
  // The page object is a module export; import it from the same URL the page uses.
  return page.evaluate(async () => (await import("./app.js")).App.page.getState());
}

for (const c of cases) {
  const context = await browser.newContext();
  // Provider setup applied to this tab only (runtime byok.js sessionStorage items), before the page loads.
  await context.addInitScript(([router, model]) => {
    sessionStorage.setItem("nsweb-byok-tab-key", "local");
    sessionStorage.setItem("nsweb-byok-router", router);
    sessionStorage.setItem("nsweb-byok-model", model);
  }, [BASE_URL, MODEL]);
  const page = await context.newPage();
  const record = { id: c.id, truth: c.truth.map((t) => t.id), assistantAdded: [], error: null };
  try {
    await page.goto(SITE);
    // Tags-only baseline: the page's own deterministic trace, no assistant.
    await page.evaluate(async (id) => (await import("./app.js")).App.page.trace(id, "closed"), c.id);
    const tags = await pageState(page);
    record.tagsOnly = tags.nodes.filter((n) => n.depth > 0).map((n) => n.id);
    record.cardOnly = [];
    await page.getByPlaceholder(/type a request/i).fill(`Trace ${c.id} for a closed-source commercial product, read its card, and add any parent or dataset that only the card names.`);
    await page.getByRole("button", { name: /^send$/i }).click();
    const t0 = Date.now();
    await page.waitForSelector(".ns-status.busy", { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => { const busy = !!document.querySelector(".ns-status.busy"); const now = Date.now(); if (busy) { window.__idleSince = 0; return false; } window.__idleSince = window.__idleSince || now; return now - window.__idleSince > 6000; }, null, { timeout: TURN_TIMEOUT_MS, polling: 500 }).catch(() => { record.error = "turn timeout"; });
    record.seconds = Math.round((Date.now() - t0) / 1000);
    await page.waitForTimeout(1500);
    
    record.turns = 1;
    let mid = await pageState(page);
    if (!mid.nodes.some((n) => n.evidence && n.evidence.type === "card")) {
      await page.getByPlaceholder(/type a request/i).fill("Yes, add them.");
      await page.getByRole("button", { name: /^send$/i }).click();
      record.turns = 2;
      await page.waitForSelector(".ns-status.busy", { timeout: 15000 }).catch(() => {});
      await page.waitForFunction(() => { const busy = !!document.querySelector(".ns-status.busy"); const now = Date.now(); if (busy) { window.__idleSince = 0; return false; } window.__idleSince = window.__idleSince || now; return now - window.__idleSince > 6000; }, null, { timeout: TURN_TIMEOUT_MS, polling: 500 }).catch(() => { record.error = "turn 2 timeout"; });
      record.seconds = Math.round((Date.now() - t0) / 1000);
    }
    const after = await pageState(page);
    record.replies = (await page.locator(".ns-msg").allInnerTexts()).slice(1).map((s) => s.slice(0, 900));
    record.cardEvidence = after.nodes.filter((n) => n.evidence && n.evidence.type === "card").map((n) => ({ id: n.id, quote: n.evidence.quote }));
    record.assistantAdded = after.nodes.filter((n) => n.evidence && n.evidence.type === "card").map((n) => n.id);
  } catch (error) {
    record.error = String(error.message || error).slice(0, 300);
  }
  const truth = new Set(record.truth.map((t) => t.toLowerCase()));
  const found = record.assistantAdded.filter((id) => truth.has(id.toLowerCase()));
  record.recall = record.truth.length ? found.length / record.truth.length : null;
  record.wrongAdditions = record.assistantAdded.filter((id) => !truth.has(id.toLowerCase()));
  record.proseOnlyTruth = record.truth.filter((t) => !record.tagsOnly.some((x) => x.toLowerCase() === t.toLowerCase()));
  record.proseOnlyFound = record.proseOnlyTruth.filter((t) => record.assistantAdded.some((x) => x.toLowerCase() === t.toLowerCase()));
  record.tagsOnlyRecall = record.truth.filter((t) => record.tagsOnly.some((x) => x.toLowerCase() === t.toLowerCase())).length / (record.truth.length || 1);
  results.push(record);
  console.log(c.id, "recall", record.recall, "wrong", record.wrongAdditions.length, record.error || "");
  await context.close();
}
await browser.close();
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const summary = {
  model: MODEL, provider: BASE_URL, cases: results.length,
  meanRecallAssistant: mean(results.map((r) => r.recall ?? 0)),
  meanRecallTagsOnly: mean(results.map((r) => r.tagsOnlyRecall)),
  meanRecallCardOnly: 0,
  totalWrongAdditions: results.reduce((a, r) => a + r.wrongAdditions.length, 0),
  errors: results.filter((r) => r.error).length,
  proseOnlyTruthTotal: results.reduce((a, r) => a + r.proseOnlyTruth.length, 0),
  proseOnlyFound: results.reduce((a, r) => a + r.proseOnlyFound.length, 0),
  casesWithWrongAddition: results.filter((r) => r.wrongAdditions.length).length,
  twoTurnCases: results.filter((r) => r.turns === 2).length,
};
await writeFile(new URL("./e2b_results.json", import.meta.url), JSON.stringify({ summary, results }, null, 2));
console.log(summary);

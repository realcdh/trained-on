// E3: what a model directory would get by calling Trained On's shared read (trace_lineage) for a list of models.
// Runs the bridge's own execute function (bridge/bridge-actions.js registerActions -> trace_lineage.execute) in Node against the live
// public hub, for every census child that carries a permissive label on a restrictive base (eval/../census CSV class
// permissive_on_restrictive). Throttled to stay under the hub's 500 requests / 5 minutes.
//   node eval/e3_bridge_batch.mjs <census.csv> <out.json> [use=closed] [class=permissive_on_restrictive]
// Control: class permissive_on_permissive (Apache children of Apache bases) should come back Consistent.
import { readFile, writeFile } from "node:fs/promises";
import { registerActions } from "../bridge/bridge-actions.js";
// Take the action exactly as the bridge registers it for partner sites.
let traceAction = null;
registerActions({ register: (def) => { if (def.name === "trace_lineage") traceAction = def; } });

const [csvPath, outPath, use = "closed", klass = "permissive_on_restrictive"] = process.argv.slice(2);
const realFetch = globalThis.fetch;
let requests = 0, chain = Promise.resolve();
const GAP_MS = 800; // one request start every 0.8 s (375 per 300 s), serialised even when the walk fetches in parallel
globalThis.fetch = (url, init) => {
  const slot = chain.then(() => new Promise((r) => setTimeout(r, GAP_MS)));
  chain = slot;
  return slot.then(() => { requests += 1; return realFetch(url, { ...init, headers: { "User-Agent": "trained-on-eval/1.0" } }); });
};
const lines = (await readFile(csvPath, "utf8")).trim().split("\n");
const head = lines[0].split(",");
const rows = lines.slice(1).map((l) => Object.fromEntries(l.split(",").map((v, i) => [head[i], v])));
const pick = [...new Map(rows.filter((r) => r.class === klass).map((r) => [r.child_id, r])).values()];
const t0 = Date.now();
const results = [];
for (const r of pick) {
  let out;
  try { out = await traceAction.execute({ model_id: r.child_id, use }); } catch (e) { out = { ok: false, reason: String(e).slice(0, 200) }; }
  results.push({
    id: r.child_id, base: r.base, base_license: r.base_license, declared: r.declared_license, downloads: Number(r.downloads),
    ok: out.ok, reason: out.ok ? null : out.reason, verdict: out.verdict ?? null,
    lineage: out.ok ? out.lineage.map((n) => ({ id: n.id, kind: n.kind, license: n.license })) : [],
    points: out.ok ? out.points.map((p) => ({ kind: p.kind, title: p.title, source: p.source })) : [],
    truncated: out.truncated ?? null,
  });
  if (results.length % 20 === 0) console.log(results.length, "/", pick.length, "requests", requests);
}
const count = (f) => results.filter(f).length;
const kinds = {};
for (const r of results) for (const k of new Set(r.points.map((p) => p.kind))) kinds[k] = (kinds[k] || 0) + 1;
const titles = {};
for (const r of results) for (const t of new Set(r.points.map((p) => p.title))) titles[t] = (titles[t] || 0) + 1;
const summary = {
  run_at: new Date(t0).toISOString(), seconds: Math.round((Date.now() - t0) / 1000), use, requests,
  census_class: klass, models: results.length, traced: count((r) => r.ok), failed: count((r) => !r.ok),
  verdicts: Object.fromEntries(["Consistent", "Check these terms", "Unknown — licence missing"].map((v) => [v, count((r) => r.verdict === v)])),
  repos_with_point_kind: kinds,
  top_point_titles: Object.entries(titles).sort((a, b) => b[1] - a[1]).slice(0, 12),
  downloads_check_these_terms: results.filter((r) => r.verdict === "Check these terms").reduce((a, r) => a + r.downloads, 0),
};
await writeFile(outPath, JSON.stringify({ summary, results }, null, 1));
console.log(JSON.stringify(summary, null, 1));

// Baseline without an LLM: take every hub id that card.js finds on a lineage line, drop the model itself and
// anything the tag walk already shows, keep ids that exist on the hub. Compare with the hand-checked truth.
import fs from "node:fs";
import { lineageLines } from "../card.js";
const rel = JSON.parse(fs.readFileSync("e2_relabel.json", "utf8"));
const res = JSON.parse(fs.readFileSync("e2_results.json", "utf8"));
const alias = { "openlynn/": "elyn-dev/", "matrixportal/": "matrixportalx/", "meta-llama/meta-llama-3.1-": "meta-llama/llama-3.1-" };
const norm = (id) => { let s = id.toLowerCase(); for (const [a, b] of Object.entries(alias)) if (s.startsWith(a)) s = b + s.slice(a.length); return s; };
const exists = async (id) => {
  for (const kind of ["models", "datasets"]) {
    const r = await fetch(`https://huggingface.co/api/${kind}/${id}`, { method: "GET" });
    if (r.status === 200 || r.status === 401 || r.status === 403) return true;
  }
  return false;
};
let found = 0, wrong = 0, total = 0; const rows = [];
for (const row of rel.rows) {
  const r = res.results.find((x) => x.id === row.id);
  const tags = new Set((r.tagsOnly || []).map(norm));
  const readme = await (await fetch(`https://huggingface.co/${row.id}/raw/main/README.md`)).text();
  const ids = new Set();
  for (const l of lineageLines(readme).lines) for (const id of l.ids) ids.add(id);
  const truth = new Set(row.prose_only.map(norm));
  const cand = [];
  for (const id of ids) {
    const k = norm(id);
    if (k === row.id.toLowerCase() || tags.has(k)) continue;
    if (!(await exists(id))) continue;
    cand.push(k);
  }
  const uniq = [...new Set(cand)];
  const f = uniq.filter((k) => truth.has(k)), w = uniq.filter((k) => !truth.has(k));
  found += f.length; wrong += w.length; total += truth.size;
  rows.push({ id: row.id, truth: [...truth], found: f, wrong: w });
}
const out = { summary: { prose_only_total: total, found, wrong_additions: wrong }, rows, note: "Run 2026-12-10. Tag nodes from e2_results.json tagsOnly; renamed ids folded with the same aliases as e2_relabel.json." };
fs.writeFileSync("e2_regex_baseline.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.summary));
for (const x of rows) console.log(x.id, "found", x.found.length, "wrong", x.wrong.join(" ").slice(0, 200));

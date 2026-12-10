// Renders the census tables from census/e1_census.csv and e1_candidates.csv. The headline numbers
// are in the page's HTML, so they stay when the data does not load.
import { h } from "./dom.js";

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') { quoted = false; } else { cell += c; }
    } else if (c === '"') { quoted = true; } else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else if (c !== "\r") { cell += c; }
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i]])));
}

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) { throw new Error(`${path}: HTTP ${response.status}`); }
  return parseCsv(await response.text());
}

function fill(id, head, rows) {
  const table = document.getElementById(id);
  const thead = table.querySelector("thead");
  const tbody = table.querySelector("tbody");
  thead.replaceChildren(h("tr", {}, head.map((t) => h("th", { scope: "col", text: t }))));
  tbody.replaceChildren(...rows.map((r) => h("tr", {}, r.map((v) => h("td", { text: String(v) })))));
}

try {
  const census = await load("census/e1_census.csv");
  const classes = ["same_family", "permissive_on_restrictive", "permissive_on_permissive", "nc", "other_label", "missing"];
  const bases = [...new Set(census.map((r) => r.base))];
  const head = ["Base model", "Its licence", "Children", "Same family", "Permissive label", "Non-commercial", "Other label", "No licence"];
  const table = document.getElementById("per-base");
  table.querySelector("thead").replaceChildren(h("tr", {}, head.map((t) => h("th", { scope: "col", text: t }))));
  table.querySelector("tbody").replaceChildren(...bases.map((b) => {
    const rows = census.filter((r) => r.base === b);
    const n = (c) => rows.filter((r) => r.class === c).length;
    const permissive = n("permissive_on_restrictive") + n("permissive_on_permissive");
    const share = Math.round((100 * permissive) / rows.length);
    const flagged = n("permissive_on_restrictive") > 0;
    return h("tr", {},
      h("th", { scope: "row", title: b, text: b.split("/").pop() }),
      h("td", { text: rows[0].base_license }),
      h("td", { class: "num", text: String(rows.length) }),
      h("td", { class: "num", text: String(n("same_family")) }),
      h("td", { class: "num" },
        h("span", { class: `share-bar${flagged ? " flagged" : ""}`, style: `--w:${share}%`, "aria-hidden": "true" }),
        h("span", { text: `${permissive} (${share}%)` })),
      h("td", { class: "num", text: String(n("nc")) }),
      h("td", { class: "num", text: String(n("other_label")) }),
      h("td", { class: "num", text: String(n("missing")) }));
  }));
} catch (error) {
  document.getElementById("per-base").querySelector("tbody").replaceChildren(h("tr", {}, h("td", { text: `Could not load the census data (${error.message}). The headline above still holds.` })));
}
try {
  const cands = await load("census/e1_candidates.csv");
  fill("candidates", ["Child repo", "Base model", "Downloads", "Label"], cands.map((r) => [r.child_id, r.base.split("/").pop(), Number(r.downloads).toLocaleString("en-US"), r.declared_license]));
} catch (error) {
  document.getElementById("candidates").querySelector("tbody").replaceChildren(h("tr", {}, h("td", { text: `Could not load (${error.message}).` })));
}

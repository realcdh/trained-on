// Rendering for the page: the lineage tree, the verdict panel and the licence table.
// Everything is built with createElement and textContent, so no hub text is ever parsed as HTML.

import { h } from "./dom.js";
import { LICENSES, clauseRows, resolveLicense } from "./licenses.js";
import { KIND_LABELS, USES, groupFindings } from "./rules.js";

const RELATION_WORDS = {
  finetune: "fine-tuned from",
  adapter: "adapter on",
  merge: "merged from",
  quantized: "quantized from",
  base: "base model",
  dataset: "trained on",
  distilled: "distilled from",
  "continued-pretrain": "continued pretraining of",
};

const FIELD_LABELS = {
  commercial: "Commercial use",
  attribution: "Attribution",
  naming: "Naming",
  shareAlike: "Share-alike",
  useRestrictions: "Use restrictions",
  mauThreshold: "User threshold",
  redistributionNotice: "Redistribution",
  outputsToTrainModels: "Training on outputs",
};

const VERDICT_CLASS = {
  Consistent: "verdict-consistent",
  "Check these terms": "verdict-check",
  "Unknown — licence missing": "verdict-unknown",
};
const VERDICT_MARK = {
  Consistent: "✓",
  "Check these terms": "!",
  "Unknown — licence missing": "?",
};

function link(href, text, cls) {
  return h("a", { href, target: "_blank", rel: "noopener noreferrer", class: cls, text });
}

function licenceBadge(node) {
  if (!node.readable) {
    return h("span", { class: "badge badge-warn", text: "not readable" });
  }
  if (!node.license) {
    return h("span", { class: "badge badge-warn", text: "no licence declared" });
  }
  const res = resolveLicense(node.licenseDeclared ?? node.license, node.licenseName, node.licenseLink);
  const label = res.id === "other" && node.licenseName ? `other (${node.licenseName})` : res.id;
  return h("span", { class: "badge badge-licence", title: "Declared by the uploader, not checked", text: label });
}

function evidenceLine(node) {
  const ev = node.evidence || { type: "root" };
  if (ev.type === "tag") {
    return h("span", { class: "evidence" }, "evidence: tag ", h("code", { text: ev.text }));
  }
  if (ev.type === "card") {
    return h("span", { class: "evidence" }, "evidence: card prose ", h("q", { text: ev.quote }));
  }
  return null;
}

/** Render the empty, loading and error states into the status line. */
export function renderStatus(state) {
  const status = document.getElementById("trace-status");
  const button = document.getElementById("trace-button");
  button.disabled = state.status === "loading";
  const labels = {
    idle: "",
    loading: `Reading the hub… ${state.progress || 0} repos so far.`,
    ready: "",
    error: state.error || "Something went wrong.",
  };
  status.textContent = labels[state.status] || "";
  status.setAttribute("data-state", state.status);
  status.setAttribute("role", state.status === "error" ? "alert" : "status");
}

/** Render the lineage tree. */
export function renderLineage(state, ui) {
  const box = document.getElementById("lineage");
  box.setAttribute("aria-busy", state.status === "loading" ? "true" : "false");
  if (state.status === "idle") {
    box.replaceChildren(h("p", { class: "empty" },
      "Nothing traced yet. Paste a model id above, or try one of the examples. The trace runs in your browser and needs no key."));
    return;
  }
  if (state.status === "loading" && !state.nodes.length) {
    box.replaceChildren(h("p", { class: "empty", text: "Reading the model's hub record and its tags…" }));
    return;
  }
  if (state.status === "error") {
    box.replaceChildren(h("div", { class: "error-box" },
      h("p", { text: state.error }),
      h("button", { type: "button", "data-act": "retry", class: "secondary", text: "Try again" })));
    return;
  }
  const children = new Map();
  for (const node of state.nodes) {
    const key = node.from ?? "";
    if (!children.has(key)) {
      children.set(key, []);
    }
    children.get(key).push(node);
  }
  const root = state.nodes[0];
  const tree = h("ul", { class: "tree", "aria-label": `Ancestors of ${root.id}` }, renderNode(root, children, state, ui));
  const parts = [tree];
  if (state.truncated) {
    const why = [];
    if (state.truncated.skippedNodes) {
      why.push(`${state.truncated.skippedNodes} repos were left out to stay within ${state.truncated.maxNodes} nodes`);
    }
    if (state.truncated.depthLimit) {
      why.push(`some repos at depth ${state.truncated.maxDepth} name further ancestors that were not followed`);
    }
    parts.push(h("p", { class: "note", text: `The walk was cut short: ${why.join("; ")}.` }));
  }
  box.replaceChildren(...parts.filter(Boolean));
}

function renderNode(node, children, state, ui) {
  const kids = children.get(node.id) || [];
  const relation = node.relation ? RELATION_WORDS[node.relation] || node.relation : null;
  const head = h("div", { class: "node-head" },
    h("span", { class: `badge badge-${node.kind}`, text: node.kind }),
    link(node.url, node.id, "node-id"),
    relation ? h("span", { class: "relation", text: relation }) : h("span", { class: "relation", text: "your model" }));
  const meta = h("div", { class: "node-meta" },
    licenceBadge(node),
    node.gated ? h("span", { class: "badge badge-warn", text: "gated" }) : null,
    node.alsoFrom && node.alsoFrom.length
      ? h("span", { class: "also", text: `also named by ${node.alsoFrom.join(", ")}` }) : null,
    evidenceLine(node));
  const reason = !node.readable ? h("p", { class: "node-reason", text: node.reason }) : null;
  const actions = h("div", { class: "node-actions" });
  if (node.readable && node.kind === "model" || (node.readable && node.kind === "dataset")) {
    actions.append(h("button", {
      type: "button", class: "secondary small", "data-act": "read-card", "data-id": node.id, "data-kind": node.kind,
      "aria-expanded": ui.panels.has(node.id) ? "true" : "false",
    }, ui.panels.has(node.id) ? "Hide card sentences" : "Read card sentences"));
  }
  if (node.addedFromCard) {
    actions.append(h("button", {
      type: "button", class: "secondary small", "data-act": "remove", "data-id": node.id,
      "aria-label": `Remove ${node.id} from the lineage`,
    }, "Remove"));
  }
  const panel = ui.panels.has(node.id) ? renderCardPanel(node, ui.panels.get(node.id)) : null;
  const sub = kids.length
    ? h("ul", { class: "tree", role: "group" }, kids.map((kid) => renderNode(kid, children, state, ui)))
    : null;
  return h("li", { class: `node node-${node.kind}`, id: `node-${node.id.replace(/[^\w-]/g, "_")}` },
    h("div", { class: "node-box" }, head, meta, reason, actions, panel), sub);
}

function renderCardPanel(node, panel) {
  if (panel.status === "loading") {
    return h("div", { class: "card-panel", role: "status", text: "Reading the card…" });
  }
  if (panel.status === "error") {
    return h("div", { class: "card-panel card-error", role: "alert", text: panel.reason });
  }
  const items = panel.lines.map((line) => h("li", {},
    h("span", { class: "line-no", text: `L${line.n}` }),
    h("span", { class: "line-text", text: line.text }),
    line.ids.length
      ? h("span", { class: "line-ids" }, line.ids.map((id) => h("span", { class: "cand" },
        h("code", { text: id }),
        h("button", {
          type: "button", class: "small", "data-act": "add", "data-child": node.id, "data-id": id, "data-kind": "model",
          "data-quote": line.text, "aria-label": `Add ${id} as a model ancestor of ${node.id}`,
        }, "+ model"),
        h("button", {
          type: "button", class: "small", "data-act": "add", "data-child": node.id, "data-id": id, "data-kind": "dataset",
          "data-quote": line.text, "aria-label": `Add ${id} as a dataset ancestor of ${node.id}`,
        }, "+ dataset")))) : null,
  ));
  return h("div", { class: "card-panel" },
    h("p", { class: "panel-intro" },
      `Lines from the card that mention training, merging or other repos (${panel.lines.length} of ${panel.totalLines}). `,
      "Add a repo only when the line says the model was built from it. The page checks that the repo exists and that the line is in the card."),
    panel.lines.length ? h("label", { class: "relation-choice" }, "A model added from this card is ",
      h("select", { "aria-label": "How an added model relates to this one" },
        ["finetune", "adapter", "merge", "distilled", "continued-pretrain", "quantized"].map((value) =>
          h("option", { value }, RELATION_WORDS[value])))) : null,
    panel.lines.length ? h("ol", { class: "card-lines" }, items) : h("p", { class: "empty", text: "No lineage sentences found in this card." }),
    panel.note ? h("p", { class: "note", text: panel.note }) : null,
    panel.message ? h("p", { class: "panel-message", role: "status", text: panel.message }) : null);
}

/** Render the verdict panel and the licence table. */
export function renderVerdict(state) {
  const box = document.getElementById("verdict");
  if (state.status !== "ready" || !state.verdict) {
    box.replaceChildren();
    return;
  }
  const v = state.verdict;
  const groups = groupFindings(v.findings);
  const counts = [];
  // Count the cards shown (grouped findings), not the raw findings behind them.
  const ONE = { conflict: "conflict", drift: "licence drift", duty: "term to meet", note: "good to know" };
  const MANY = { conflict: "conflicts", drift: "licence drifts", duty: "terms to meet", note: "good to know" };
  for (const kind of ["conflict", "drift", "duty", "note"]) {
    const n = groups.filter((g) => g.kind === kind).length;
    if (n) counts.push(`${n} ${n === 1 ? ONE[kind] : MANY[kind]}`);
  }
  const unknownText = v.unknown.length
    ? `No licence found for: ${v.unknown.join(", ")}.` : "";
  const parts = [
    h("h3", { id: "verdict-heading", text: `Verdict for: ${USES[v.use]}` }),
    h("p", { class: `verdict-word ${VERDICT_CLASS[v.verdict]}` },
      h("span", { class: "verdict-mark", "aria-hidden": "true", text: VERDICT_MARK[v.verdict] }), v.verdict),
    counts.length ? h("p", { class: "verdict-counts", text: counts.join(" · ") }) : null,
    unknownText ? h("p", { class: "note", text: unknownText }) : null,
  ];
  const list = h("ol", { class: "findings" });
  for (const group of groups) {
    list.append(h("li", { class: `finding finding-${group.kind}` },
      h("div", { class: "finding-head" },
        h("span", { class: `kind kind-${group.kind}`, text: KIND_LABELS[group.kind] }),
        h("h4", { text: group.title })),
      h("p", { text: group.text }),
      group.quote ? h("blockquote", {},
        h("p", { text: group.quote }),
        group.source ? h("footer", {}, "Source: ", link(group.source, group.licenseLabel || group.source)) : null) : null,
      !group.quote && group.source ? h("p", { class: "src" }, "Where to read: ", link(group.source, group.source)) : null,
      h("p", { class: "applies" }, "Applies to: ", group.nodes.join(", "))));
  }
  if (!groups.length) {
    list.append(h("li", { class: "finding finding-note" }, h("p", { text: "No clause in the lineage asks for more than this use already gives." })));
  }
  parts.push(list);
  parts.push(renderLicenceTable(state));
  parts.push(h("p", { class: "disclaimer", text: "Not legal advice. Licence tags on the hub are self-declared." }));
  box.replaceChildren(...parts.filter(Boolean));
}

/** The clause table for each licence that appears in the lineage. */
function renderLicenceTable(state) {
  const seen = new Map();
  for (const node of state.nodes) {
    if (!node.readable || !node.license) {
      continue;
    }
    const res = resolveLicense(node.licenseDeclared ?? node.license, node.licenseName, node.licenseLink);
    if (res.entry && !seen.has(res.id)) {
      seen.set(res.id, res.entry);
    }
  }
  const blocks = [];
  for (const entry of seen.values()) {
    if (entry.class === "unverified") {
      blocks.push(h("section", { class: "licence-block" },
        h("h5", { text: `${entry.label}` }),
        h("p", { class: "note", text: "We have not read this licence for this project, so no clause is shown. Read it at its source." })));
      continue;
    }
    const rows = clauseRows(entry).filter((row) => row.status !== "absent");
    const tbody = h("tbody");
    for (const row of rows) {
      tbody.append(h("tr", {},
        h("th", { scope: "row", text: FIELD_LABELS[row.field] || row.field }),
        h("td", { text: row.value || "" }),
        h("td", {}, row.quote ? h("q", { text: row.quote }) : h("span", { class: "muted", text: row.status === "unverified" ? "not verified" : "" }))));
    }
    blocks.push(h("section", { class: "licence-block" },
      h("h5", {}, entry.label, " — ", link(entry.sourceUrl, "source text"), ` (read ${entry.verifiedOn})`),
      h("div", { class: "table-wrap" }, h("table", {},
        h("caption", { class: "sr-only", text: `Clauses of ${entry.label}` }),
        h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Topic" }), h("th", { scope: "col", text: "What it says" }), h("th", { scope: "col", text: "Verbatim clause" }))),
        tbody))));
  }
  if (!blocks.length) {
    return null;
  }
  return h("details", { class: "licence-table" },
    h("summary", { text: `Clauses we read (${blocks.length} ${blocks.length === 1 ? "licence" : "licences"})` }),
    ...blocks,
    h("p", { class: "note", text: `Topics a licence has no clause for are left out. The table covers ${Object.values(LICENSES).filter((l) => l.class !== "unverified").length} licences we read in full; any other licence is listed as not verified.` }));
}

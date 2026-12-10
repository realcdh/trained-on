// Trained On: the page object. The page's buttons and the assistant's actions call the same
// methods, so both follow one set of rules. App.page is the one instance.
//
// Operations refuse by returning {ok: false, reason, field}; they never move focus (the page's
// own handlers do that). They throw only on unexpected failures.

import { groundQuote, lineageLines } from "./card.js";
import { HubClient, looksLikeRepoId, parseMeta, parseModelId } from "./hf.js";
import { LICENSES } from "./licenses.js";
import { USES, evaluate, groupFindings } from "./rules.js";
import { MAX_NODES, makeNode, nodeKey, walkLineage } from "./walk.js";
import { renderLineage, renderStatus, renderVerdict } from "./view.js";

const ADD_RELATIONS = {
  model: ["finetune", "adapter", "merge", "quantized", "distilled", "continued-pretrain"],
  dataset: ["dataset"],
};

const PARTNER_PAGE = "https://kevin9327.github.io/license-ledger/";

export const EXAMPLES = [
  { id: "HuggingFaceH4/zephyr-7b-beta", use: "closed", note: "Tags and cards agree" },
  { id: "Vikhrmodels/Vikhr-Llama3.1-8B-Instruct-R-21-09-24", use: "release", note: "Apache-2.0 label on a Llama 3.1 fine-tune" },
  { id: "hfl/llama-3-chinese-8b-instruct-v3", use: "closed", note: "Apache-2.0 label on a Llama 3 fine-tune" },
  { id: "unsloth/Llama-3.1-8B-Instruct", use: "release", note: "Llama label kept" },
];

function freshState() {
  return {
    version: 0,
    status: "idle",
    error: null,
    progress: 0,
    model: null,
    use: "closed",
    nodes: [],
    truncated: null,
    requests: 0,
    fetchedAt: null,
    verdict: null,
  };
}

class PageController {
  constructor() {
    this.state = freshState();
    this.hub = new HubClient();
    this.cards = new Map();
    this.ui = { panels: new Map() };
    this.seq = 0;
  }

  // ---- reads -------------------------------------------------------------------------------

  /**
   * A copy of what the page shows, as plain JSON. It leaves out the hub's raw records.
   */
  getState() {
    const s = this.state;
    return JSON.parse(JSON.stringify({
      version: s.version,
      status: s.status,
      error: s.error,
      model: s.model,
      use: s.use,
      useLabel: USES[s.use],
      uses: USES,
      truncated: s.truncated,
      requests: s.requests,
      fetchedAt: s.fetchedAt,
      nodes: s.nodes.map((n) => ({
        id: n.id, kind: n.kind, relation: n.relation, from: n.from, depth: n.depth, readable: n.readable,
        reason: n.reason, license: n.license, gated: n.gated, evidence: n.evidence, addedFromCard: Boolean(n.addedFromCard),
        url: n.url,
      })),
      verdict: s.verdict ? PageController.compactVerdict(s.verdict) : null,
      limits: { maxDepth: 4, maxNodes: MAX_NODES },
      links: { licenseLedger: PageController.partnerLink() },
    }));
  }

  /** The LicenseLedger link on the page, read from its href as the page shows it. */
  static partnerLink() {
    const element = document.getElementById("licenseledger-link");
    return (element && element.getAttribute && element.getAttribute("href")) || PARTNER_PAGE;
  }

  static compactVerdict(v) {
    // Findings that say the same thing about several repos are one line here, so the result stays
    // small enough for the model (a Llama lineage repeats each clause for every Llama ancestor).
    return {
      use: v.use,
      verdict: v.verdict,
      counts: v.counts,
      unknown: v.unknown,
      points: groupFindings(v.findings).slice(0, 30).map((g) => ({
        kind: g.kind, title: g.title, quote: g.quote, source: g.source, applies_to: g.nodes,
      })),
    };
  }

  /**
   * The verdict for one use over the current lineage. Changes nothing on the page.
   */
  checkUse(use) {
    if (!USES[use]) {
      return { ok: false, reason: `Unknown use "${use}". Use one of: ${Object.keys(USES).join(", ")}.`, field: "use" };
    }
    if (this.state.status !== "ready") {
      return { ok: false, reason: "No lineage yet. Trace a model first.", field: "use" };
    }
    return { ok: true, verdict: PageController.compactVerdict(evaluate(this.state.nodes, use)) };
  }

  /**
   * Lineage sentences from one card in the current lineage. Changes nothing on the page.
   */
  async readCard(repoId, kind) {
    const node = this.#find(repoId);
    if (this.state.status !== "ready" || !node) {
      return { ok: false, reason: `${repoId} is not in the current lineage. Trace the model first, then read cards of repos in it.`, field: "repo_id" };
    }
    if (node.kind !== kind) {
      return { ok: false, reason: `${node.id} is a ${node.kind}, not a ${kind}.`, field: "kind" };
    }
    const result = await this.hub.readme(node.kind, node.id);
    if (!result.ok) {
      return { ok: false, reason: result.reason, field: "repo_id" };
    }
    this.cards.set(nodeKey(node.kind, node.id), result.data);
    const picked = lineageLines(result.data);
    return {
      ok: true,
      repo_id: node.id,
      kind: node.kind,
      lines: picked.lines,
      chars: picked.chars,
      truncated: picked.truncated,
      totalLines: picked.totalLines,
      already_in_lineage: [...new Set(picked.lines.flatMap((l) => l.ids))].filter((id) => this.#find(id)),
      next_step: "For each repo a line says this model was trained or fine-tuned on, merged from or distilled from (including lines under a training-data heading) that is not already_in_lineage, call website_add_ancestor with that line's text as evidence_quote. Skip benchmarks, comparisons, citations and links to other versions of this model.",
      note: picked.truncated ? "Cut at 3,000 characters." : null,
    };
  }

  // ---- writes ------------------------------------------------------------------------------

  /**
   * Walk the lineage of a model and show it. Replaces any ancestors added from cards.
   */
  async trace(input, use) {
    const parsed = parseModelId(input);
    if (!parsed.ok) {
      this.#showInputError(parsed.reason);
      return { ok: false, reason: parsed.reason, field: "model_id" };
    }
    if (!USES[use]) {
      return { ok: false, reason: `Unknown use "${use}". Use one of: ${Object.keys(USES).join(", ")}.`, field: "use" };
    }
    this.#showInputError("");
    const mine = ++this.seq;
    this.hub = new HubClient();
    this.cards = new Map();
    this.ui.panels = new Map();
    this.state = { ...freshState(), status: "loading", model: parsed.id, use, version: this.state.version + 1 };
    this.#setInputs(parsed.id, use);
    this.#render();
    const walk = await walkLineage(parsed.id, {
      client: this.hub,
      onProgress: (count) => {
        if (mine === this.seq) {
          this.state.progress = count;
          renderStatus(this.state);
        }
      },
    });
    if (mine !== this.seq) {
      return { ok: false, reason: "A newer trace replaced this one." };
    }
    if (!walk.ok) {
      this.state = { ...this.state, status: "error", error: walk.reason, version: this.state.version + 1 };
      this.#render();
      return { ok: false, reason: walk.reason, field: "model_id" };
    }
    this.state = {
      ...this.state,
      status: "ready",
      nodes: walk.nodes,
      truncated: walk.truncated,
      requests: walk.requests,
      fetchedAt: new Date().toISOString(),
      version: this.state.version + 1,
      verdict: evaluate(walk.nodes, use),
    };
    this.#render();
    return { ok: true, state: this.getState() };
  }

  /**
   * Add an ancestor that a card names only in prose. Refuses unless the repo exists on the hub
   * and the quote is part of the child's card.
   */
  async addAncestor(args) {
    const { childId, ancestorId, kind, relation, evidenceQuote } = args;
    const child = this.#find(childId);
    if (this.state.status !== "ready" || !child) {
      return { ok: false, reason: `${childId} is not in the current lineage. Trace first.`, field: "child_id" };
    }
    if (child.kind !== "model") {
      return { ok: false, reason: "Only models have ancestors; a dataset is a leaf.", field: "child_id" };
    }
    if (!ADD_RELATIONS[kind]) {
      return { ok: false, reason: `kind must be "model" or "dataset".`, field: "kind" };
    }
    if (!ADD_RELATIONS[kind].includes(relation)) {
      return { ok: false, reason: `For a ${kind}, relation must be one of: ${ADD_RELATIONS[kind].join(", ")}.`, field: "relation" };
    }
    if (!looksLikeRepoId(ancestorId) || (kind === "model" && !ancestorId.includes("/"))) {
      return { ok: false, reason: `"${String(ancestorId).slice(0, 60)}" is not a hub repo id.`, field: "ancestor_id" };
    }
    if (nodeKey(kind, ancestorId) === nodeKey("model", child.id) || nodeKey(kind, ancestorId) === nodeKey(child.kind, child.id)) {
      return { ok: false, reason: "A repo cannot be its own ancestor.", field: "ancestor_id" };
    }
    if (this.state.nodes.length >= MAX_NODES) {
      return { ok: false, reason: `The lineage already has ${MAX_NODES} nodes, the limit.`, field: "ancestor_id" };
    }
    const existing = this.#find(ancestorId, kind);
    if (existing) {
      return { ok: false, reason: `${existing.id} is already in the lineage${existing.addedFromCard ? " (added from a card)" : " (from the hub's tags)"}.`, field: "ancestor_id" };
    }
    let readme = this.cards.get(nodeKey(child.kind, child.id));
    if (readme === undefined) {
      const loaded = await this.hub.readme(child.kind, child.id);
      if (!loaded.ok) {
        return { ok: false, reason: `Could not read the card of ${child.id}: ${loaded.reason}`, field: "child_id" };
      }
      readme = loaded.data;
      this.cards.set(nodeKey(child.kind, child.id), readme);
    }
    const grounded = groundQuote(readme, evidenceQuote, ancestorId);
    if (!grounded.ok) {
      return { ok: false, reason: grounded.reason, field: "evidence_quote" };
    }
    const meta = await this.hub.meta(kind, ancestorId);
    if (!meta.ok) {
      return { ok: false, reason: `${ancestorId} does not resolve on the hub: ${meta.reason}`, field: "ancestor_id" };
    }
    const canonical = this.#find(meta.data.id, kind);
    if (canonical) {
      return { ok: false, reason: `${canonical.id} is already in the lineage.`, field: "ancestor_id" };
    }
    if (this.state.status !== "ready" || !this.#find(childId)) {
      return { ok: false, reason: "The lineage changed while the repo was being checked. Try again.", field: "child_id" };
    }
    const node = makeNode({
      id: ancestorId, kind, relation, from: child.id, depth: child.depth + 1,
      evidence: { type: "card", quote: evidenceQuote.trim() },
    }, meta);
    node.addedFromCard = true;
    const added = [node];
    if (kind === "model") {
      for (const item of [...meta.data.bases.map((b) => ({ ...b, kind: "model" })), ...meta.data.datasets.map((d) => ({ ...d, kind: "dataset" }))]) {
        if (this.state.nodes.length + added.length >= MAX_NODES || this.#find(item.id, item.kind) || added.some((a) => nodeKey(a.kind, a.id) === nodeKey(item.kind, item.id))) {
          continue;
        }
        const sub = await this.hub.meta(item.kind, item.id);
        const subNode = makeNode({
          id: item.id, kind: item.kind, relation: item.relation, from: node.id, depth: node.depth + 1,
          evidence: { type: "tag", text: item.via },
        }, sub);
        if (this.#find(subNode.id, item.kind) || added.some((a) => nodeKey(a.kind, a.id) === nodeKey(item.kind, subNode.id))) {
          continue;
        }
        subNode.addedUnder = node.id;
        added.push(subNode);
      }
    }
    this.state = {
      ...this.state,
      nodes: [...this.state.nodes, ...added],
      version: this.state.version + 1,
    };
    this.state.verdict = evaluate(this.state.nodes, this.state.use);
    this.#render();
    return { ok: true, added: added.map((n) => n.id), version: this.state.version, verdict: PageController.compactVerdict(this.state.verdict) };
  }

  /**
   * Undo addAncestor: remove an ancestor that was added from a card, and what came in with it.
   */
  removeAncestor(ancestorId) {
    const node = this.#find(ancestorId);
    if (!node || !node.addedFromCard) {
      return {
        ok: false,
        reason: node
          ? `${node.id} comes from the hub's tags, so only a new trace changes it. Only ancestors added from a card can be removed.`
          : `${ancestorId} is not in the lineage.`,
        field: "ancestor_id",
      };
    }
    const doomed = new Set([node.id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const n of this.state.nodes) {
        if (!doomed.has(n.id) && (n.addedUnder && doomed.has(n.addedUnder) || (n.addedFromCard && n.from && doomed.has(n.from)))) {
          doomed.add(n.id);
          grew = true;
        }
      }
    }
    this.state = {
      ...this.state,
      nodes: this.state.nodes.filter((n) => !doomed.has(n.id)),
      version: this.state.version + 1,
    };
    this.state.verdict = evaluate(this.state.nodes, this.state.use);
    this.ui.panels.delete(node.id);
    this.#render();
    return { ok: true, removed: [...doomed], version: this.state.version };
  }

  /**
   * Change the intended use and re-evaluate, without touching the hub.
   */
  setUse(use) {
    if (!USES[use]) {
      return { ok: false, reason: `Unknown use "${use}".`, field: "use" };
    }
    this.state = { ...this.state, use, version: this.state.version + 1 };
    if (this.state.status === "ready") {
      this.state.verdict = evaluate(this.state.nodes, use);
    }
    this.#render();
    return { ok: true, verdict: this.state.verdict ? PageController.compactVerdict(this.state.verdict) : null };
  }

  // ---- page-only helpers -------------------------------------------------------------------

  #find(id, kind = null) {
    const key = String(id).toLowerCase();
    return this.state.nodes.find((n) => (kind === null || n.kind === kind) && (n.id.toLowerCase() === key
      || (n.aliases || []).some((a) => a.toLowerCase() === key)));
  }

  #render() {
    renderStatus(this.state);
    renderLineage(this.state, this.ui);
    renderVerdict(this.state);
    const exportButton = document.getElementById("export-json");
    exportButton.hidden = this.state.status !== "ready";
  }

  #showInputError(text) {
    const box = document.getElementById("input-error");
    box.textContent = text;
    box.hidden = !text;
    const input = document.getElementById("model-input");
    if (text) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
  }

  #setInputs(model, use) {
    document.getElementById("model-input").value = model;
    document.getElementById("use-select").value = use;
  }

  /**
   * The panel under "Read card sentences". Page-only: the agent's read_card does not use it.
   */
  async togglePanel(id, kind) {
    if (this.ui.panels.has(id)) {
      this.ui.panels.delete(id);
      this.#render();
      return;
    }
    this.ui.panels.set(id, { status: "loading" });
    this.#render();
    const result = await this.readCard(id, kind);
    if (!this.ui.panels.has(id)) {
      return;
    }
    this.ui.panels.set(id, result.ok
      ? { status: "ready", lines: result.lines, totalLines: result.totalLines, note: result.note, message: "" }
      : { status: "error", reason: result.reason });
    this.#render();
  }

  /** Add from the page: the same method the agent calls. */
  async addFromPanel(childId, ancestorId, kind, quote, relationChoice) {
    const relation = kind === "dataset" ? "dataset" : relationChoice;
    const result = await this.addAncestor({ childId, ancestorId, kind, relation, evidenceQuote: quote });
    const panel = this.ui.panels.get(childId);
    if (panel && panel.status === "ready") {
      panel.message = result.ok ? `Added ${ancestorId}.` : `Not added: ${result.reason}`;
      this.#render();
    }
    return result;
  }

  /** Download the current result as JSON. */
  exportJson() {
    const blob = new Blob([JSON.stringify(this.getState(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trained-on-${(this.state.model || "result").replace(/[^\w.-]+/g, "_")}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Wire the page's own controls. Called once, in a browser. */
  mount() {
    const form = document.getElementById("trace-form");
    const input = document.getElementById("model-input");
    const select = document.getElementById("use-select");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const result = await this.trace(input.value, select.value);
      if (result.ok) {
        this.#remember();
        document.getElementById("results-heading").focus();
      } else if (result.field === "model_id" && this.state.status !== "error") {
        input.focus();
      }
    });
    select.addEventListener("change", () => {
      this.setUse(select.value);
      this.#remember();
    });
    document.getElementById("examples").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-model]");
      if (button) {
        input.value = button.getAttribute("data-model");
        select.value = button.getAttribute("data-use") || select.value;
        form.requestSubmit();
      }
    });
    document.getElementById("export-json").addEventListener("click", () => this.exportJson());
    const results = document.getElementById("results");
    results.addEventListener("click", async (event) => {
      const button = event.target.closest("button[data-act]");
      if (!button) {
        return;
      }
      const act = button.getAttribute("data-act");
      if (act === "retry") {
        form.requestSubmit();
      } else if (act === "read-card") {
        await this.togglePanel(button.getAttribute("data-id"), button.getAttribute("data-kind"));
      } else if (act === "remove") {
        this.removeAncestor(button.getAttribute("data-id"));
      } else if (act === "add") {
        const relationSelect = button.closest(".card-panel").querySelector("select");
        await this.addFromPanel(button.getAttribute("data-child"), button.getAttribute("data-id"),
          button.getAttribute("data-kind"), button.getAttribute("data-quote"), relationSelect ? relationSelect.value : "finetune");
      }
    });
    const params = new URLSearchParams(location.search);
    const model = params.get("model");
    if (model) {
      input.value = model;
      if (USES[params.get("use")]) {
        select.value = params.get("use");
      }
      form.requestSubmit();
    }
  }

  #remember() {
    const url = new URL(location.href);
    url.searchParams.set("model", this.state.model || "");
    url.searchParams.set("use", this.state.use);
    history.replaceState(null, "", url);
  }
}

/**
 * The page's one object. site-actions.js and site.js import it by this file's URL.
 */
export class App {
  static page = new PageController();
  static LICENSES = LICENSES;
}

if (typeof window !== "undefined") {
  App.page.mount();
}

export { parseMeta };

// A second site calling Trained On's bridge action trace_lineage (Open Agentic Web action bridge,
// protocol nsdeploy-actions-v1): hidden iframe, "ready" handshake, MessageChannel, catalog, execute.
const PROTOCOL = "nsdeploy-actions-v1";
const params = new URLSearchParams(location.search);
const BRIDGE = params.get("bridge") || "https://realcdh.github.io/trained-on/bridge/action-bridge.html";
const MODELS = (params.get("models") || [
  "Vikhrmodels/Vikhr-Llama3.1-8B-Instruct-R-21-09-24",
  "hfl/llama-3-chinese-8b-instruct-v3",
  "Kukedlc/NeuralLLaMa-3-8b-ORPO-v0.3",
  "microsoft/UserLM-2.0",
  "QuantFactory/HuatuoGPT-o1-8B-GGUF",
  "varox34/Llama-3-Mistral-v0.2-Instruct-slerp",
  "microsoft/Sentiment-Analysis-7B",
  "OpenNoorIlm/Noor-ul-ilm-7B-Qwen-15-3-2026-GGUF",
  "Mungert/agentflow-planner-7b-GGUF",
].join(",")).split(",").map((s) => s.trim()).filter(Boolean);

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

function connect(url) {
  const origin = new URL(url).origin;
  const frame = el("iframe"); frame.hidden = true; frame.src = url; frame.title = "Trained On action bridge";
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("bridge did not answer in 15 s")), 15000);
    window.addEventListener("message", function onReady(e) {
      if (e.source !== frame.contentWindow || e.origin !== origin || e.data?.protocol !== PROTOCOL || e.data?.type !== "ready") return;
      window.removeEventListener("message", onReady); clearTimeout(timer);
      const ch = new MessageChannel(); const pending = new Map(); let seq = 0;
      ch.port1.onmessage = ({ data }) => { const p = pending.get(data?.id); if (p) { pending.delete(data.id); data.ok ? p.resolve(data.value) : p.reject(new Error(data.error)); } };
      frame.contentWindow.postMessage({ protocol: PROTOCOL, type: "connect" }, origin, [ch.port2]);
      const request = (type, body = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { resolve: res, reject: rej }); ch.port1.postMessage({ ...body, id, type }); });
      resolve({ request, origin });
    });
    document.body.append(frame);
  });
}

function row(id) {
  const tr = el("tr"); tr.append(el("td", "id", id), el("td", null, "…"), el("td", "v", "waiting"), el("td"), el("td"));
  $("rows").append(tr); return tr;
}

function fill(tr, r) {
  const [, lic, verdict, anc, pts] = tr.children;
  if (!r.ok) { verdict.textContent = r.reason || "error"; verdict.className = "v err"; lic.textContent = ""; return; }
  const self = r.lineage[0] || {};
  lic.replaceChildren(el("span", "tag", self.license || "none"));
  verdict.textContent = r.verdict;
  verdict.className = "v " + (r.verdict === "Consistent" ? "ok" : r.verdict.startsWith("Check") ? "check" : "unknown");
  const ul = el("ul");
  for (const n of r.lineage.slice(1, 5)) ul.append(el("li", null, `${n.id} (${n.license || "none"})`));
  if (r.lineage.length > 5) ul.append(el("li", null, `+${r.lineage.length - 5} more`));
  anc.replaceChildren(ul);
  const pl = el("ul");
  for (const p of r.points.filter((p) => p.kind !== "note").slice(0, 3)) pl.append(el("li", null, p.title));
  pts.replaceChildren(pl);
}

const out = { bridge: BRIDGE, page_origin: location.origin, started: new Date().toISOString(), catalog: null, results: [] };
window.__shortlist = out;
$("bridge-origin").textContent = new URL(BRIDGE).origin;
try {
  const bridge = await connect(BRIDGE);
  out.catalog = (await bridge.request("catalog")).map((a) => a.name);
  $("status").textContent = `Connected to ${bridge.origin}. Shared actions: ${out.catalog.join(", ")}.`;
  for (const id of MODELS) {
    const tr = row(id); const t0 = performance.now();
    try {
      const r = await bridge.request("execute", { name: "trace_lineage", args: { model_id: id, use: "closed" }, requestId: crypto.randomUUID() });
      fill(tr, r);
      out.results.push({ id, ok: r.ok, verdict: r.verdict, label: r.lineage?.[0]?.license ?? null, ancestors: (r.lineage || []).length - 1, points: (r.points || []).map((p) => p.title), ms: Math.round(performance.now() - t0) });
    } catch (e) {
      fill(tr, { ok: false, reason: e.message });
      out.results.push({ id, ok: false, error: e.message, ms: Math.round(performance.now() - t0) });
    }
  }
  $("status").textContent += ` ${out.results.filter((r) => r.ok).length} of ${MODELS.length} answered.`;
} catch (e) {
  $("status").textContent = `Bridge error: ${e.message}`; out.error = e.message;
}
out.finished = new Date().toISOString();
out.done = true;

// Hub client, lineage walk and card reading, against the fake hub (no network).
import assert from "node:assert/strict";
import test from "node:test";
import { candidateIds, groundQuote, lineageLines } from "../card.js";
import { HubClient, parseMeta, parseModelId } from "../hf.js";
import { MAX_DEPTH, MAX_NODES, walkLineage } from "../walk.js";
import { HUB_DATA, README_ROOT, makeHub } from "./hub_fixture.mjs";

function client(data) {
  const hub = makeHub(data);
  return { hub, client: new HubClient(hub.fetch) };
}

test("model ids: owner/name, links, and what is refused", () => {
  assert.deepEqual(parseModelId("HuggingFaceH4/zephyr-7b-beta"), { ok: true, id: "HuggingFaceH4/zephyr-7b-beta" });
  assert.deepEqual(parseModelId("  https://huggingface.co/Qwen/Qwen2.5-7B-Instruct/tree/main?x=1 "), { ok: true, id: "Qwen/Qwen2.5-7B-Instruct" });
  for (const bad of ["", "   ", "zephyr", "https://example.com/a/b", "https://huggingface.co/datasets/a/b", "a b/c", "../../etc/passwd"]) {
    assert.equal(parseModelId(bad).ok, false, bad);
    assert.ok(parseModelId(bad).reason.length > 10);
  }
});

test("parseMeta reads licence, relations, datasets, and merges spellings of one id", () => {
  const meta = parseMeta({
    id: "x/y",
    tags: ["base_model:merge:A/One", "base_model:A/one", "base_model:finetune:B/Two", "dataset:D/Set", "license:mit"],
    cardData: { base_model: ["a/ONE", "C/Three"], datasets: "d/set", license: ["apache-2.0"] },
    gated: "auto",
  });
  assert.equal(meta.license, "apache-2.0");
  assert.deepEqual(meta.bases.map((b) => [b.id, b.relation]), [["A/One", "merge"], ["B/Two", "finetune"], ["C/Three", "base"]]);
  assert.deepEqual(meta.datasets.map((d) => d.id), ["D/Set"]);
  assert.equal(meta.gated, "auto");
  assert.equal(parseMeta({ id: "x/y", tags: ["license:mit"] }).license, "mit");
  assert.equal(parseMeta({ id: "x/y", tags: [] }).license, null);
});

test("the walk follows tags and datasets and marks gated repos", async () => {
  const { client: c } = client();
  const walk = await walkLineage("acme/chat-7b", { client: c });
  assert.equal(walk.ok, true);
  const ids = walk.nodes.map((n) => n.id);
  assert.deepEqual(ids, ["acme/chat-7b", "meta-llama/Llama-3.1-8B-Instruct", "acme/chat-data", "meta-llama/Llama-3.1-8B"]);
  const base = walk.nodes[1];
  assert.equal(base.relation, "finetune");
  assert.equal(base.gated, "manual");
  assert.equal(base.license, "llama3.1");
  assert.deepEqual(base.evidence, { type: "tag", text: "base_model:finetune:meta-llama/Llama-3.1-8B-Instruct" });
  assert.equal(walk.nodes[2].kind, "dataset");
  assert.equal(walk.truncated, null);
});

test("a merge lists every parent with its relation, and a missing licence stays null", async () => {
  const { client: c } = client();
  const walk = await walkLineage("acme/merge-x", { client: c });
  assert.deepEqual(walk.nodes.slice(1).map((n) => [n.id, n.relation, n.license]), [["acme/p1", "merge", "cc-by-nc-4.0"], ["acme/p2", "merge", null]]);
});

test("a cycle ends, and each repo appears once", async () => {
  const { client: c } = client();
  const walk = await walkLineage("acme/loop-a", { client: c });
  assert.deepEqual(walk.nodes.map((n) => n.id), ["acme/loop-a", "acme/loop-b"]);
});

test("depth is capped at 4 and says so", async () => {
  const { client: c } = client();
  const walk = await walkLineage("acme/deep-0", { client: c });
  assert.equal(Math.max(...walk.nodes.map((n) => n.depth)), MAX_DEPTH);
  assert.equal(walk.nodes.length, MAX_DEPTH + 1);
  assert.equal(walk.truncated.depthLimit, true);
});

test("size is capped at 25 nodes and says how many were left out", async () => {
  const { client: c } = client();
  const walk = await walkLineage("acme/wide", { client: c });
  assert.equal(walk.nodes.length, MAX_NODES);
  assert.equal(walk.truncated.skippedNodes, 40 - (MAX_NODES - 1));
});

test("hub errors: missing or gated root fails with a reason, a gated child becomes a node", async () => {
  const { client: c } = client();
  const missing = await walkLineage("nobody/missing", { client: c });
  assert.equal(missing.ok, false);
  assert.match(missing.reason, /does not exist, or it is gated or private/);
  const data = structuredClone(HUB_DATA);
  delete data.models["meta-llama/Llama-3.1-8B-Instruct"];
  const { client: c2 } = client(data);
  const walk = await walkLineage("acme/chat-7b", { client: c2 });
  const lost = walk.nodes.find((n) => n.id === "meta-llama/Llama-3.1-8B-Instruct");
  assert.equal(lost.readable, false);
  assert.equal(lost.license, null);
  assert.ok(lost.reason.includes("not public"));
});

test("rate limit, server errors and a dead network are reported, not thrown", async () => {
  const codes = { 429: /rate limit/, 500: /HTTP 500/ };
  for (const [code, pattern] of Object.entries(codes)) {
    const c = new HubClient(async () => ({ status: Number(code), text: async () => "x" }));
    const result = await c.meta("model", "a/b");
    assert.equal(result.ok, false);
    assert.match(result.reason, pattern);
  }
  const dead = new HubClient(async () => { throw new TypeError("Failed to fetch"); });
  const result = await dead.meta("model", "a/b");
  assert.equal(result.ok, false);
  assert.equal(result.status, 0);
  assert.match(result.reason, /Could not reach huggingface\.co/);
  // a dead network is not cached
  let calls = 0;
  const flaky = new HubClient(async () => { calls += 1; if (calls === 1) { throw new TypeError("x"); } return { status: 200, text: async () => JSON.stringify({ id: "a/b", tags: [] }) }; });
  assert.equal((await flaky.meta("model", "a/b")).ok, false);
  assert.equal((await flaky.meta("model", "a/b")).ok, true);
});

test("requests are cached within one client", async () => {
  const { hub, client: c } = client();
  await walkLineage("acme/chat-7b", { client: c });
  const first = hub.calls.length;
  await walkLineage("acme/chat-7b", { client: c });
  assert.equal(hub.calls.length, first);
});

test("README ids: bare ids and hub links are found; other URLs, file names and ratios are not", () => {
  const found = (line) => candidateIds(line).map((c) => `${c.kind}:${c.id}`);
  assert.deepEqual(found("trained on acme/prose-only-data and teknium/OpenHermes-2.5."), ["unknown:acme/prose-only-data", "unknown:teknium/OpenHermes-2.5"]);
  assert.deepEqual(found("see https://huggingface.co/datasets/org/ds and https://huggingface.co/org/model."), ["dataset:org/ds", "model:org/model"]);
  assert.deepEqual(found("code at https://github.com/acme/chat-7b/blob/main/train.py"), []);
  assert.deepEqual(found("8/16 GPUs, w/o quantization, train/test split, and/or README.md/ x.png"), []);
});

test("lineageLines keeps lineage lines with numbers and stays under 3,000 characters", () => {
  const picked = lineageLines(README_ROOT);
  const texts = picked.lines.map((l) => l.text);
  assert.ok(texts.some((t) => t.includes("acme/prose-only-data")));
  assert.ok(!texts.some((t) => t.startsWith("Hardware")));
  assert.equal(picked.lines.find((l) => l.text.includes("prose-only")).n, 10);
  const big = `${"We fine-tuned on a dataset. ".repeat(200)}\n`.repeat(40);
  const capped = lineageLines(big);
  assert.ok(capped.chars <= 3000);
  assert.equal(capped.truncated, true);
});

test("grounding: the quote must be in the card, long enough, and name the ancestor", () => {
  const ok = groundQuote(README_ROOT, "We also trained on a mix that includes acme/prose-only-data, which is not listed", "acme/prose-only-data");
  assert.equal(ok.ok, true);
  // whitespace and case folding
  assert.equal(groundQuote(README_ROOT, "we also trained on a mix that\nincludes ACME/PROSE-ONLY-DATA", "acme/prose-only-data").ok, true);
  assert.match(groundQuote(README_ROOT, "trained on", "acme/x").reason, /too short/);
  assert.match(groundQuote(README_ROOT, "x".repeat(601), "acme/x").reason, /too long/);
  assert.match(groundQuote(README_ROOT, "We also trained on a mix that includes acme/invented-data", "acme/invented-data").reason, /not in the card/);
  assert.match(groundQuote(README_ROOT, "Chat 7B is fine-tuned from Llama 3.1 8B Instruct.", "acme/prose-only-data").reason, /does not name/);
});

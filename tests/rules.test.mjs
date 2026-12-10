// Pure-function checks: the conflict rules, the verdict words, grouping.
import assert from "node:assert/strict";
import test from "node:test";
import { LICENSES } from "../licenses.js";
import { USES, VERDICTS, evaluate, groupFindings } from "../rules.js";

function node(id, license, extra = {}) {
  return {
    id, kind: "model", relation: null, from: null, depth: 0, readable: true, license, licenseDeclared: license,
    licenseName: "", licenseLink: "", gated: false, evidence: { type: "tag", text: "t" }, url: `https://huggingface.co/${id}`, ...extra,
  };
}

test("an NC ancestor conflicts with a closed commercial product and cites the clause", () => {
  const nodes = [node("a/child", "apache-2.0"), node("a/base", "cc-by-nc-4.0", { from: "a/child", depth: 1 })];
  const result = evaluate(nodes, "closed");
  assert.equal(result.verdict, VERDICTS.check);
  const nc = result.findings.find((f) => f.rule === "nc-commercial");
  assert.equal(nc.kind, "conflict");
  assert.equal(nc.quote, LICENSES["cc-by-nc-4.0"].commercial.quote);
  assert.equal(nc.source, "https://creativecommons.org/licenses/by-nc/4.0/legalcode.en");
});

test("the same NC ancestor is a duty, not a conflict, for internal use", () => {
  const nodes = [node("a/child", "mit"), node("a/base", "cc-by-nc-4.0", { from: "a/child", depth: 1 })];
  const result = evaluate(nodes, "internal");
  assert.equal(result.findings.find((f) => f.rule === "nc-internal").kind, "duty");
  assert.ok(!result.findings.some((f) => f.kind === "conflict"));
});

test("a Llama 3.x ancestor under an Apache-2.0 card is licence drift, with the naming clause", () => {
  const nodes = [node("a/child", "apache-2.0"), node("meta-llama/Llama-3.1-8B-Instruct", "llama3.1", { from: "a/child", depth: 1 })];
  const result = evaluate(nodes, "release");
  const drift = result.findings.filter((f) => f.kind === "drift");
  assert.equal(drift.length, 1);
  assert.equal(drift[0].field, "naming");
  assert.equal(drift[0].quote, LICENSES["llama3.1"].naming.quote);
  assert.ok(result.findings.some((f) => f.rule === "mau" && f.quote.includes("700 million")));
  assert.ok(result.findings.some((f) => f.rule === "use-restrictions"));
  assert.equal(result.verdict, VERDICTS.check);
});

test("a Llama label kept on a Llama fine-tune is no drift, but its terms still apply", () => {
  const nodes = [node("a/child", "llama3.1"), node("meta-llama/Llama-3.1-8B-Instruct", "llama3.1", { from: "a/child", depth: 1 })];
  const result = evaluate(nodes, "release");
  assert.equal(result.counts.drift, 0);
  assert.ok(result.counts.duty > 0);
});

test("share-alike: a duty for a public release, a note for a closed product", () => {
  const nodes = [node("a/child", "mit"), node("a/base", "cc-by-sa-4.0", { from: "a/child", depth: 1 })];
  assert.equal(evaluate(nodes, "release").findings.find((f) => f.rule === "share-alike-release").kind, "duty");
  assert.equal(evaluate(nodes, "closed").findings.find((f) => f.rule === "share-alike-closed").kind, "note");
  assert.equal(evaluate(nodes, "internal").findings.some((f) => f.rule.startsWith("share-alike")), false);
});

test("no-derivatives ancestor conflicts with releasing a fine-tune", () => {
  const nodes = [node("a/child", "mit"), node("a/base", "cc-by-nc-nd-4.0", { from: "a/child", depth: 1 })];
  assert.equal(evaluate(nodes, "release").findings.find((f) => f.rule === "nd-release").kind, "conflict");
});

test("Gemma: a hosted service counts as distribution for a closed product", () => {
  const nodes = [node("a/child", "gemma"), node("google/gemma-2-9b", "gemma", { from: "a/child", depth: 1 })];
  const hosted = evaluate(nodes, "closed").findings.find((f) => f.rule === "hosted");
  assert.ok(hosted.quote.includes("hosted service"));
});

test("a dataset's NC licence is a duty with the caveat, never a conflict", () => {
  const nodes = [node("a/child", "mit"), node("a/data", "cc-by-nc-4.0", { kind: "dataset", from: "a/child", depth: 1 })];
  const finding = evaluate(nodes, "closed").findings.find((f) => f.rule === "nc-commercial");
  assert.equal(finding.kind, "duty");
  assert.match(finding.text, /legal question this tool does not decide/);
});

test("permissive only: Consistent, with notes", () => {
  const nodes = [node("a/child", "mit"), node("a/base", "apache-2.0", { from: "a/child", depth: 1 })];
  for (const use of Object.keys(USES)) {
    const result = evaluate(nodes, use);
    assert.equal(result.verdict, VERDICTS.consistent, use);
    assert.equal(result.counts.conflict + result.counts.drift + result.counts.duty, 0);
  }
});

test("a missing licence alone gives Unknown, and a readable permissive tree does not", () => {
  const nodes = [node("a/child", "mit"), node("a/base", null, { from: "a/child", depth: 1 })];
  const result = evaluate(nodes, "closed");
  assert.equal(result.verdict, VERDICTS.unknown);
  assert.deepEqual(result.unknown, ["a/base"]);
});

test("a clause beats a missing licence: Check these terms", () => {
  const nodes = [node("a/child", "cc-by-nc-4.0"), node("a/base", null, { from: "a/child", depth: 1 })];
  assert.equal(evaluate(nodes, "closed").verdict, VERDICTS.check);
});

test("an unreadable gated repo is a note and counts as unknown", () => {
  const nodes = [node("a/child", "mit"), node("a/base", null, { from: "a/child", depth: 1, readable: false, gated: "manual", reason: "gated" })];
  const result = evaluate(nodes, "closed");
  assert.ok(result.findings.some((f) => f.rule === "gated" && f.kind === "note"));
  assert.equal(result.verdict, VERDICTS.unknown);
});

test("a licence we have not read is a duty that claims nothing", () => {
  const nodes = [node("a/child", "gpl-3.0")];
  const result = evaluate(nodes, "closed");
  const finding = result.findings.find((f) => f.rule === "unverified-terms");
  assert.equal(finding.quote, null);
  assert.match(finding.text, /claim nothing/);
  assert.equal(result.verdict, VERDICTS.check);
});

test("an 'other' licence named like a known one is read as that licence", () => {
  const nodes = [node("a/child", "other", { licenseName: "llama3.1" })];
  const result = evaluate(nodes, "release");
  assert.ok(result.findings.some((f) => f.rule === "naming"));
});

test("verdict words and use labels are fixed", () => {
  assert.deepEqual(Object.values(VERDICTS), ["Consistent", "Check these terms", "Unknown — licence missing"]);
  assert.equal(USES.closed, "Closed-source commercial product (API/SaaS)");
  assert.throws(() => evaluate([node("a/b", "mit")], "bogus"), /Unknown use/);
});

test("no finding text uses the words legal, illegal or safe as a judgement", () => {
  const nodes = [node("a/child", "apache-2.0"), node("m/Llama", "llama3", { from: "a/child", depth: 1 }), node("a/nc", "cc-by-nc-sa-4.0", { from: "a/child", depth: 1 })];
  for (const use of Object.keys(USES)) {
    for (const finding of evaluate(nodes, use).findings) {
      assert.doesNotMatch(`${finding.title} ${finding.text}`, /\b(illegal|safe|unsafe)\b/i);
      assert.doesNotMatch(finding.title, /\blegal\b/i);
    }
  }
});

test("grouping puts one clause shared by several nodes on one line", () => {
  const nodes = [node("a/child", "llama3.1"), node("m/one", "llama3.1", { from: "a/child", depth: 1 }), node("m/two", "llama3.1", { from: "m/one", depth: 2 })];
  const groups = groupFindings(evaluate(nodes, "release").findings);
  const mau = groups.filter((g) => g.rule === "mau");
  assert.equal(mau.length, 1);
  assert.deepEqual(mau[0].nodes, ["a/child", "m/one", "m/two"]);
});

test("two Llama 3.1 ancestors of one Apache-2.0 card make one drift card naming both", () => {
  const nodes = [node("a/child", "apache-2.0"),
    node("meta-llama/Llama-3.1-8B-Instruct", "llama3.1", { from: "a/child", depth: 1 }),
    node("meta-llama/Llama-3.1-8B", "llama3.1", { from: "meta-llama/Llama-3.1-8B-Instruct", depth: 2 })];
  const groups = groupFindings(evaluate(nodes, "closed").findings).filter((g) => g.kind === "drift");
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].nodes, ["meta-llama/Llama-3.1-8B-Instruct", "meta-llama/Llama-3.1-8B"]);
  assert.match(groups[0].title, /^a\/child says apache-2.0; .* and .* are under /);
  const all = groupFindings(evaluate(nodes, "closed").findings);
  assert.ok(!all.some((g) => g.kind === "duty" && g.field === "naming"), "the drift card already quotes the naming clause");
});

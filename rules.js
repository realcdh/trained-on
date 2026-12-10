// Conflict rules: pure functions from a lineage and an intended use to findings and a verdict.
// No network, no DOM, no model. Every finding that quotes a clause takes the quote and the
// source URL from licenses.js, never from anywhere else.
//
// Verdict words (three words only, never "legal", "illegal" or "safe"):
//   Consistent                 nothing in the lineage asks for more than the use already gives
//   Check these terms          a clause conflicts with the use, a card label drops an ancestor's
//                              terms ("drift"), or a term has to be met for this use
//   Unknown — licence missing  no clause bites, but at least one ancestor declares no licence

import { resolveLicense } from "./licenses.js";

export const USES = {
  closed: "Closed-source commercial product (API/SaaS)",
  release: "Release fine-tuned weights publicly",
  internal: "Internal / research only",
};

export const VERDICTS = {
  consistent: "Consistent",
  check: "Check these terms",
  unknown: "Unknown — licence missing",
};

export const KIND_LABELS = {
  conflict: "Conflicts with this use",
  drift: "Licence drift",
  duty: "Term to meet",
  note: "Good to know",
};

const DATASET_CAVEAT = "Whether a dataset's licence reaches the trained weights is a legal question this tool does not decide.";

/** A finding that carries one clause quote. */
function clauseFinding(node, entry, kind, rule, title, text, field, extra = {}) {
  const cell = field === "extra" ? extra.cell : entry[field];
  return {
    id: `${node.id}#${rule}`,
    nodeId: node.id,
    nodeKind: node.kind,
    licenseId: entry.id,
    licenseLabel: entry.label,
    kind,
    rule,
    title,
    text,
    field,
    quote: cell && cell.status === "found" ? cell.quote : null,
    source: entry.sourceUrl,
  };
}

/** The node ids on the path from a node up to the root (not including the node itself). */
function descendants(nodes, node) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = [];
  let current = node;
  const seen = new Set();
  while (current && current.from && !seen.has(current.id)) {
    seen.add(current.id);
    current = byId.get(current.from);
    if (current) {
      out.push(current);
    }
  }
  return out;
}

/** The clause that makes an ancestor's terms differ most from a permissive label. */
function driftClause(entry) {
  if (entry.class === "nc") {
    return { field: "commercial", what: "limits use to non-commercial or research purposes" };
  }
  if (entry.class === "copyleft") {
    return { field: "shareAlike", what: "requires the same licence on adapted material" };
  }
  if (entry.class === "rail") {
    return { field: "useRestrictions", what: "passes use restrictions on to every downstream user" };
  }
  if (entry.naming && entry.naming.status === "found") {
    return { field: "naming", what: "sets a naming rule for models made from it" };
  }
  if (entry.useRestrictions && entry.useRestrictions.status === "found") {
    return { field: "useRestrictions", what: "binds use to a policy that travels with it" };
  }
  return { field: "attribution", what: "asks for attribution and a notice file" };
}

/**
 * Evaluate a lineage for an intended use.
 *
 * :param nodes: The lineage nodes (walk.js shape: id, kind, from, license, licenseName, ...).
 * :param use: "closed", "release" or "internal".
 * :return: {use, useLabel, verdict, findings, unknown: [node ids], counts}.
 */
export function evaluate(nodes, use) {
  if (!USES[use]) {
    throw new Error(`Unknown use "${use}". Use one of: ${Object.keys(USES).join(", ")}.`);
  }
  const findings = [];
  const unknown = [];
  const resolved = new Map();
  for (const node of nodes) {
    if (!node.readable) {
      unknown.push(node.id);
      continue;
    }
    const res = resolveLicense(node.licenseDeclared ?? node.license, node.licenseName, node.licenseLink);
    resolved.set(node.id, res);
    if (!res.entry) {
      unknown.push(node.id);
    }
  }

  for (const node of nodes) {
    const res = resolved.get(node.id);
    if (!node.readable && node.gated) {
      findings.push({
        id: `${node.id}#gated`, nodeId: node.id, nodeKind: node.kind, licenseId: null, licenseLabel: null,
        kind: "note", rule: "gated", title: "Gated repo",
        text: "The hub shows metadata for gated repos but not the card text. Accept its terms on the hub to read them.",
        field: null, quote: null, source: node.url,
      });
    }
    if (!res || !res.entry) {
      continue;
    }
    const entry = res.entry;
    const isDataset = node.kind === "dataset";
    const caveat = isDataset ? ` ${DATASET_CAVEAT}` : "";

    if (entry.class === "unverified") {
      const where = res.id === "other" && node.licenseLink ? ` Its card points to ${node.licenseLink}.` : "";
      findings.push({
        id: `${node.id}#unverified`, nodeId: node.id, nodeKind: node.kind, licenseId: res.id, licenseLabel: entry.label,
        kind: "duty", rule: "unverified-terms", title: "Terms not in our table",
        text: `This repo declares "${res.id}". We have not read that licence for this project, so we claim nothing about its terms. Read it before you rely on this repo.${where}${caveat}`,
        field: null, quote: null, source: node.licenseLink || node.url,
      });
      continue;
    }

    // Non-commercial or research-only grant.
    if (entry.commercial.status === "found" && entry.commercial.value === "no") {
      if (use === "closed") {
        findings.push(clauseFinding(node, entry, isDataset ? "duty" : "conflict", "nc-commercial",
          "Non-commercial terms against a commercial product",
          `${entry.label} grants rights for non-commercial purposes only. A closed-source commercial product is a different use.${caveat}`, "commercial"));
      } else if (use === "release") {
        findings.push(clauseFinding(node, entry, "duty", "nc-release",
          "A public release carries a non-commercial grant",
          `Whoever receives your release gets only what ${entry.label} grants: non-commercial use.${caveat}`, "commercial"));
      } else {
        findings.push(clauseFinding(node, entry, "duty", "nc-internal",
          "Internal use must stay non-commercial",
          `${entry.label} covers non-commercial or research use. Check that your internal use is one.${caveat}`, "commercial"));
      }
    }
    // No sharing of adapted material.
    if (entry.id === "cc-by-nc-nd-4.0" && use === "release") {
      findings.push(clauseFinding(node, entry, "conflict", "nd-release",
        "No permission to share adapted material",
        `A fine-tune is adapted material, and ${entry.label} gives no permission to share it.${caveat}`, "useRestrictions"));
    }
    // Share-alike.
    if (entry.shareAlike.status === "found") {
      if (use === "release") {
        findings.push(clauseFinding(node, entry, "duty", "share-alike-release",
          "Adapted material needs the same licence elements",
          `If you share adapted material, ${entry.label} sets the licence it must carry.${caveat}`, "shareAlike"));
      } else if (use === "closed") {
        findings.push(clauseFinding(node, entry, "note", "share-alike-closed",
          "Share-alike applies when you share adapted material",
          `The condition is about sharing adapted material. Check whether your product shares any.${caveat}`, "shareAlike"));
      }
    }
    if (isDataset) {
      continue;
    }
    // Monthly-active-user threshold.
    if (entry.mauThreshold.status === "found" && use !== "internal") {
      findings.push(clauseFinding(node, entry, "duty", "mau",
        `Needs a separate licence above ${entry.mauThreshold.value}`,
        `${entry.label} has a size threshold. Above it you must ask the licensor for a licence.`, "mauThreshold"));
    }
    // Naming rule for derived models.
    if (entry.naming.status === "found" && use !== "internal") {
      findings.push(clauseFinding(node, entry, "duty", "naming",
        "Naming rule for models made from it",
        `${entry.label} sets how a model made from it is named: ${entry.naming.value}.`, "naming"));
    }
    // Attribution: a duty for custom, RAIL and copy-left licences, a note for permissive ones.
    if (entry.attribution.status === "found" && use !== "internal") {
      const heavy = entry.class !== "permissive";
      findings.push(clauseFinding(node, entry, heavy ? "duty" : "note", "attribution",
        "Attribution",
        `${entry.label}: ${entry.attribution.value}.`, "attribution"));
    }
    // Acceptable-use policy or use restrictions that travel with the model.
    if (entry.useRestrictions.status === "found" && (entry.class === "custom" || entry.class === "rail")) {
      findings.push(clauseFinding(node, entry, "duty", "use-restrictions",
        "Use restrictions travel with the model",
        `${entry.label}: ${entry.useRestrictions.value}.`, "useRestrictions"));
    }
    // Training other models on outputs.
    if (entry.outputsToTrainModels.status === "found") {
      findings.push(clauseFinding(node, entry, "duty", "outputs",
        "Limit on training other models from its outputs",
        `${entry.label}: ${entry.outputsToTrainModels.value}.`, "outputsToTrainModels"));
    }
    // Redistribution notice.
    if (entry.redistributionNotice.status === "found" && use === "release") {
      findings.push(clauseFinding(node, entry, entry.class === "permissive" ? "note" : "duty", "redistribution",
        "What to ship with the weights",
        `${entry.label}: ${entry.redistributionNotice.value}.`, "redistributionNotice"));
    }
    // Hosting a service counts as distribution, or is allowed on conditions.
    for (const item of entry.extra || []) {
      if (/host/i.test(item.label) && use === "closed") {
        findings.push(clauseFinding(node, entry, "duty", "hosted",
          item.label, `${entry.label}: serving the model through an API is covered by this clause.`, "extra",
          { cell: { status: "found", quote: item.quote } }));
      }
    }
  }

  // Licence drift: a node whose own card label is permissive, below a node with heavier terms.
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const ancestor of nodes) {
    const ares = resolved.get(ancestor.id);
    if (!ares || !ares.entry || ancestor.kind !== "model" || ares.entry.class === "unverified"
      || ares.entry.class === "permissive") {
      continue;
    }
    for (const child of descendants(nodes, ancestor)) {
      const cres = resolved.get(child.id);
      if (!cres || !cres.entry || child.kind !== "model" || cres.entry.class !== "permissive") {
        continue;
      }
      if (cres.entry.id === ares.entry.id) {
        continue;
      }
      const clause = driftClause(ares.entry);
      const cell = ares.entry[clause.field];
      findings.push({
        id: `${ancestor.id}#drift#${child.id}`,
        nodeId: ancestor.id,
        nodeKind: ancestor.kind,
        licenseId: ares.entry.id,
        licenseLabel: ares.entry.label,
        kind: "drift",
        rule: "drift",
        title: `${child.id} says ${cres.entry.id}; ${ancestor.id} is under ${ares.entry.label}`,
        text: `The label ${cres.entry.id} on ${child.id} does not carry ${ares.entry.label}, which ${clause.what}. The card label and the inherited terms disagree.`,
        field: clause.field,
        quote: cell && cell.status === "found" ? cell.quote : null,
        source: ares.entry.sourceUrl,
        driftChild: byId.has(child.id) ? child.id : null,
        childId: child.id,
        childLicense: cres.entry.id,
      });
    }
  }

  const blocking = findings.some((f) => f.kind === "conflict" || f.kind === "drift" || f.kind === "duty");
  const verdict = blocking ? VERDICTS.check : (unknown.length ? VERDICTS.unknown : VERDICTS.consistent);
  const counts = { conflict: 0, drift: 0, duty: 0, note: 0 };
  for (const finding of findings) {
    counts[finding.kind] += 1;
  }
  return { use, useLabel: USES[use], verdict, findings, unknown, counts };
}

/**
 * Group findings that say the same thing about several nodes, such as one Llama clause that
 * three Llama ancestors share, so the panel shows each clause once.
 *
 * :param findings: evaluate().findings.
 * :return: A list of {key, kind, rule, title, text, quote, source, licenseLabel, nodes}, most
 *   serious first.
 */
export function groupFindings(findings) {
  const groups = new Map();
  for (const finding of findings) {
    // One drift card per (child, licence): Llama-3.1-8B and its Instruct sibling under the same
    // licence are one fact about the child's label, not two.
    const key = finding.rule === "drift"
      ? `drift|${finding.childId}|${finding.licenseId}`
      : finding.rule === "gated" ? finding.id : `${finding.rule}|${finding.licenseId}|${finding.nodeKind}`;
    if (!groups.has(key)) {
      groups.set(key, { key, kind: finding.kind, rule: finding.rule, title: finding.title, text: finding.text,
        quote: finding.quote, source: finding.source, licenseLabel: finding.licenseLabel, licenseId: finding.licenseId,
        field: finding.field, nodes: [] });
    }
    groups.get(key).nodes.push(finding.nodeId);
  }
  for (const g of groups.values()) {
    if (g.rule === "drift" && g.nodes.length > 1) {
      const f = findings.find((x) => x.rule === "drift" && `drift|${x.childId}|${x.licenseId}` === g.key);
      g.title = `${f.childId} says ${f.childLicense}; ${g.nodes.join(" and ")} are under ${g.licenseLabel}`;
    }
  }
  // A drift card already quotes its clause; drop the duty card that repeats the same clause.
  const driftClauses = new Set([...groups.values()].filter((g) => g.rule === "drift").map((g) => `${g.licenseId}|${g.field}`));
  const kept = [...groups.values()].filter((g) => g.kind !== "duty" || !driftClauses.has(`${g.licenseId}|${g.field}`));
  const order = { conflict: 0, drift: 1, duty: 2, note: 3 };
  return kept.sort((a, b) => order[a.kind] - order[b.kind]);
}

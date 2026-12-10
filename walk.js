// Deterministic lineage walk over the hub's tags and card metadata. No model, no key, no DOM.
//
// Starting from one model it follows `base_model:*` tags (finetune, adapter, merge, quantized)
// and `dataset:*` tags, to depth 4 and at most 25 nodes. Anything the hub will not show
// becomes a node with readable:false and a reason.

import { resolveLicense } from "./licenses.js";

export const MAX_DEPTH = 4;
export const MAX_NODES = 25;

/** The key that makes two mentions of one repo the same node. */
export function nodeKey(kind, id) {
  return `${kind}:${String(id).toLowerCase()}`;
}

/**
 * Build one node from hub metadata.
 *
 * :param spec: {id, kind, relation, from, depth, evidence}
 * :param meta: The HubClient.meta() result.
 */
export function makeNode(spec, meta) {
  const node = {
    id: spec.id,
    kind: spec.kind,
    relation: spec.relation,
    from: spec.from ?? null,
    depth: spec.depth,
    evidence: spec.evidence,
    alsoFrom: [],
    readable: Boolean(meta.ok),
    reason: meta.ok ? null : meta.reason,
    license: null,
    licenseName: "",
    licenseLink: "",
    licenseVia: "none",
    gated: false,
    url: spec.kind === "dataset" ? `https://huggingface.co/datasets/${spec.id}` : `https://huggingface.co/${spec.id}`,
  };
  if (meta.ok) {
    const data = meta.data;
    const resolved = resolveLicense(data.license, data.licenseName, data.licenseLink);
    node.license = resolved.id;
    node.licenseDeclared = data.license;
    node.licenseName = data.licenseName;
    node.licenseLink = data.licenseLink;
    node.licenseVia = resolved.via;
    node.gated = data.gated || false;
    node.downloads = data.downloads;
    node.id = data.id || spec.id;
  }
  return node;
}

/**
 * Walk the lineage of one model.
 *
 * :param rootId: The model's hub id.
 * :param options: {client, maxDepth, maxNodes, onProgress(nodeCount)}.
 * :return: {ok: true, nodes, truncated, requests} or {ok: false, reason, status}.
 */
export async function walkLineage(rootId, options) {
  const { client } = options;
  const maxDepth = options.maxDepth ?? MAX_DEPTH;
  const maxNodes = options.maxNodes ?? MAX_NODES;
  const rootMeta = await client.meta("model", rootId);
  if (!rootMeta.ok) {
    return { ok: false, status: rootMeta.status, reason: rootMeta.reason };
  }
  const root = makeNode({ id: rootId, kind: "model", relation: null, from: null, depth: 0, evidence: { type: "root" } }, rootMeta);
  const nodes = [root];
  const byKey = new Map([[nodeKey("model", root.id), root]]);
  byKey.set(nodeKey("model", rootId), root);
  const skipped = [];
  let level = [{ node: root, meta: rootMeta.data }];
  for (let depth = 0; depth < maxDepth && level.length; depth += 1) {
    const wanted = [];
    for (const { node, meta } of level) {
      for (const item of [...meta.bases.map((b) => ({ ...b, kind: "model" })), ...meta.datasets.map((d) => ({ ...d, kind: "dataset" }))]) {
        const key = nodeKey(item.kind, item.id);
        if (byKey.has(key)) {
          const known = byKey.get(key);
          if (known && !known.alsoFrom.includes(node.id) && known.from !== node.id) {
            known.alsoFrom.push(node.id);
          }
          continue;
        }
        if (nodes.length + wanted.length >= maxNodes) {
          skipped.push(item.id);
          continue;
        }
        const entry = { item, from: node.id, depth: depth + 1 };
        wanted.push(entry);
        byKey.set(key, null);
      }
    }
    const next = [];
    for (let start = 0; start < wanted.length; start += 6) {
      const batch = wanted.slice(start, start + 6);
      const metas = await Promise.all(batch.map((entry) => client.meta(entry.item.kind, entry.item.id)));
      batch.forEach((entry, index) => {
        const node = makeNode({
          id: entry.item.id,
          kind: entry.item.kind,
          relation: entry.item.relation,
          from: entry.from,
          depth: entry.depth,
          evidence: { type: "tag", text: entry.item.via },
        }, metas[index]);
        // The hub redirects renamed repos, so two spellings can be one repo: keep the first.
        const canonical = byKey.get(nodeKey(entry.item.kind, node.id));
        if (canonical) {
          if (!canonical.aliases) {
            canonical.aliases = [];
          }
          canonical.aliases.push(entry.item.id);
          byKey.set(nodeKey(entry.item.kind, entry.item.id), canonical);
          return;
        }
        nodes.push(node);
        byKey.set(nodeKey(entry.item.kind, entry.item.id), node);
        byKey.set(nodeKey(entry.item.kind, node.id), node);
        if (metas[index].ok && entry.item.kind === "model") {
          next.push({ node, meta: metas[index].data });
        }
      });
      if (options.onProgress) {
        options.onProgress(nodes.length);
      }
    }
    level = next;
  }
  // After the loop, `level` holds the readable models at the depth limit. If any of them names
  // further bases or datasets, the walk stopped before the end of the lineage.
  const depthLimit = level.some(({ meta }) => meta.bases.length || meta.datasets.length);
  const truncated = skipped.length || depthLimit
    ? { skippedNodes: skipped.length, depthLimit, maxDepth, maxNodes }
    : null;
  return { ok: true, nodes, truncated, requests: client.requests };
}

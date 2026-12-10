// The actions this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant calls
// this site's network, the bridge loads it in a hidden frame on this site's origin, which has no
// page. Only the names in the manifest's "actions.agentTools" reach a partner's agents.
//
// One read is shared: trace_lineage. It returns only facts the public Hugging Face Hub shows
// plus verdict points built from public licence texts, never anything one visitor did on this
// site, so it is open to every caller ("*"). It changes nothing and holds no visitor data.
import { HubClient, parseModelId } from "../hf.js";
import { USES, evaluate, groupFindings } from "../rules.js";
import { walkLineage } from "../walk.js";

/**
 * Shares this site's lineage read with the sites that call its network.
 */
class BridgeActions {
  /**
   * Every site on the web: the read returns hub facts and public licence quotes only.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared read.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.traceAction());
  }

  /**
   * Describe the shared read.
   *
   * :return: The action definition.
   */
  static traceAction() {
    return {
      // The page's own action has the same name, so the network's instructions fit both.
      name: "trace_lineage",
      description: "Look up where a Hugging Face model's licence comes from: walks the hub's base-model and dataset tags (up to 4 levels, 25 repos) and returns each repo with its declared licence, plus the clauses that matter for the intended use, each with a verbatim quote and its source link. Reads only public hub records. Changes nothing. It does not read card prose, so ancestors that only the card names are not included.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["model_id", "use"],
        properties: {
          model_id: { type: "string", minLength: 3, maxLength: 200, description: "A hub model id such as owner/name." },
          use: { type: "string", enum: ["closed", "release", "internal"], description: "closed = closed-source commercial product (API/SaaS); release = release fine-tuned weights publicly; internal = internal or research only." },
        },
      },
      execute: BridgeActions.trace,
    };
  }

  /**
   * Trace a model and give a compact, public result.
   *
   * :param args: The validated arguments with model_id and use.
   * :return: The lineage and verdict points, or {ok: false, reason}.
   */
  static async trace(args) {
    const parsed = parseModelId(args.model_id);
    if (!parsed.ok) {
      return { ok: false, reason: parsed.reason, field: "model_id" };
    }
    const walk = await walkLineage(parsed.id, { client: new HubClient() });
    if (!walk.ok) {
      return { ok: false, reason: walk.reason, field: "model_id" };
    }
    const verdict = evaluate(walk.nodes, args.use);
    return {
      ok: true,
      model: parsed.id,
      use: USES[args.use],
      verdict: verdict.verdict,
      lineage: walk.nodes.map((n) => ({
        id: n.id, kind: n.kind, relation: n.relation, from: n.from, license: n.license, readable: n.readable,
        reason: n.reason, evidence: n.evidence,
      })),
      points: groupFindings(verdict.findings).slice(0, 30).map((g) => ({
        kind: g.kind, title: g.title, quote: g.quote, source: g.source, applies_to: g.nodes,
      })),
      truncated: walk.truncated,
      note: "Hub tags only. Licence labels on the hub are self-declared. Not legal advice.",
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;

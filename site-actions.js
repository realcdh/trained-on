// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method of App.page, which the page's own buttons call too, so the
// assistant and the manual UI follow one set of rules. The rules live in app.js, rules.js and
// card.js, not here. An operation returns {ok: false, reason, field} when it refuses, and
// throws only on unexpected failures.
import { App } from "./app.js";

const USES = ["closed", "release", "internal"];

/**
 * Describes the site's operations as actions the agents can call.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.getStateAction());
    actions.register(SiteActions.traceAction());
    actions.register(SiteActions.readCardAction());
    actions.register(SiteActions.addAncestorAction());
    actions.register(SiteActions.removeAncestorAction());
    actions.register(SiteActions.checkUseAction());
  }

  static getStateAction() {
    return {
      name: "get_state",
      description: "Read what the page shows now: the traced model, the intended use, every repo in the lineage with its declared licence, how it was found (hub tag or card prose) and whether it was readable, the verdict with its points, and the link to the LicenseLedger page. Call it before answering about the lineage, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static traceAction() {
    return {
      name: "trace_lineage",
      description: "Call it only when the visitor asks to trace or check a model. Walks the hub's tags and datasets from one model (up to 4 levels, 25 repos), shows the lineage and verdict on the page, and returns them. It replaces the lineage on the page, including any ancestor added from a card. Needs no key. Returns ok false with a reason for a model the hub does not show.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["model_id", "use"],
        properties: {
          model_id: { type: "string", minLength: 3, maxLength: 200, description: "A hub model id such as owner/name, or a huggingface.co model link, from the visitor." },
          use: { type: "string", enum: USES, description: "closed = closed-source commercial product (API/SaaS); release = release fine-tuned weights publicly; internal = internal or research only. Ask the visitor if unclear." },
        },
      },
      execute: (args) => App.page.trace(args.model_id, args.use),
    };
  }

  static readCardAction() {
    return {
      name: "read_card",
      description: "Read the lineage-relevant lines of the card (README) of a repo that is in the current lineage: lines that talk about fine-tuning, training data, merging or other repos, with line numbers and every owner/name token. Up to 3,000 characters. Changes nothing on the page. Read the root model's card, and the card of a model ancestor that might name more. At most 3 reads per turn. Gated cards cannot be read.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["repo_id", "kind"],
        properties: {
          repo_id: { type: "string", minLength: 3, maxLength: 200, description: "A repo id from website_get_state." },
          kind: { type: "string", enum: ["model", "dataset"], description: "The repo's kind, as get_state gives it." },
        },
      },
      execute: (args) => App.page.readCard(args.repo_id, args.kind),
    };
  }

  static addAncestorAction() {
    return {
      name: "add_ancestor",
      description: "Call it only when the visitor asks for a trace or a check and the card, read with website_read_card, says the model was trained, fine-tuned, merged or distilled FROM a repo that the tags did not list. The page refuses unless the repo exists on the hub and evidence_quote is part of the child's card word for word and names the repo. On success it adds the repo and its own tag lineage one level, and the verdict updates. The visitor can remove it again. Never add benchmarks, comparisons, citations or similar models.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["child_id", "ancestor_id", "kind", "relation", "evidence_quote"],
        properties: {
          child_id: { type: "string", minLength: 3, maxLength: 200, description: "The model whose card names the ancestor; a repo id from get_state." },
          ancestor_id: { type: "string", minLength: 2, maxLength: 200, description: "The ancestor's hub repo id, as the card names it." },
          kind: { type: "string", enum: ["model", "dataset"], description: "Whether the ancestor is a model or a dataset." },
          relation: { type: "string", enum: ["finetune", "adapter", "merge", "quantized", "distilled", "continued-pretrain", "dataset"], description: "How the child came from it. A dataset uses dataset." },
          evidence_quote: { type: "string", minLength: 12, maxLength: 600, description: "The card sentence or line that says so, copied exactly from read_card output." },
        },
      },
      execute: (args) => App.page.addAncestor({
        childId: args.child_id,
        ancestorId: args.ancestor_id,
        kind: args.kind,
        relation: args.relation,
        evidenceQuote: args.evidence_quote,
      }),
    };
  }

  static removeAncestorAction() {
    return {
      name: "remove_ancestor",
      description: "Call it only when the visitor asks. Removes an ancestor that was added from a card, and what came in with it, then the verdict updates. Tag-based ancestors cannot be removed.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["ancestor_id"],
        properties: {
          ancestor_id: { type: "string", minLength: 2, maxLength: 200, description: "The repo id of an ancestor with card prose as its evidence, from get_state." },
        },
      },
      execute: (args) => App.page.removeAncestor(args.ancestor_id),
    };
  }

  static checkUseAction() {
    return {
      name: "check_use",
      description: "Give the verdict for the current lineage under one intended use, with its points: clause quotes and source links. Changes nothing on the page. Use it to compare uses without a new trace.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["use"],
        properties: {
          use: { type: "string", enum: USES, description: "closed, release or internal, as in trace_lineage." },
        },
      },
      execute: (args) => App.page.checkUse(args.use),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;

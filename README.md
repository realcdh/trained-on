# Trained On

A Hugging Face model card says one licence. The base models, merged parents and training datasets behind it each carry their own. Trained On walks that ancestry for a model id and an intended use, and shows where the label and the inherited terms disagree, with a verbatim clause quote and a source link for each point.

Not legal advice. Licence tags on the hub are self-declared.

## Why an agent

The hub's tags list only what the uploader wrote into the metadata. Some cards name more in prose ("fine-tuned on a mix of ...", "merged from X and Y"). Reading that is a language task, so an assistant (bring your own LLM key) reads cards and adds an ancestor only if the repo exists on the hub and the card sentence is quoted from the card (case and spacing aside). The deterministic trace works with no key at all.

## Run locally

```
node SKILL_DIR/scripts/serve_site.mjs . --port 8093    # SKILL_DIR = the agentify-website skill
# open http://127.0.0.1:8093/
node --test "tests/*.test.mjs"
```

No build step, no CDN, system fonts. Plain HTML, CSS and ES modules. After editing `trained_on.hocon`, `agent-manifest.json` or `bridge/bridge-actions.js`, run `node SKILL_DIR/scripts/build_network.mjs trained_on.hocon --manifest agent-manifest.json`.

## Network

Other agentic sites can call this one at `https://realcdh.github.io/trained-on/trained_on`. It calls one partner, LicenseLedger (`https://kevin9327.github.io/license-ledger/license_ledger`), to inspect an application's own repo, after the visitor agrees.

## Files

- `index.html`, `styles.css`, `app.js` (page object), `view.js`, `dom.js` — the page
- `hf.js` (hub client), `walk.js` (lineage walk, 4 levels, 25 repos), `card.js` (card lines, quote grounding), `rules.js` (verdict), `licenses.js` (clause table) — logic
- `site-actions.js`, `site.js`, `bridge/`, `trained_on.hocon`, `agent-manifest.json`, `runtime/` — the assistant
- `findings.html`, `census/` — the licence-drift census (script, CSV, summary)
- `data/licence_texts/`, `LICENSE-SOURCES.md` — licence texts read and where from
- `tests/` — 42 tests, no network
- `eval/` — the assistant evaluation: cases, Playwright runner, raw results, hand re-labels

## Tested models

Live against the hub on 2026-12-10: HuggingFaceH4/zephyr-7b-beta (Consistent), Vikhrmodels/Vikhr-Llama3.1-8B-Instruct-R-21-09-24 and hfl/llama-3-chinese-8b-instruct-v3 (Check these terms, Apache-2.0 label on a Llama fine-tune), unsloth/Llama-3.1-8B-Instruct, microsoft/UserLM-2.0, and a missing repo (error state).

The assistant was run in a real browser against a local open-weight model (mlx-community/Qwen3-14B-4bit through `mlx_lm.server`, OpenAI-compatible, no cloud key) on 11 Llama-3 fine-tunes (`eval/`). It added 10 of the 11 ancestors that those cards name only in prose, and no wrong ones; the tag walk alone reaches none of them. A regex over the same card lines (`eval/e2_regex_baseline.mjs`, no LLM) finds all 11 but also adds 25 ids that are not ancestors (benchmarks, siblings, quantized copies). 7 of 11 runs needed a "Yes, add them" follow-up. Labels were re-checked by hand after the run; against the first script-made labels the score was 9 of 16 with 1 wrong addition (`eval/e2_relabel.json` explains each change), and the instructions were tuned on one of the 11 cases first. A second, random draw of 30 census children (`eval/e2b_sample.json`, seed 20261212), labelled blind from the cards before any run (`eval/e2b_labels.json`), shows how rare the prose case is: 1 of 30 cards names ancestors only in prose, and 7 of 30 (that one included) describe training data with no repo id at all.

The bridge's `trace_lineage`, run over every census repo with a permissive label on a Llama or Gemma base (216), returned *Check these terms* for all 216 in 701 s (709 hub requests, `eval/e3_bridge_batch.mjs`); on the 29 permissive children of Apache bases it returned 23 *Consistent*, 5 *Unknown* (a dataset with no licence) and 1 *Check these terms* (an MIT-labelled merge with a Llama 3 parent).

`examples/model-shortlist/` is a page on a second origin that calls the bridge in a browser: hidden frame, handshake, catalog, then `trace_lineage` per model. Served on 127.0.0.1:8094 against the site on 127.0.0.1:8093, it got 9 answers for 9 models in 8 s (`eval/e4_cross_origin.mjs`, result in `eval/e4_cross_origin.json`). Open it with `?bridge=<url of bridge/action-bridge.html>` to point it at another copy of the site.

To run it yourself: start an OpenAI-compatible server on localhost that allows browser requests (the page's CSP allows only localhost and the listed providers), open "AI model settings", choose a custom endpoint, and set its base URL and model name.

## Limits

Public repos only; gated cards cannot be read. 4 levels and 25 repos. Hub rate limit is about 500 requests per 5 minutes per IP. Clauses are quoted only for licences whose text was read; others are marked unverified. A permissive label on a restrictive base is a flag to check, not a finding of breach.

## Licence

MIT. See `LICENSE`.

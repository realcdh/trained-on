// Reading model cards: which README lines talk about lineage, which repo ids they name, and
// the grounding check that every ancestor added from prose must pass. No model, no DOM.

import { looksLikeRepoId } from "./hf.js";

const LINEAGE_WORDS = /fine-?tun|trained (on|with|from)|training (data|set|mix)|dataset|\bmerge|merged|mergekit|based on|built (on|upon)|distill|derived|continued pre-?train|continual pre-?train|\bSFT\b|\bDPO\b|\bORPO\b|\bKTO\b|data mix|initialized from|initialised from|starting from|starting point|parent model|base model|checkpoint/i;

const STOP_TOKENS = new Set([
  "and/or", "w/o", "i/o", "input/output", "train/test", "he/she", "yes/no", "true/false", "on/off", "read/write",
  "pre/post", "s/he", "either/or", "n/a", "tcp/ip", "ci/cd", "gpu/cpu", "cpu/gpu",
]);
const FILE_ENDINGS = /\.(md|png|jpe?g|gif|svg|json|jsonl|py|txt|csv|yaml|yml|bin|safetensors|gguf|pdf|html?|js|ts|sh|ipynb|zip|tar|gz|com|org|net|io|ai|dev|app|co)$/i;
export const MAX_CARD_CHARS = 3000;
export const MAX_README_CHARS = 400000;

/**
 * List hub-looking ids in one line of a card.
 *
 * Reads huggingface.co links (models and datasets) and bare owner/name tokens. Other URLs are
 * ignored. A candidate is only a guess: it counts as an ancestor only after it resolves on the
 * hub and a quote from the card backs it.
 *
 * :param line: One README line.
 * :return: A list of {id, kind} with kind "model", "dataset" or "unknown".
 */
export function candidateIds(line) {
  const found = new Map();
  let rest = line;
  rest = rest.replace(/https?:\/\/(?:www\.)?huggingface\.co\/(datasets\/)?([\w.-]+\/[\w.-]+)/gi, (all, ds, id) => {
    const clean = id.replace(/[.,;:)\]]+$/, "");
    if (!/^(spaces|docs|blog|papers|collections)\//i.test(`${ds || ""}${clean}`)) {
      found.set(clean, { id: clean, kind: ds ? "dataset" : "model" });
    }
    return " ";
  });
  rest = rest.replace(/https?:\/\/\S+/gi, " ");
  for (const match of rest.matchAll(/(^|[^\w./@:-])([A-Za-z0-9][\w.-]{1,40}\/[A-Za-z0-9][\w.-]{1,90})(?![\w/-])/g)) {
    const token = match[2].replace(/[.,;:]+$/, "");
    const lower = token.toLowerCase();
    if (STOP_TOKENS.has(lower) || FILE_ENDINGS.test(token) || /\.\./.test(token) || /^\d+(\.\d+)?\//.test(token)) {
      continue;
    }
    if (looksLikeRepoId(token) && !found.has(token)) {
      found.set(token, { id: token, kind: "unknown" });
    }
  }
  return [...found.values()];
}

/**
 * Pick the lines of a README that bear on lineage.
 *
 * Keeps lines with a lineage word or a hub-looking id, numbered from 1, each cut at 300
 * characters, until 3,000 characters are used.
 *
 * :param readme: The README text.
 * :return: {lines: [{n, text, ids, section?}], chars, truncated, totalLines}. section is the
 *   nearest markdown heading above the line, such as "Training data".
 */
export function lineageLines(readme) {
  const all = readme.slice(0, MAX_README_CHARS).split(/\r?\n/);
  const lines = [];
  let chars = 0;
  let truncated = false;
  let section = "";
  for (let index = 0; index < all.length; index += 1) {
    const raw = all[index].trim();
    if (!raw) {
      continue;
    }
    const heading = raw.match(/^#{1,6}\s+(.+)$/);
    if (heading) {
      section = heading[1].replace(/[*_`]/g, "").trim().slice(0, 80);
    }
    const ids = candidateIds(raw);
    if (!LINEAGE_WORDS.test(raw) && !ids.length) {
      continue;
    }
    const text = raw.length > 300 ? `${raw.slice(0, 297)}...` : raw;
    if (chars + text.length > MAX_CARD_CHARS) {
      truncated = true;
      break;
    }
    chars += text.length;
    const line = { n: index + 1, text, ids: ids.map((item) => item.id) };
    if (section && !heading) {
      line.section = section;
    }
    lines.push(line);
  }
  return { lines, chars, truncated, totalLines: all.length };
}

function fold(text) {
  return text.replace(/[‘’]/g, "'").replace(/[“”]/g, "\"").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * The grounding check for an ancestor taken from a card's prose.
 *
 * The quote must be a verbatim part of the card (case and spacing folded), at least 12
 * characters, and must name the ancestor: its full id or its repo name.
 *
 * :param readme: The child's README.
 * :param quote: The quote the caller gives as evidence.
 * :param ancestorId: The ancestor's hub id.
 * :return: {ok: true} or {ok: false, reason}.
 */
export function groundQuote(readme, quote, ancestorId) {
  const folded = fold(String(quote ?? ""));
  if (folded.length < 12) {
    return { ok: false, reason: "The evidence quote is too short. Quote the sentence from the card that names the ancestor (at least 12 characters)." };
  }
  if (folded.length > 600) {
    return { ok: false, reason: "The evidence quote is too long. Quote the one sentence or line that names the ancestor (up to 600 characters)." };
  }
  if (!fold(readme).includes(folded)) {
    return { ok: false, reason: "The evidence quote is not in the card. Copy a sentence from the read_card result exactly." };
  }
  const name = fold(ancestorId.split("/").pop());
  if (!folded.includes(fold(ancestorId)) && !folded.includes(name)) {
    return { ok: false, reason: `The quote does not name ${ancestorId}. Quote the part of the card that mentions it.` };
  }
  return { ok: true };
}

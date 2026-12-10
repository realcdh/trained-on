// Hugging Face Hub client: public, keyless reads only. No DOM, so the page, the tests and the
// action bridge (which runs in a hidden frame with no page) all use it.
//
// Every call returns {ok: true, data} or {ok: false, status, reason}. A model that is gated,
// private, missing or unreachable becomes a node marked "not readable": the tool never guesses.

export const HUB = "https://huggingface.co";

const ID_PATTERN = /^[A-Za-z0-9][\w.-]{0,95}(\/[A-Za-z0-9][\w.-]{0,95})?$/;

/**
 * Turn what a visitor typed into a hub repo id.
 *
 * :param input: "owner/name" or a huggingface.co URL for a model.
 * :return: {ok: true, id} or {ok: false, reason}.
 */
export function parseModelId(input) {
  let text = String(input ?? "").trim();
  if (!text) {
    return { ok: false, reason: "Enter a model id such as HuggingFaceH4/zephyr-7b-beta." };
  }
  const url = /^https?:\/\/(?:www\.)?huggingface\.co\/(.+)$/i.exec(text);
  if (url) {
    const path = url[1].split(/[?#]/)[0].replace(/\/+$/, "");
    if (/^(datasets|spaces|collections|papers|blog|docs)\//i.test(path)) {
      return { ok: false, reason: "That link is not a model page. Trace starts from a model." };
    }
    text = path.split("/").slice(0, 2).join("/");
  } else if (/^https?:\/\//i.test(text)) {
    return { ok: false, reason: "Only huggingface.co links work here. Paste owner/name or a model page link." };
  }
  text = text.replace(/\/+$/, "");
  if (!ID_PATTERN.test(text) || !text.includes("/")) {
    return { ok: false, reason: `"${text.slice(0, 60)}" is not a model id. Use owner/name, for example HuggingFaceH4/zephyr-7b-beta.` };
  }
  return { ok: true, id: text };
}

/** True when a string looks like a hub repo id. */
export function looksLikeRepoId(text) {
  return typeof text === "string" && ID_PATTERN.test(text);
}

/** Split a `license` value that may be a string, a list or missing. */
function firstString(value) {
  if (Array.isArray(value)) {
    return value.find((item) => typeof item === "string") || null;
  }
  return typeof value === "string" ? value : null;
}

function asList(value) {
  if (Array.isArray(value)) {
    return value.filter((item) => typeof item === "string");
  }
  return typeof value === "string" ? [value] : [];
}

/**
 * Read what the walk needs from a hub model or dataset record.
 *
 * :param json: The `/api/models/{id}` or `/api/datasets/{id}` record.
 * :return: Id, declared licence, gated flag, base models with relations, and dataset ids.
 */
export function parseMeta(json) {
  const card = json.cardData || {};
  const tags = Array.isArray(json.tags) ? json.tags : [];
  let license = firstString(card.license);
  if (!license) {
    const tag = tags.find((t) => typeof t === "string" && t.startsWith("license:"));
    license = tag ? tag.slice("license:".length) : null;
  }
  // Hub ids are case-insensitive, so two spellings of one id are one ancestor.
  const bases = new Map();
  const addBase = (id, relation, via) => {
    if (!bases.has(id.toLowerCase())) {
      bases.set(id.toLowerCase(), { id, relation, via });
    }
  };
  for (const tag of tags) {
    const typed = /^base_model:(finetune|adapter|merge|quantized):(.+)$/.exec(tag);
    if (typed) {
      addBase(typed[2], typed[1], tag);
    }
  }
  for (const tag of tags) {
    const plain = /^base_model:(?!(?:finetune|adapter|merge|quantized):)(.+)$/.exec(tag);
    if (plain) {
      addBase(plain[1], "base", tag);
    }
  }
  for (const id of asList(card.base_model)) {
    if (looksLikeRepoId(id) && id.includes("/")) {
      addBase(id, "base", "card metadata: base_model");
    }
  }
  const datasets = new Map();
  const addDataset = (id, via) => {
    if (!datasets.has(id.toLowerCase())) {
      datasets.set(id.toLowerCase(), { id, relation: "dataset", via });
    }
  };
  for (const tag of tags) {
    const match = /^dataset:(.+)$/.exec(tag);
    if (match) {
      addDataset(match[1], tag);
    }
  }
  for (const id of asList(card.datasets)) {
    if (looksLikeRepoId(id)) {
      addDataset(id, "card metadata: datasets");
    }
  }
  return {
    id: json.id || json.modelId || null,
    license: license ? license.toLowerCase() : null,
    licenseName: typeof card.license_name === "string" ? card.license_name : "",
    licenseLink: typeof card.license_link === "string" ? card.license_link : "",
    gated: json.gated || false,
    private: Boolean(json.private),
    downloads: typeof json.downloads === "number" ? json.downloads : null,
    bases: [...bases.values()],
    datasets: [...datasets.values()],
  };
}

/**
 * Keyless client with a per-instance cache and a request counter.
 */
export class HubClient {
  /**
   * :param fetchFn: Replaces fetch, for tests. Called as fetchFn(url, init).
   * :param timeoutMs: Per-request timeout.
   */
  constructor(fetchFn = null, timeoutMs = 20000) {
    this.fetchFn = fetchFn;
    this.timeoutMs = timeoutMs;
    this.cache = new Map();
    this.requests = 0;
  }

  /** Fetch with a timeout; returns {status, text} or throws. */
  async #get(url) {
    const fetchFn = this.fetchFn || globalThis.fetch;
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : null;
    try {
      this.requests += 1;
      const response = await fetchFn(url, controller ? { signal: controller.signal } : {});
      const text = await response.text();
      return { status: response.status, text };
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  static failure(status, what) {
    if (status === 401 || status === 403) {
      return { ok: false, status, reason: `${what} is not public: it does not exist, or it is gated or private. The hub gives no public record of it.` };
    }
    if (status === 404) {
      return { ok: false, status, reason: `${what} was not found on the hub.` };
    }
    if (status === 429) {
      return { ok: false, status, reason: "The hub's rate limit was reached (500 requests per 5 minutes). Wait a few minutes and try again." };
    }
    return { ok: false, status, reason: `The hub answered HTTP ${status} for ${what}.` };
  }

  async #cached(key, loader) {
    if (!this.cache.has(key)) {
      this.cache.set(key, loader());
    }
    const result = await this.cache.get(key);
    if (!result.ok && (result.status === 0 || result.status === 429)) {
      this.cache.delete(key);
    }
    return result;
  }

  /**
   * Load a model's or dataset's metadata.
   *
   * :param kind: "model" or "dataset".
   * :param id: The repo id.
   * :return: {ok, data: parseMeta(...)} or a failure.
   */
  meta(kind, id) {
    const path = kind === "dataset" ? `/api/datasets/${id}` : `/api/models/${id}`;
    return this.#cached(`${kind}:${id}`, async () => {
      try {
        const { status, text } = await this.#get(`${HUB}${path}`);
        if (status !== 200) {
          return HubClient.failure(status, `${kind} ${id}`);
        }
        return { ok: true, data: parseMeta(JSON.parse(text)) };
      } catch (error) {
        return { ok: false, status: 0, reason: "Could not reach huggingface.co. Check the connection and try again." };
      }
    });
  }

  /**
   * Load a README as text.
   *
   * :return: {ok, data: text} or a failure (gated repos answer 401).
   */
  readme(kind, id) {
    const path = kind === "dataset" ? `/datasets/${id}/raw/main/README.md` : `/${id}/raw/main/README.md`;
    return this.#cached(`readme:${kind}:${id}`, async () => {
      try {
        const { status, text } = await this.#get(`${HUB}${path}`);
        if (status !== 200) {
          return HubClient.failure(status, `the card of ${kind} ${id}`);
        }
        return { ok: true, data: text };
      } catch (error) {
        return { ok: false, status: 0, reason: "Could not reach huggingface.co. Check the connection and try again." };
      }
    });
  }
}

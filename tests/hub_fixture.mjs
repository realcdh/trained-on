// A fake Hugging Face Hub for tests: models, datasets and READMEs as plain objects, served
// through a fetch stand-in that answers like the real API (200, 401 for gated or missing, 404).

export const README_ROOT = `---
license: apache-2.0
base_model: meta-llama/Llama-3.1-8B-Instruct
datasets:
- acme/chat-data
---
# Chat 7B

Chat 7B is fine-tuned from Llama 3.1 8B Instruct.
We also trained on a mix that includes acme/prose-only-data, which is not listed in the metadata.
We compared it against other/competitor-70b on MT-Bench; it scores lower.
See https://github.com/acme/chat-7b/blob/main/train.py for the training code.
Hardware: 8/16 A100 GPUs, w/o quantization.
`;

export const HUB_DATA = {
  models: {
    "acme/chat-7b": {
      id: "acme/chat-7b",
      tags: ["base_model:meta-llama/Llama-3.1-8B-Instruct", "base_model:finetune:meta-llama/Llama-3.1-8B-Instruct", "dataset:acme/chat-data", "license:apache-2.0"],
      cardData: { license: "apache-2.0", base_model: "meta-llama/Llama-3.1-8B-Instruct", datasets: ["acme/chat-data"] },
      gated: false,
    },
    "meta-llama/Llama-3.1-8B-Instruct": {
      id: "meta-llama/Llama-3.1-8B-Instruct",
      tags: ["base_model:meta-llama/Llama-3.1-8B", "base_model:finetune:meta-llama/Llama-3.1-8B", "license:llama3.1"],
      cardData: { license: "llama3.1" },
      gated: "manual",
    },
    "meta-llama/Llama-3.1-8B": {
      id: "meta-llama/Llama-3.1-8B", tags: ["license:llama3.1"], cardData: { license: "llama3.1" }, gated: "manual",
    },
    "other/competitor-70b": { id: "other/competitor-70b", tags: ["license:apache-2.0"], cardData: { license: "apache-2.0" }, gated: false },
    "acme/merge-x": {
      id: "acme/merge-x",
      tags: ["base_model:merge:acme/p1", "base_model:merge:acme/p2", "base_model:acme/p1", "base_model:acme/p2"],
      cardData: {},
      gated: false,
    },
    "acme/p1": { id: "acme/p1", tags: ["license:cc-by-nc-4.0"], cardData: { license: "cc-by-nc-4.0" }, gated: false },
    "acme/p2": { id: "acme/p2", tags: [], cardData: {}, gated: false },
    "acme/loop-a": { id: "acme/loop-a", tags: ["base_model:finetune:acme/loop-b", "license:mit"], cardData: { license: "mit" }, gated: false },
    "acme/loop-b": { id: "acme/loop-b", tags: ["base_model:finetune:acme/loop-a", "license:mit"], cardData: { license: "mit" }, gated: false },
    "acme/wide": {
      id: "acme/wide",
      tags: [...Array.from({ length: 40 }, (_, i) => `dataset:acme/ds-${i}`), "license:mit"],
      cardData: { license: "mit" },
      gated: false,
    },
    "acme/other-lic": {
      id: "acme/other-lic", tags: ["license:other"], cardData: { license: "other", license_name: "llama3.1", license_link: "LICENSE" }, gated: false,
    },
    "acme/odd-lic": { id: "acme/odd-lic", tags: ["license:other"], cardData: { license: "other", license_name: "acme-custom", license_link: "https://acme.example/lic" }, gated: false },
  },
  datasets: {
    "acme/chat-data": { id: "acme/chat-data", tags: ["license:cc-by-nc-4.0"], cardData: { license: "cc-by-nc-4.0" } },
    "acme/prose-only-data": { id: "acme/prose-only-data", tags: ["license:mit"], cardData: { license: "mit" } },
  },
  readmes: {
    "model:acme/chat-7b": README_ROOT,
    "model:acme/merge-x": "# merge-x\nThis is a merge of acme/p1 and acme/p2 made with mergekit.\n",
  },
};

for (let i = 0; i < 40; i += 1) {
  HUB_DATA.datasets[`acme/ds-${i}`] = { id: `acme/ds-${i}`, tags: ["license:mit"], cardData: { license: "mit" } };
}
for (let i = 0; i < 7; i += 1) {
  HUB_DATA.models[`acme/deep-${i}`] = {
    id: `acme/deep-${i}`,
    tags: i < 6 ? [`base_model:finetune:acme/deep-${i + 1}`, "license:mit"] : ["license:mit"],
    cardData: { license: "mit" },
    gated: false,
  };
}

/**
 * Make a fetch stand-in over the fake hub.
 *
 * :param data: Fixture data, HUB_DATA by default.
 * :return: {fetch, calls} where calls lists the URLs requested.
 */
export function makeHub(data = HUB_DATA) {
  const calls = [];
  const respond = (status, body) => ({
    status,
    ok: status === 200,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    json: async () => body,
  });
  async function fetchStandIn(url) {
    calls.push(String(url));
    const path = String(url).replace("https://huggingface.co", "");
    let match = /^\/api\/models\/(.+)$/.exec(path);
    if (match) {
      const record = data.models[match[1]];
      return record ? respond(200, record) : respond(401, { error: "Invalid username or password." });
    }
    match = /^\/api\/datasets\/(.+)$/.exec(path);
    if (match) {
      const record = data.datasets[match[1]];
      return record ? respond(200, record) : respond(401, { error: "Invalid username or password." });
    }
    match = /^\/datasets\/(.+)\/raw\/main\/README\.md$/.exec(path);
    if (match) {
      const text = data.readmes[`dataset:${match[1]}`];
      return text === undefined ? respond(404, "Entry not found") : respond(200, text);
    }
    match = /^\/(.+)\/raw\/main\/README\.md$/.exec(path);
    if (match) {
      const record = data.models[match[1]];
      if (record && record.gated) {
        return respond(401, "Access to model is restricted");
      }
      const text = data.readmes[`model:${match[1]}`];
      return text === undefined ? respond(404, "Entry not found") : respond(200, text);
    }
    return respond(404, "unknown path");
  }
  return { fetch: fetchStandIn, calls };
}

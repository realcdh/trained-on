// Licence clause table. One entry per licence id seen on the Hugging Face Hub.
//
// Every "found" field carries a verbatim quote (25 words or fewer) from the licence text we
// fetched from its canonical source on 2026-12-10, and the source URL. Copies of those texts
// are in data/licence_texts/, and tests/licenses.test.mjs checks each quote against them.
// A field is one of:
//   {status: "found", value, quote}   read in the text
//   {status: "absent"}                the text was read and has no such clause
//   {status: "unverified"}            we did not read a text for this licence: nothing is claimed
// Quotes use straight quotation marks and apostrophes; the tests compare after folding the
// text's curly ones.
//
// Not legal advice. Licence ids on the hub are self-declared by the uploader.

const VERIFIED_ON = "2026-12-10";

/** A field read in the text. */
function found(value, quote) {
  return { status: "found", value, quote };
}

/** A field the text was read for and does not have. */
const ABSENT = { status: "absent" };

/** A field nobody has read. */
const UNVERIFIED = { status: "unverified" };

const FIELDS = [
  "commercial", "attribution", "naming", "shareAlike", "useRestrictions",
  "mauThreshold", "redistributionNotice", "outputsToTrainModels",
];

/** An entry whose text we did not read: nothing but its id is claimed. */
function unverified(id, label) {
  const entry = {
    id, label, class: "unverified", family: id, verifiedOn: null, sourceUrl: null, textFile: null,
    extra: [],
  };
  for (const field of FIELDS) {
    entry[field] = UNVERIFIED;
  }
  return entry;
}

const RAIL_QUOTES = {
  commercial: found(
    "yes",
    "grants to You a perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable copyright license to reproduce, prepare, publicly display, publicly perform, sublicense, and distribute",
  ),
  attribution: found(
    "keep copyright, patent, trademark and attribution notices",
    "You must retain all copyright, patent, trademark, and attribution notices",
  ),
  naming: ABSENT,
  shareAlike: ABSENT,
  useRestrictions: found(
    "use restrictions (Attachment A) must be passed on in your own licence or terms",
    "Use-based restrictions as referenced in paragraph 5 MUST be included as an enforceable provision by You in any type of legal agreement",
  ),
  mauThreshold: ABSENT,
  redistributionNotice: found(
    "give recipients a copy of the licence",
    "You must give any Third Party recipients of the Model or Derivatives of the Model a copy of this License",
  ),
  outputsToTrainModels: ABSENT,
};

function llamaEntry(id, label, textFile, sourceUrl, spec) {
  return {
    id, label, class: "custom", family: "llama", verifiedOn: VERIFIED_ON, sourceUrl, textFile,
    commercial: found(
      "conditional",
      spec.mauQuote,
    ),
    attribution: found(spec.attributionValue, spec.attributionQuote),
    naming: spec.naming,
    shareAlike: ABSENT,
    useRestrictions: found(
      "your use must follow Meta's Acceptable Use Policy, incorporated by reference",
      "adhere to the Acceptable Use Policy for the Llama Materials",
    ),
    mauThreshold: found("700 million monthly active users", spec.mauQuote),
    redistributionNotice: found(
      "ship a copy of the agreement and the Notice file with what you distribute",
      spec.redistributionQuote,
    ),
    outputsToTrainModels: spec.outputs,
    extra: [],
  };
}

const LLAMA_MAU = "is greater than 700 million monthly active users in the preceding calendar month, you must request a license from Meta";

export const LICENSES = {
  "apache-2.0": {
    id: "apache-2.0", label: "Apache License 2.0", class: "permissive", family: "apache",
    verifiedOn: VERIFIED_ON, sourceUrl: "https://www.apache.org/licenses/LICENSE-2.0.txt",
    textFile: "apache-2.0.txt",
    commercial: found(
      "yes",
      "grants to You a perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable copyright license to reproduce, prepare Derivative Works of",
    ),
    attribution: found(
      "give recipients a copy of the licence and keep notices",
      "You must give any other recipients of the Work or Derivative Works a copy of this License",
    ),
    naming: ABSENT, shareAlike: ABSENT, useRestrictions: ABSENT, mauThreshold: ABSENT,
    redistributionNotice: found(
      "mark modified files",
      "You must cause any modified files to carry prominent notices stating that You changed the files",
    ),
    outputsToTrainModels: ABSENT, extra: [],
  },

  "mit": {
    id: "mit", label: "MIT License", class: "permissive", family: "mit",
    verifiedOn: VERIFIED_ON, sourceUrl: "https://raw.githubusercontent.com/spdx/license-list-data/main/text/MIT.txt",
    textFile: "mit.txt",
    commercial: found(
      "yes",
      "to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies",
    ),
    attribution: found(
      "keep the copyright and permission notice in all copies",
      "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.",
    ),
    naming: ABSENT, shareAlike: ABSENT, useRestrictions: ABSENT, mauThreshold: ABSENT,
    redistributionNotice: ABSENT, outputsToTrainModels: ABSENT, extra: [],
  },

  "bsd-3-clause": {
    id: "bsd-3-clause", label: "BSD 3-Clause License", class: "permissive", family: "bsd",
    verifiedOn: VERIFIED_ON, sourceUrl: "https://raw.githubusercontent.com/spdx/license-list-data/main/text/BSD-3-Clause.txt",
    textFile: "bsd-3-clause.txt",
    commercial: found(
      "yes",
      "Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met",
    ),
    attribution: found(
      "reproduce the copyright notice, conditions and disclaimer",
      "Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer",
    ),
    naming: found(
      "no endorsement with the copyright holder's name",
      "Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products",
    ),
    shareAlike: ABSENT, useRestrictions: ABSENT, mauThreshold: ABSENT,
    redistributionNotice: ABSENT, outputsToTrainModels: ABSENT, extra: [],
  },

  "cc-by-4.0": {
    id: "cc-by-4.0", label: "Creative Commons Attribution 4.0", class: "permissive", family: "cc",
    verifiedOn: VERIFIED_ON, sourceUrl: "https://creativecommons.org/licenses/by/4.0/legalcode.en",
    textFile: "cc-by-4.0.txt",
    commercial: found("yes", "produce, reproduce, and Share Adapted Material."),
    attribution: found(
      "credit the creator, say if you changed it, link the licence",
      "indicate if You modified the Licensed Material and retain an indication of any previous modifications",
    ),
    naming: ABSENT, shareAlike: ABSENT, useRestrictions: ABSENT, mauThreshold: ABSENT,
    redistributionNotice: found(
      "include the licence text or a link to it",
      "include the text of, or the URI or hyperlink to, this Public License",
    ),
    outputsToTrainModels: ABSENT, extra: [],
  },

  "cc-by-sa-4.0": {
    id: "cc-by-sa-4.0", label: "Creative Commons Attribution-ShareAlike 4.0", class: "copyleft", family: "cc",
    verifiedOn: VERIFIED_ON, sourceUrl: "https://creativecommons.org/licenses/by-sa/4.0/legalcode.en",
    textFile: "cc-by-sa-4.0.txt",
    commercial: found("yes", "produce, reproduce, and Share Adapted Material."),
    attribution: found(
      "credit the creator, say if you changed it, link the licence",
      "indicate if You modified the Licensed Material and retain an indication of any previous modifications",
    ),
    naming: ABSENT,
    shareAlike: found(
      "adapted material must carry the same licence elements",
      "The Adapter's License You apply must be a Creative Commons license with the same License Elements, this version or later",
    ),
    useRestrictions: found(
      "no extra terms on adapted material",
      "You may not offer or impose any additional or different terms or conditions on, or apply any Effective Technological Measures",
    ),
    mauThreshold: ABSENT,
    redistributionNotice: found(
      "include the licence text or a link to it",
      "You must include the text of, or the URI or hyperlink to, the Adapter's License You apply.",
    ),
    outputsToTrainModels: ABSENT, extra: [],
  },

  "cc-by-nc-4.0": {
    id: "cc-by-nc-4.0", label: "Creative Commons Attribution-NonCommercial 4.0", class: "nc", family: "cc",
    verifiedOn: VERIFIED_ON, sourceUrl: "https://creativecommons.org/licenses/by-nc/4.0/legalcode.en",
    textFile: "cc-by-nc-4.0.txt",
    commercial: found(
      "no",
      "reproduce and Share the Licensed Material, in whole or in part, for NonCommercial purposes only",
    ),
    attribution: found(
      "credit the creator, say if you changed it, link the licence",
      "indicate if You modified the Licensed Material and retain an indication of any previous modifications",
    ),
    naming: ABSENT, shareAlike: ABSENT, useRestrictions: ABSENT, mauThreshold: ABSENT,
    redistributionNotice: found(
      "include the licence text or a link to it",
      "include the text of, or the URI or hyperlink to, this Public License",
    ),
    outputsToTrainModels: ABSENT,
    extra: [{
      label: "What NonCommercial means",
      quote: "means not primarily intended for or directed towards commercial advantage or monetary compensation",
    }],
  },

  "cc-by-nc-sa-4.0": {
    id: "cc-by-nc-sa-4.0", label: "Creative Commons Attribution-NonCommercial-ShareAlike 4.0", class: "nc",
    family: "cc", verifiedOn: VERIFIED_ON, sourceUrl: "https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.en",
    textFile: "cc-by-nc-sa-4.0.txt",
    commercial: found(
      "no",
      "reproduce and Share the Licensed Material, in whole or in part, for NonCommercial purposes only",
    ),
    attribution: found(
      "credit the creator, say if you changed it, link the licence",
      "indicate if You modified the Licensed Material and retain an indication of any previous modifications",
    ),
    naming: ABSENT,
    shareAlike: found(
      "adapted material must carry the same licence elements",
      "The Adapter's License You apply must be a Creative Commons license with the same License Elements, this version or later",
    ),
    useRestrictions: found(
      "no extra terms on adapted material",
      "You may not offer or impose any additional or different terms or conditions on, or apply any Effective Technological Measures",
    ),
    mauThreshold: ABSENT,
    redistributionNotice: found(
      "include the licence text or a link to it",
      "include the text of, or the URI or hyperlink to, this Public License",
    ),
    outputsToTrainModels: ABSENT,
    extra: [{
      label: "What NonCommercial means",
      quote: "means not primarily intended for or directed towards commercial advantage or monetary compensation",
    }],
  },

  "cc-by-nc-nd-4.0": {
    id: "cc-by-nc-nd-4.0", label: "Creative Commons Attribution-NonCommercial-NoDerivatives 4.0", class: "nc",
    family: "cc", verifiedOn: VERIFIED_ON, sourceUrl: "https://creativecommons.org/licenses/by-nc-nd/4.0/legalcode.en",
    textFile: "cc-by-nc-nd-4.0.txt",
    commercial: found(
      "no",
      "reproduce and Share the Licensed Material, in whole or in part, for NonCommercial purposes only",
    ),
    attribution: found(
      "credit the creator, say if you changed it, link the licence",
      "indicate if You modified the Licensed Material and retain an indication of any previous modifications",
    ),
    naming: ABSENT, shareAlike: ABSENT,
    useRestrictions: found(
      "adapted material may not be shared",
      "For the avoidance of doubt, You do not have permission under this Public License to Share Adapted Material.",
    ),
    mauThreshold: ABSENT,
    redistributionNotice: found(
      "include the licence text or a link to it",
      "include the text of, or the URI or hyperlink to, this Public License",
    ),
    outputsToTrainModels: ABSENT,
    extra: [{
      label: "What NonCommercial means",
      quote: "means not primarily intended for or directed towards commercial advantage or monetary compensation",
    }],
  },

  "llama2": llamaEntry("llama2", "Llama 2 Community License", "llama2.txt",
    "https://raw.githubusercontent.com/meta-llama/llama/main/LICENSE", {
      mauQuote: LLAMA_MAU,
      attributionValue: "keep the Llama 2 attribution notice in a Notice file",
      attributionQuote: "You must retain in all copies of the Llama Materials that you distribute the following attribution notice",
      naming: ABSENT,
      redistributionQuote: "you shall provide a copy of this Agreement to such third party",
      outputs: found(
        "outputs may not be used to improve another large language model",
        "You will not use the Llama Materials or any output or results of the Llama Materials to improve any other large language model",
      ),
    }),

  "llama3": llamaEntry("llama3", "Meta Llama 3 Community License", "llama3.txt",
    "https://www.llama.com/llama3/license/", {
      mauQuote: LLAMA_MAU,
      attributionValue: "show \"Built with Meta Llama 3\" and keep the Notice file",
      attributionQuote: "prominently display \"Built with Meta Llama 3\" on a related website, user interface, blogpost, about page, or product documentation",
      naming: found(
        "a model trained or tuned from it must start with \"Llama 3\"",
        "you shall also include \"Llama 3\" at the beginning of any such AI model name",
      ),
      redistributionQuote: "provide a copy of this Agreement with any such Llama Materials",
      outputs: found(
        "outputs may not be used to improve another large language model",
        "You will not use the Llama Materials or any output or results of the Llama Materials to improve any other large language model",
      ),
    }),

  "llama3.1": llamaEntry("llama3.1", "Llama 3.1 Community License", "llama3.1.txt",
    "https://www.llama.com/llama3_1/license/", {
      mauQuote: LLAMA_MAU,
      attributionValue: "show \"Built with Llama\" and keep the Notice file",
      attributionQuote: "prominently display \"Built with Llama\" on a related website, user interface, blogpost, about page, or product documentation",
      naming: found(
        "a model trained or tuned from it, or from its outputs, must start with \"Llama\"",
        "you shall also include \"Llama\" at the beginning of any such AI model name",
      ),
      redistributionQuote: "provide a copy of this Agreement with any such Llama Materials",
      outputs: ABSENT,
    }),

  "llama3.2": llamaEntry("llama3.2", "Llama 3.2 Community License", "llama3.2.txt",
    "https://www.llama.com/llama3_2/license/", {
      mauQuote: LLAMA_MAU,
      attributionValue: "show \"Built with Llama\" and keep the Notice file",
      attributionQuote: "prominently display \"Built with Llama\" on a related website, user interface, blogpost, about page, or product documentation",
      naming: found(
        "a model trained or tuned from it, or from its outputs, must start with \"Llama\"",
        "you shall also include \"Llama\" at the beginning of any such AI model name",
      ),
      redistributionQuote: "provide a copy of this Agreement with any such Llama Materials",
      outputs: ABSENT,
    }),

  "llama3.3": llamaEntry("llama3.3", "Llama 3.3 Community License", "llama3.3.txt",
    "https://www.llama.com/llama3_3/license/", {
      mauQuote: LLAMA_MAU,
      attributionValue: "show \"Built with Llama\" and keep the Notice file",
      attributionQuote: "prominently display \"Built with Llama\" on a related website, user interface, blogpost, about page, or product documentation",
      naming: found(
        "a model trained or tuned from it, or from its outputs, must start with \"Llama\"",
        "you shall also include \"Llama\" at the beginning of any such AI model name",
      ),
      redistributionQuote: "provide a copy of this Agreement with any such Llama Materials",
      outputs: ABSENT,
    }),

  "llama4": llamaEntry("llama4", "Llama 4 Community License", "llama4.txt",
    "https://www.llama.com/llama4/license/", {
      mauQuote: LLAMA_MAU,
      attributionValue: "show \"Built with Llama\" and keep the Notice file",
      attributionQuote: "prominently display \"Built with Llama\" on a related website, user interface, blogpost, about page, or product documentation",
      naming: found(
        "a model trained or tuned from it, or from its outputs, must start with \"Llama\"",
        "you shall also include \"Llama\" at the beginning of any such AI model name",
      ),
      redistributionQuote: "provide a copy of this Agreement with any such Llama Materials",
      outputs: ABSENT,
    }),

  "gemma": {
    id: "gemma", label: "Gemma Terms of Use", class: "custom", family: "gemma",
    verifiedOn: VERIFIED_ON, sourceUrl: "https://ai.google.dev/gemma/terms", textFile: "gemma.txt",
    commercial: ABSENT,
    attribution: found(
      "mark modified files",
      "You must cause any modified files to carry prominent notices stating that you modified the files.",
    ),
    naming: ABSENT, shareAlike: ABSENT,
    useRestrictions: found(
      "the Prohibited Use Policy must be passed on to your users in your own terms",
      "You must include the use restrictions referenced in Section 3.2 as an enforceable provision in any agreement",
    ),
    mauThreshold: ABSENT,
    redistributionNotice: found(
      "give recipients a copy of the terms and keep the Notice text",
      "You must provide all third party recipients of Gemma or Model Derivatives a copy of this Agreement.",
    ),
    outputsToTrainModels: ABSENT,
    extra: [
      {
        label: "A hosted service counts as Distribution",
        quote: "providing or making Gemma or its functionality available as a hosted service via API, web access, or any other electronic or remote means",
      },
      {
        label: "Prohibited uses",
        quote: "for the restricted uses set forth in the Gemma Prohibited Use Policy",
      },
    ],
  },

  "qwen": {
    id: "qwen", label: "Qwen LICENSE AGREEMENT", class: "custom", family: "qwen",
    verifiedOn: VERIFIED_ON,
    sourceUrl: "https://huggingface.co/Qwen/Qwen2.5-72B-Instruct/raw/main/LICENSE", textFile: "qwen.txt",
    commercial: found(
      "conditional",
      "your product or service has more than 100 million monthly active users, you shall request a license from us",
    ),
    attribution: found(
      "keep the Qwen attribution notice in a Notice file",
      "You shall retain in all copies of the Materials that you distribute the following attribution notices",
    ),
    naming: found(
      "show \"Built with Qwen\" or \"Improved using Qwen\" for a model made with it",
      "you shall prominently display \"Built with Qwen\" or \"Improved using Qwen\" in the related product documentation",
    ),
    shareAlike: ABSENT,
    useRestrictions: found(
      "export controls and applicable law",
      "You shall comply with applicable laws and regulations in your use of the Materials.",
    ),
    mauThreshold: found(
      "100 million monthly active users",
      "your product or service has more than 100 million monthly active users, you shall request a license from us",
    ),
    redistributionNotice: found(
      "give recipients a copy of the agreement",
      "You shall give any other recipients of the Materials or derivative works a copy of this Agreement",
    ),
    outputsToTrainModels: ABSENT, extra: [],
  },

  "deepseek": {
    id: "deepseek", label: "DeepSeek License Agreement", class: "custom", family: "deepseek",
    verifiedOn: VERIFIED_ON,
    sourceUrl: "https://raw.githubusercontent.com/deepseek-ai/DeepSeek-LLM/main/LICENSE-MODEL",
    textFile: "deepseek.txt",
    commercial: found(
      "yes",
      "grants to You a perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable copyright license to reproduce, prepare, publicly display, publicly perform, sublicense, and distribute",
    ),
    attribution: RAIL_QUOTES.attribution, naming: ABSENT, shareAlike: ABSENT,
    useRestrictions: RAIL_QUOTES.useRestrictions, mauThreshold: ABSENT,
    redistributionNotice: RAIL_QUOTES.redistributionNotice, outputsToTrainModels: ABSENT,
    extra: [{
      label: "Hosting for others is allowed on these conditions",
      quote: "You may host for Third Party remote access purposes (e.g. software-as-a-service), reproduce and distribute copies",
    }],
  },

  "creativeml-openrail-m": {
    id: "creativeml-openrail-m", label: "CreativeML Open RAIL-M", class: "rail", family: "rail",
    verifiedOn: VERIFIED_ON, sourceUrl: "https://raw.githubusercontent.com/CompVis/stable-diffusion/main/LICENSE",
    textFile: "creativeml-openrail-m.txt", ...RAIL_QUOTES, extra: [],
  },

  "openrail++": {
    id: "openrail++", label: "OpenRAIL++-M (as published with SDXL)", class: "rail", family: "rail",
    verifiedOn: VERIFIED_ON,
    sourceUrl: "https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/raw/main/LICENSE.md",
    textFile: "openrail-pp.md", ...RAIL_QUOTES, extra: [],
  },

  "mrl": {
    id: "mrl", label: "Mistral AI Research License", class: "nc", family: "mistral",
    verifiedOn: VERIFIED_ON, sourceUrl: "https://mistral.ai/licenses/MRL-0.1.md", textFile: "mistral-mrl.md",
    commercial: found(
      "no",
      "You shall only use the Mistral Models, Derivatives (whether or not created by Mistral AI) and Outputs for Research Purposes.",
    ),
    attribution: ABSENT, naming: ABSENT, shareAlike: ABSENT,
    useRestrictions: found(
      "derivatives you make carry the same research-only limit",
      "Derivatives that You may create or that may be created for You shall be subject to the restrictions set out in Section 3",
    ),
    mauThreshold: ABSENT,
    redistributionNotice: found(
      "give recipients a copy of the agreement",
      "You must make available a copy of this Agreement to third-party recipients",
    ),
    outputsToTrainModels: ABSENT,
    extra: [{
      label: "What Research Purposes means",
      quote: "solely for (a) personal, scientific or academic research, and (b) for non-profit and non-commercial purposes",
    }],
  },

  // Seen on the hub, texts not read for this project: nothing is claimed about them.
  "openrail": unverified("openrail", "OpenRAIL (generic)"),
  "bigscience-openrail-m": unverified("bigscience-openrail-m", "BigScience OpenRAIL-M"),
  "bigscience-bloom-rail-1.0": unverified("bigscience-bloom-rail-1.0", "BigScience BLOOM RAIL 1.0"),
  "qwen-research": unverified("qwen-research", "Qwen Research License"),
  "gpl-2.0": unverified("gpl-2.0", "GNU GPL 2.0"),
  "gpl-3.0": unverified("gpl-3.0", "GNU GPL 3.0"),
  "agpl-3.0": unverified("agpl-3.0", "GNU AGPL 3.0"),
  "lgpl-3.0": unverified("lgpl-3.0", "GNU LGPL 3.0"),
  "bsd-2-clause": unverified("bsd-2-clause", "BSD 2-Clause"),
  "cc0-1.0": unverified("cc0-1.0", "CC0 1.0"),
  "odc-by": unverified("odc-by", "Open Data Commons Attribution"),
  "afl-3.0": unverified("afl-3.0", "Academic Free License 3.0"),
  "cc-by-nc-3.0": unverified("cc-by-nc-3.0", "CC BY-NC 3.0"),
  "other": unverified("other", "Custom licence declared as \"other\""),
};

/** Ids we never claim anything about. */
export const NO_LICENCE = new Set(["", "unknown", "none", "null", "undefined"]);

/**
 * A card's free-text `license_name` as a table key: "Llama-3 Community License" -> "llama3".
 * Only Llama names need folding; anything else must already be a table key.
 */
export function licenceNameKey(name) {
  const k = (name || "").toString().trim().toLowerCase().replace(/[\s_]+/g, "-");
  const m = k.match(/^(?:meta-)?llama-?(\d(?:\.\d)?)(?:-community)?(?:-license)?$/);
  return m ? `llama${m[1]}` : k;
}

/**
 * Fold a declared licence into a table entry.
 *
 * :param declared: The id from the card or the `license:` tag, or null.
 * :param name: `license_name` from the card, or "".
 * :param link: `license_link` from the card, or "".
 * :return: {id, entry, via} where entry is a LICENSES entry, null when nothing was declared, or an
 *   unverified stand-in when the id is not in the table. via says how it was matched.
 */
export function resolveLicense(declared, name = "", link = "") {
  const id = (declared || "").toString().trim().toLowerCase();
  if (NO_LICENCE.has(id)) {
    return { id: null, entry: null, via: "none" };
  }
  if (id === "tongyi-qianwen" || id === "tongyi-qianwen-license-agreement") {
    return { id, entry: LICENSES.qwen ? { ...unverified(id, "Tongyi Qianwen License") } : null, via: "tag" };
  }
  if (LICENSES[id] && id !== "other") {
    return { id, entry: LICENSES[id], via: "tag" };
  }
  if (id === "other") {
    const named = licenceNameKey(name);
    if (named && LICENSES[named] && named !== "other") {
      return { id: named, entry: LICENSES[named], via: "license_name" };
    }
    return { id: "other", entry: LICENSES.other, via: "tag", name, link };
  }
  return { id, entry: unverified(id, id), via: "tag" };
}

/**
 * The clause rows of an entry for the table: only fields with something to show.
 *
 * :param entry: A LICENSES entry.
 * :return: A list of {field, status, value, quote}.
 */
export function clauseRows(entry) {
  const rows = [];
  if (!entry) {
    return rows;
  }
  for (const field of FIELDS) {
    const cell = entry[field];
    rows.push({ field, status: cell.status, value: cell.value ?? null, quote: cell.quote ?? null });
  }
  for (const item of entry.extra || []) {
    rows.push({ field: item.label, status: "found", value: null, quote: item.quote });
  }
  return rows;
}

export const CLAUSE_FIELDS = FIELDS;

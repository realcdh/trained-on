// Every quote in licenses.js must appear in the licence text we read, and stay at 25 words or fewer.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { LICENSES, clauseRows, resolveLicense, CLAUSE_FIELDS } from "../licenses.js";

/** Fold what the text and the quote may differ in: curly quotes, dashes, spacing. */
function fold(text) {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, "\"")
    .replace(/[–—]/g, "-")
    .replace(/¶/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const texts = new Map();
async function textOf(file) {
  if (!texts.has(file)) {
    texts.set(file, fold(await readFile(new URL(`../data/licence_texts/${file}`, import.meta.url), "utf8")));
  }
  return texts.get(file);
}

test("every verified quote is in its licence text and is 25 words or fewer", async () => {
  let checked = 0;
  for (const entry of Object.values(LICENSES)) {
    if (entry.class === "unverified") {
      for (const field of CLAUSE_FIELDS) {
        assert.equal(entry[field].status, "unverified", `${entry.id}.${field} claims something without a text`);
      }
      assert.equal(entry.textFile, null);
      continue;
    }
    assert.ok(entry.sourceUrl.startsWith("https://"), `${entry.id} has no source URL`);
    const text = await textOf(entry.textFile);
    for (const row of clauseRows(entry)) {
      if (row.status === "found") {
        assert.ok(row.quote, `${entry.id}.${row.field} is found but has no quote`);
        assert.ok(row.quote.split(/\s+/).length <= 25, `${entry.id}.${row.field} quote is longer than 25 words`);
        assert.ok(text.includes(fold(row.quote)), `${entry.id}.${row.field} quote is not in ${entry.textFile}: ${row.quote}`);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 80, `only ${checked} quotes checked`);
});

test("every licence in the design's list has an entry", () => {
  for (const id of ["apache-2.0", "mit", "bsd-3-clause", "cc-by-4.0", "cc-by-sa-4.0", "cc-by-nc-4.0", "cc-by-nc-sa-4.0",
    "cc-by-nc-nd-4.0", "openrail", "openrail++", "creativeml-openrail-m", "bigscience-openrail-m", "llama2", "llama3",
    "llama3.1", "llama3.2", "llama3.3", "llama4", "gemma", "qwen", "deepseek", "other"]) {
    assert.ok(LICENSES[id], `missing ${id}`);
  }
});

test("resolveLicense folds ids, names and missing values", () => {
  assert.equal(resolveLicense("Apache-2.0").entry.id, "apache-2.0");
  assert.equal(resolveLicense(null).entry, null);
  assert.equal(resolveLicense("unknown").entry, null);
  assert.equal(resolveLicense("other", "llama3.1").id, "llama3.1");
  assert.equal(resolveLicense("other", "something-custom").entry.class, "unverified");
  assert.equal(resolveLicense("some-new-licence").entry.class, "unverified");
  assert.equal(resolveLicense("tongyi-qianwen").entry.class, "unverified");
});

test("a free-text Llama licence name finds its table entry", () => {
  for (const [name, key] of [["llama-3", "llama3"], ["Llama-3 Community License", "llama3"], ["llama-3.1-community-license", "llama3.1"]]) {
    const r = resolveLicense("other", name);
    assert.equal(r.id, key);
    assert.equal(r.entry, LICENSES[key]);
  }
  assert.equal(resolveLicense("other", "meralion-public-license-v3").id, "other");
});

#!/usr/bin/env python3
"""E1 licence-drift census (no LLM, stdlib only).

For each base model below, list the hub's top-100-by-downloads children for each
relation (finetune, adapter, merge, quantized) with the public Hugging Face Hub API,
read the licence each child DECLARES, and classify it against the base model's own
declared licence.

Declared licence = cardData.license, else the `license:*` tag. Nothing is read from
licence texts here and nothing is judged legally: a "permissive label on a restrictive
base" is a CANDIDATE for licence drift that a reader should check, not a finding of
breach. The README check on the top candidates only asks whether the child's card
mentions the base model's name or licence at all.

Polite: at most 2 requests per second, one descriptive User-Agent, no auth token.

Run:  python3 e1_census.py            (writes e1_census.csv, e1_candidates.csv,
                                        e1_summary.md, e1_raw/ next to this file)
Reproduce a single query by hand, for example:
  curl 'https://huggingface.co/api/models?filter=base_model:finetune:meta-llama/Llama-3.1-8B-Instruct&sort=downloads&limit=100&full=true&cardData=true'
"""
import csv
import datetime
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
API = "https://huggingface.co/api"
UA = "trained-on-census/1.0 (licence-lineage research; stdlib urllib; polite 2 req/s)"
MIN_GAP = 0.55  # seconds between requests -> < 2 requests per second

BASES = [
    "meta-llama/Meta-Llama-3-8B-Instruct",
    "meta-llama/Llama-3.1-8B-Instruct",
    "meta-llama/Llama-3.2-3B-Instruct",
    "google/gemma-2-9b-it",
    "Qwen/Qwen2.5-7B-Instruct",
    "mistralai/Mistral-7B-Instruct-v0.2",
    "meta-llama/Llama-2-7b-chat-hf",
]
RELATIONS = ["finetune", "adapter", "merge", "quantized"]
LIMIT = 100
README_CHECKS = 12  # top permissive-on-restrictive candidates (by downloads) whose README is read

PERMISSIVE = {
    "mit", "apache-2.0", "bsd", "bsd-2-clause", "bsd-3-clause", "cc-by-4.0", "cc-by-3.0",
    "cc0-1.0", "unlicense", "isc", "wtfpl", "zlib", "afl-3.0", "artistic-2.0",
}
_last = [0.0]
LOG = []


def polite_get(url, accept_json=True):
    wait = MIN_GAP - (time.time() - _last[0])
    if wait > 0:
        time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    status = None
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            status = resp.status
            body = resp.read()
            link = resp.headers.get("Link")
            ratelimit = resp.headers.get("RateLimit")
    except urllib.error.HTTPError as err:
        status = err.code
        body = err.read()
        link = None
        ratelimit = err.headers.get("RateLimit") if err.headers else None
    finally:
        _last[0] = time.time()
    LOG.append({"url": url, "status": status, "bytes": len(body), "ratelimit": ratelimit,
                "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")})
    if status == 429:
        print("rate limited, stopping politely", file=sys.stderr)
        sys.exit(2)
    if accept_json:
        return status, (json.loads(body) if status == 200 else None), link
    return status, body.decode("utf-8", "replace"), link


def declared_license(model):
    card = model.get("cardData") or {}
    lic = card.get("license")
    if isinstance(lic, list):
        lic = lic[0] if lic else None
    if not lic:
        for tag in model.get("tags") or []:
            if tag.startswith("license:"):
                lic = tag.split(":", 1)[1]
                break
    name = card.get("license_name") or ""
    link = card.get("license_link") or ""
    return (str(lic).lower() if lic else None), str(name), str(link)


def family(lic, name="", link=""):
    # A standard licence id (apache-2.0, mit, llama3.1 ...) names its own family. The licence
    # name and link are only read when the card declares the generic `other` (or nothing).
    if lic and lic not in ("other", "unknown"):
        text = lic.lower()
    else:
        text = f"{lic or ''} {name} {link}".lower()
    if re.search(r"llama", text):
        return "llama"
    if "gemma" in text:
        return "gemma"
    if "qwen" in text or "tongyi" in text:
        return "qwen"
    return lic


def is_nc(lic, name="", link=""):
    text = f"{lic or ''} {name}".lower()
    return bool(re.search(r"(^|[-_ ])nc([-_ ]|$)", text)) or "noncommercial" in text or "non-commercial" in text


def classify(base_lic, base_family, child_lic, child_name, child_link):
    base_restrictive = base_lic not in PERMISSIVE
    if not child_lic or child_lic == "unknown":
        return "missing"
    if is_nc(child_lic, child_name):
        return "nc"
    if family(child_lic, child_name, child_link) == base_family:
        return "same_family"
    if child_lic in PERMISSIVE:
        return "permissive_on_restrictive" if base_restrictive else "permissive_on_permissive"
    return "other_label"


def fetch_children(base, relation):
    q = urllib.parse.urlencode({
        "filter": f"base_model:{relation}:{base}", "sort": "downloads",
        "limit": LIMIT, "full": "true", "cardData": "true",
    }, safe=":/")
    url = f"{API}/models?{q}"
    status, data, _ = polite_get(url)
    return url, status, data or []


def main():
    started = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    os.makedirs(os.path.join(HERE, "e1_raw"), exist_ok=True)
    rows = []
    base_info = {}
    queries = []
    for base in BASES:
        status, data, _ = polite_get(f"{API}/models/{urllib.parse.quote(base, safe='/')}")
        lic, name, link = declared_license(data or {})
        base_info[base] = {"license": lic, "family": family(lic, name, link), "gated": (data or {}).get("gated"),
                           "status": status}
        print(f"base {base}: {lic} (HTTP {status})", flush=True)
        for rel in RELATIONS:
            url, st, kids = fetch_children(base, rel)
            queries.append({"base": base, "relation": rel, "url": url, "status": st, "count": len(kids)})
            with open(os.path.join(HERE, "e1_raw", f"{base.replace('/', '__')}__{rel}.json"), "w") as raw:
                json.dump([{k: m.get(k) for k in ("id", "downloads", "likes", "gated", "createdAt", "tags", "cardData")}
                           for m in kids], raw)
            for rank, kid in enumerate(kids, 1):
                clic, cname, clink = declared_license(kid)
                cls = classify(lic, base_info[base]["family"], clic, cname, clink)
                rows.append({
                    "base": base, "base_license": lic, "relation": rel, "rank_by_downloads": rank,
                    "child_id": kid.get("id"), "downloads": kid.get("downloads"), "likes": kid.get("likes"),
                    "gated": kid.get("gated"), "declared_license": clic or "", "license_name": cname,
                    "license_link": clink, "class": cls, "created_at": kid.get("createdAt"),
                })
            print(f"  {rel}: {len(kids)} children", flush=True)

    fields = list(rows[0].keys())
    with open(os.path.join(HERE, "e1_census.csv"), "w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)

    # README check for the top permissive-on-restrictive candidates (a child can list under several relations)
    seen = set()
    candidates = []
    for row in sorted(rows, key=lambda r: -(r["downloads"] or 0)):
        if row["class"] == "permissive_on_restrictive" and row["child_id"] not in seen:
            seen.add(row["child_id"])
            candidates.append(row)
    cand_rows = []
    for row in candidates[:README_CHECKS]:
        url = f"https://huggingface.co/{urllib.parse.quote(row['child_id'], safe='/')}/raw/main/README.md"
        status, text, _ = polite_get(url, accept_json=False)
        text = text if status == 200 else ""
        base_name = row["base"].split("/")[-1]
        base_words = re.sub(r"[-_]", " ", base_name).lower()
        mentions_base = bool(text) and (base_name.lower() in text.lower() or base_words in text.lower()
                                        or row["base"].lower() in text.lower())
        mentions_family_licence = bool(text) and bool(
            re.search(r"llama\s*(2|3)(\.\d)?\s*(community\s*)?licen[cs]e|built with (meta )?llama|gemma terms|qwen licen[cs]e",
                      text, re.I))
        cand_rows.append({**{k: row[k] for k in ("base", "child_id", "downloads", "relation", "declared_license",
                                                  "base_license")},
                          "readme_http": status, "readme_mentions_base_name": mentions_base,
                          "readme_mentions_family_licence_text": mentions_family_licence})
    with open(os.path.join(HERE, "e1_candidates.csv"), "w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(cand_rows[0].keys()) if cand_rows else ["child_id"])
        writer.writeheader()
        writer.writerows(cand_rows)

    # summary
    classes = ["same_family", "permissive_on_restrictive", "permissive_on_permissive", "nc", "other_label", "missing"]
    lines = ["# E1 licence-drift census", "",
             f"- Run started (UTC): {started}",
             f"- Finished (UTC): {datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')}",
             "- Script: `e1_census.py` (stdlib only, <= 2 requests/s, no token). Re-run: `python3 e1_census.py`",
             f"- Requests made: {len(LOG)}; HTTP statuses: " + ", ".join(
                 f"{s}={sum(1 for e in LOG if e['status'] == s)}" for s in sorted({e['status'] for e in LOG})),
             "- Scope: for each base, the top 100 children by downloads per relation "
             "(`filter=base_model:<relation>:<base>&sort=downloads&limit=100&full=true&cardData=true`). "
             "Totals are NOT the whole population: bases with more than 100 children per relation are truncated.",
             "- Declared licence = `cardData.license`, else the `license:*` tag. Self-declared by the uploader.",
             "- A child listed under two relations of the same base is counted once per relation row.",
             "- Classes: `same_family` (same licence family as the base, incl. `other` with a Llama/Gemma/Qwen "
             "licence name or link) | `permissive_on_restrictive` (MIT/Apache/BSD/CC-BY-style label on a base that "
             "is not permissive: a CANDIDATE for drift to check, not a finding) | `permissive_on_permissive` | "
             "`nc` (non-commercial label) | `other_label` | `missing` (no licence declared).", "",
             "## Base models", "",
             "| base | declared licence | gated |", "|---|---|---|"]
    for base in BASES:
        info = base_info[base]
        lines.append(f"| {base} | {info['license']} | {info['gated']} |")
    lines += ["", "## Counts per base (all four relations pooled, child rows)", "",
              "| base | rows | " + " | ".join(classes) + " |", "|---|---|" + "---|" * len(classes)]
    grand = {c: 0 for c in classes}
    for base in BASES:
        part = [r for r in rows if r["base"] == base]
        counts = {c: sum(1 for r in part if r["class"] == c) for c in classes}
        for c in classes:
            grand[c] += counts[c]
        lines.append(f"| {base} | {len(part)} | " + " | ".join(str(counts[c]) for c in classes) + " |")
    lines.append(f"| **all** | {len(rows)} | " + " | ".join(str(grand[c]) for c in classes) + " |")
    lines += ["", "## Counts per base and relation", "",
              "| base | relation | rows | " + " | ".join(classes) + " |", "|---|---|---|" + "---|" * len(classes)]
    for base in BASES:
        for rel in RELATIONS:
            part = [r for r in rows if r["base"] == base and r["relation"] == rel]
            counts = {c: sum(1 for r in part if r["class"] == c) for c in classes}
            lines.append(f"| {base} | {rel} | {len(part)} | " + " | ".join(str(counts[c]) for c in classes) + " |")
    restrictive_rows = [r for r in rows if base_info[r["base"]]["license"] not in PERMISSIVE]
    drift = [r for r in restrictive_rows if r["class"] == "permissive_on_restrictive"]
    lines += ["", "## Headline", "",
              f"- Rows on restrictive bases (Llama 2/3/3.1/3.2, Gemma): {len(restrictive_rows)}; "
              f"permissive label on them: {len(drift)} "
              f"({(100 * len(drift) / len(restrictive_rows)) if restrictive_rows else 0:.1f}%).",
              f"- Rows with NC label: {grand['nc']}; with no licence: {grand['missing']}.",
              "", "## Top permissive-label children of restrictive bases (README check)", "",
              "| child | base | downloads | declared | README names the base | README names a family licence text |",
              "|---|---|---|---|---|---|"]
    for row in cand_rows:
        lines.append(f"| {row['child_id']} | {row['base']} | {row['downloads']} | {row['declared_license']} | "
                     f"{row['readme_mentions_base_name']} | {row['readme_mentions_family_licence_text']} |")
    lines += ["", "## Queries", ""]
    for q in queries:
        lines.append(f"- {q['status']} · {q['count']} rows · {q['url']}")
    with open(os.path.join(HERE, "e1_summary.md"), "w") as handle:
        handle.write("\n".join(lines) + "\n")
    with open(os.path.join(HERE, "e1_requests_log.json"), "w") as handle:
        json.dump(LOG, handle, indent=1)
    print("done:", len(rows), "rows;", len(LOG), "requests")


if __name__ == "__main__":
    main()

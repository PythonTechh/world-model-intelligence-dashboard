#!/usr/bin/env python3
"""
Website health & relevance checker for the dashboard dataset.

Probes every company website in public/data/companies.json, fetches the page
title and opening text, and heuristically checks whether the live site still
matches the recorded company name and primary area.

Usage:
  python scripts/check_websites.py [--timeout 12]

Outputs a console report and scripts/website_check_report.json.
Read-only: it never modifies the dataset.
"""

from __future__ import annotations

import concurrent.futures
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA = REPO_ROOT / "public" / "data" / "companies.json"
REPORT = REPO_ROOT / "scripts" / "website_check_report.json"

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
)

TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)
SCRIPT_STYLE_RE = re.compile(r"<(script|style)[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL)
TAG_RE = re.compile(r"<[^>]+>")
NOISE_RE = re.compile(r"\s+")


def strip_www(url: str) -> str:
    return re.sub(r"^https?://(www\.)?", "", url).rstrip("/")


def company_tokens(name: str) -> set[str]:
    stop = {
        "labs", "lab", "ai", "inc", "inc.", "technologies", "technology", "group",
        "systems", "the", "company", "corp", "corporation", "robotics", "robot",
        "models", "model", "world", "intelligence",
    }
    words = re.split(r"[^a-z0-9]+", name.lower())
    return {w for w in words if len(w) >= 4 and w not in stop}


def probe(url: str, timeout: int) -> dict:
    result = {"url": url, "status": None, "final_url": None, "title": None,
              "error": None, "kind": None}
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            result["status"] = resp.status
            result["final_url"] = resp.geturl()
            chunk = resp.read(150_000)
    except urllib.error.HTTPError as e:
        result["status"] = e.code
        result["error"] = f"HTTP {e.code}"
        result["kind"] = "http_error"
        return result
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        result["error"] = str(e)[:120]
        result["kind"] = "network_error"
        return result

    try:
        text = chunk.decode("utf-8", errors="replace")
    except Exception:
        text = ""
    m = TITLE_RE.search(text)
    if m:
        result["title"] = NOISE_RE.sub(" ", m.group(1)).strip()[:150]
    body = NOISE_RE.sub(" ", TAG_RE.sub(" ", SCRIPT_STYLE_RE.sub(" ", text))).lower()
    result["snippet"] = body[:1200]
    if result["status"] and result["status"] < 400:
        result["kind"] = "ok"
    return result


def classify(company: dict, probe_result: dict) -> str:
    if probe_result["kind"] == "network_error":
        return "DEAD (network/DNS error)"
    if probe_result["kind"] == "http_error":
        code = probe_result["status"] or 0
        if code in (401, 403, 406, 429, 999):
            return "BLOCKED (bot protection - likely live)"
        if code == 404:
            return "BROKEN (404)"
        return f"HTTP {code}"
    title = (probe_result["title"] or "").lower()
    final = (probe_result["final_url"] or "").lower()
    blob = title + " " + final + " " + (probe_result.get("snippet") or "")[:600]
    tokens = company_tokens(company["company"])
    if tokens and any(t in blob for t in tokens):
        return "OK (name match)"
    area_words = [w for w in re.split(r"[^a-z0-9]+", (company["primary_area"] or "").lower()) if len(w) >= 5]
    if sum(1 for w in area_words if w in blob) >= 1 and len(blob) > 200:
        return "OK (area match)"
    if len(blob) < 200:
        return "REVIEW (little content)"
    return "REVIEW (no name/area match)"


def main() -> None:
    timeout = 12
    if "--timeout" in sys.argv:
        timeout = int(sys.argv[sys.argv.index("--timeout") + 1])

    data = json.loads(DATA.read_text(encoding="utf-8"))
    companies = [c for c in data["companies"] if c.get("website")]
    print(f"probing {len(companies)} websites (timeout {timeout}s)...")
    results: dict[int, dict] = {}

    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        futures = {pool.submit(probe, c["website"], timeout): c for c in companies}
        for future in concurrent.futures.as_completed(futures):
            c = futures[future]
            pr = future.result()
            pr["verdict"] = classify(c, pr)
            results[c["id"]] = {
                "id": c["id"],
                "company": c["company"],
                "primary_area": c["primary_area"],
                **pr,
            }

    ordered = [results[c["id"]] for c in companies]
    REPORT.write_text(json.dumps(ordered, ensure_ascii=False, indent=2), encoding="utf-8")

    buckets: dict[str, list[dict]] = {}
    for r in ordered:
        buckets.setdefault(r["verdict"].split(" (")[0], []).append(r)

    for bucket in sorted(buckets):
        items = buckets[bucket]
        print(f"\n=== {bucket} ({len(items)}) ===")
        for r in items:
            print(f"  [{r['id']:>3}] {r['company'][:34]:34} {r['url']}")
            if r["verdict"].startswith(("DEAD", "BROKEN", "HTTP", "REVIEW", "BLOCKED")):
                print(f"        -> {r['verdict']} | title: {r['title']!r} | err: {r['error']}")
            elif r["title"]:
                print(f"        -> {r['title'][:80]}")
    print(f"\nreport: {REPORT}")


if __name__ == "__main__":
    main()

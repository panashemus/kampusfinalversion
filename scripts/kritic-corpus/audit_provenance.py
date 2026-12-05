"""Check each library record against the private corpus without exporting source text."""
import argparse
import csv
import hashlib
import io
import json
import re
import zipfile
from collections import Counter
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--pipeline", type=Path, required=True)
parser.add_argument("--downloads", type=Path, required=True)
parser.add_argument("--ledger", type=Path, required=True)
args = parser.parse_args()
repository = Path(__file__).resolve().parents[2]
docs = [json.loads(line) for line in (args.pipeline / "corpus_unique_docs_refined.jsonl").read_text(encoding="utf8").splitlines()]
parts = [json.loads(path.read_text(encoding="utf8")) for path in sorted((repository / "data/kritic-intelligence/modules").glob("*.json"))]
archives = {}
checked = {}
texts = {}
rows = []

def original_digest(doc):
    location, *members = doc["primary_archive_location"].split("::")
    if members:
        if location not in archives:
            archives[location] = zipfile.ZipFile(args.downloads / location)
        archive = archives[location]
        for member in members[:-1]:
            archive = zipfile.ZipFile(io.BytesIO(archive.read(member)))
        data = archive.read(members[-1])
    else:
        data = (args.downloads / location).read_bytes()
    return hashlib.sha256(data).hexdigest()

def phrases(text):
    words = re.findall(r"[a-z0-9]+", text.lower())
    return {" ".join(words[i:i+14]) for i in range(len(words) - 13)}

for part in parts:
    findings = {f["id"]: f for f in part["findings"]}
    for record in [*part["findings"], *part["responses"]]:
        issues = set()
        matched = 0
        wording = phrases(record.get("student_response", record.get("conclusion", "")))
        for ref in record["source_refs"]:
            prefix = ref["source_hash"]
            if not re.fullmatch(r"[a-f0-9]{12,64}", prefix):
                issues.add("external source or teaching pattern")
                continue
            matches = [d for d in docs if d["sha256"].startswith(prefix)]
            if len(matches) != 1:
                issues.add("unresolved or ambiguous digest")
                continue
            doc = matches[0]
            if doc["usage_permission_status"] != "authorized_original_synthesis_only":
                issues.add("restricted source")
                continue
            if prefix not in checked:
                checked[prefix] = original_digest(doc) == doc["sha256"]
                rel = doc.get("extracted_text_rel_path")
                texts[prefix] = phrases((args.pipeline / "extracted_text" / rel).read_text(encoding="utf8")) if rel else set()
            if checked[prefix]:
                matched += 1
            else:
                issues.add("original digest mismatch")
            if not doc["ub_header_verified"]:
                issues.add("at least one unverified institutional header")
            if doc["refined_module_code"] != part["module_code"]:
                issues.add("module metadata mismatch")
            if wording & texts[prefix]:
                issues.add("14-word overlap requiring inspection")
        status = record.get("independent_review_status", "pending_astra")
        if any(findings[f].get("review_status") == "disputed" for f in record.get("finding_ids", [])):
            issues.add("disputed supporting finding")
        rows.append([record["id"], part["module_code"], status, len(record["source_refs"]), matched, " | ".join(sorted(issues))])

for archive in archives.values():
    archive.close()
with args.ledger.open("w", encoding="utf8", newline="") as output:
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(["record", "module", "independent_status", "references", "matching_original_digests", "review_flags"])
    writer.writerows(rows)
print(f"{len(rows)} records, {sum(checked.values())}/{len(checked)} distinct original digests matched.")
print(Counter(flag for row in rows for flag in row[-1].split(" | ") if flag))

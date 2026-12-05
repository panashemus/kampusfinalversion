#!/usr/bin/env python3
"""
Kampus Kritic — Deterministic Module Evidence Dossier Builder.

Reads the PII-scrubbed outputs of ingest_corpus.py (strictly outside git repo),
refines material_type and source_authority using inner filenames + document text
(avoiding false tutor_compilation tags caused by outer archive names), inspects
UNKNOWN docs for recoverable module tags, and produces compact, evidence-indexed
academic research dossiers per module.
"""

from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

WORK_DIR = Path(r"C:\Users\musun\.gemini\antigravity\scratch\kritic_research_corpus")
OUT_DIR = WORK_DIR / "pipeline_out"
EXTRACTED_DIR = OUT_DIR / "extracted_text"
DOSSIERS_DIR = OUT_DIR / "dossiers"
DOSSIERS_DIR.mkdir(parents=True, exist_ok=True)

RE_INNER_TUTOR = re.compile(
    r"\b(senior\s+the\s+great|the\s+great\s+einsteins|t\.?g\.?e\.?a\.?|"
    r"brutal[\s\-]vector[\s\-]grind|heavyweight\s+drive|drive[\s\-]thru|"
    r"hope\s+tutoring|revision\s+package)\b",
    re.IGNORECASE,
)
RE_UB_OFFICIAL = re.compile(
    r"\b(university\s+of\s+botswana|department\s+of\s+(?:mathematics|physics|chemistry|biological\s+sciences|computer\s+science|communication)|"
    r"faculty\s+of\s+science|end\s+of\s+semester\s+\d?\s+examination|supplementary\s+examination)\b",
    re.IGNORECASE,
)
RE_MARKS = re.compile(r"\[(\d{1,3})\s*(?:marks?|pts?)?\]|\((\d{1,3})\s*marks?\)", re.IGNORECASE)


def refine_doc(doc: dict[str, Any], text: str) -> dict[str, Any]:
    fname = doc["original_filename"].lower()
    inner_path = doc["primary_archive_location"].split("::", 1)[-1].lower()
    head = text[:3500]
    head_l = head.lower()

    is_tutor = bool(RE_INNER_TUTOR.search(fname) or RE_INNER_TUTOR.search(head[:1200]))
    is_ub = bool(RE_UB_OFFICIAL.search(head[:2500]))

    # Refine material type strictly on filename + content (not outer zip archive name)
    mtype = doc["material_type"]
    if re.search(r"\b(course\s+outline|course\s+synopsis|module\s+outline|syllabus|course\s+description|teaching\s+plan)\b", fname + " " + head_l[:1800]):
        mtype = "course_outline"
    elif re.search(r"\b(marking\s+(?:scheme|guide|key|rubric)|memorandum|marking\s+memo|answers?\s+key|solutions?\s+manual)\b", fname + " " + head_l[:1600]):
        mtype = "tutor_compilation" if is_tutor else "marking_scheme"
    elif re.search(r"\b(end\s+of\s+semester.{0,20}exam|final\s+exam|supplementary\s+exam|main\s+exam|exam(?:ination)?\s+paper|past\s+paper|november\s+20\d\d|december\s+20\d\d|may\s+20\d\d)\b", fname + " " + head_l[:1800]):
        mtype = "tutor_compilation" if is_tutor else "past_exam"
    elif re.search(r"\b(test\s*[1234]|quiz\s*[1234]|mid[\s\-]?semester|ca\s*test|continuous\s+assessment)\b", fname + " " + head_l[:1600]):
        mtype = "tutor_compilation" if is_tutor else "past_test"
    elif re.search(r"\b(experiment\s*\d|exp[\s\-]\d|lab\s*\d|practical\s*\d|laboratory\s+manual|lab\s+guide)\b", fname + " " + head_l[:1600]):
        mtype = "lab_manual"
    elif re.search(r"\b(tutorial\s*\d|tutorial\s+sheet|problem\s+set|worksheet|practice\s+questions|q&s|exercise\s*\d)\b", fname + " " + head_l[:1600]):
        mtype = "tutor_compilation" if is_tutor else "tutorial_sheet"
    elif is_tutor:
        mtype = "tutor_compilation"
    elif re.search(r"\b(lecture|chapter|unit\s*\d|slides|notes|topic\s*\d|week\s*\d)\b", fname + " " + head_l[:1200]) or doc["extension"] in (".pptx", ".ppt"):
        mtype = "lecture_notes"
    elif doc["material_type"] == "tutor_compilation":
        mtype = "lecture_notes" if doc["word_count"] > 200 else "unknown"

    if doc["usage_permission_status"] == "quarantined_student_pii":
        mtype = "student_submission"
        authority = "student_submission"
    elif doc["usage_permission_status"] == "quarantined_third_party_copyright":
        authority = "third_party_textbook"
    elif is_tutor:
        authority = "tutor_compiled"
    elif is_ub and mtype in ("course_outline", "past_exam", "past_test", "marking_scheme"):
        authority = "institutional_official_candidate"
    elif mtype in ("lecture_notes", "tutorial_sheet", "lab_manual"):
        authority = "lecturer_material_candidate"
    else:
        authority = "unverified"

    # Attempt safe secondary module resolution for UNKNOWN docs
    mod = doc["module_code"]
    if mod == "UNKNOWN":
        combo = inner_path + "\n" + head_l[:1500]
        if any(k in combo for k in ("cell biology", "mitosis", "meiosis", "eukaryotic", "prokaryotic", "cellular respiration", "photosynthesis", "osmosis", "bio 111")):
            mod = "BIO111"
        elif any(k in combo for k in ("stoichiometry", "molarity", "quantum numbers", "periodic table", "vsepr", "hybridization", "ideal gas", "chemical bonding", "chem 101", "che 101")):
            mod = "CHE101"
        elif any(k in combo for k in ("projectile", "kinematics", "newton's laws", "work energy", "momentum", "rotational motion", "viscosity", "hooke's law", "phy 112")):
            mod = "PHY112"
        elif any(k in combo for k in ("quadratic", "logarithm", "trigonometr", "complex number", "polynomial", "binomial theorem", "partial fraction", "mat 111")):
            mod = "MAT111"
        elif any(k in combo for k in ("differentiation", "integration", "limits and continuity", "derivative", "chain rule", "mat 122")):
            mod = "MAT122"
        elif any(k in combo for k in ("binary", "hexadecimal", "operating system", "cpu", "ram", "spreadsheets", "word processing", "ict 121", "computer hardware", "networking", "boolean")):
            mod = "ICT121"
        elif any(k in combo for k in ("academic writing", "skimming", "scanning", "essay structure", "referencing", "plagiarism", "listening skills", "communication skills", "com 141")):
            mod = "COM141"

    updated = dict(doc)
    updated["refined_module_code"] = mod
    updated["refined_material_type"] = mtype
    updated["refined_source_authority"] = authority
    updated["ub_header_verified"] = is_ub
    return updated


def main() -> int:
    uniq_path = OUT_DIR / "corpus_unique_docs.jsonl"
    docs = [json.loads(line) for line in uniq_path.read_text(encoding="utf-8").splitlines() if line.strip()]

    refined_docs: list[dict[str, Any]] = []
    by_module: dict[str, list[tuple[dict[str, Any], str]]] = defaultdict(list)

    for doc in docs:
        txt = ""
        if doc.get("extracted_text_rel_path"):
            p = EXTRACTED_DIR / doc["extracted_text_rel_path"]
            if p.exists():
                txt = p.read_text(encoding="utf-8", errors="replace")
        r = refine_doc(doc, txt)
        refined_docs.append(r)
        if r["processing_review_status"] == "extracted_text_ready" and not r.get("near_duplicate_of"):
            by_module[r["refined_module_code"]].append((r, txt))

    # Write refined unique docs JSONL
    (OUT_DIR / "corpus_unique_docs_refined.jsonl").write_text(
        "\n".join(json.dumps(d, ensure_ascii=False) for d in refined_docs) + "\n",
        encoding="utf-8",
    )

    # Update summary stats
    summary = {
        "refined_ready_by_module": {
            m: len(items) for m, items in sorted(by_module.items(), key=lambda kv: -len(kv[1]))
        },
        "refined_material_type_all": dict(Counter(d["refined_material_type"] for d in refined_docs).most_common()),
        "refined_authority_all": dict(Counter(d["refined_source_authority"] for d in refined_docs).most_common()),
        "ub_header_verified_count": sum(1 for d in refined_docs if d["ub_header_verified"]),
        "module_material_matrix": {
            m: dict(Counter(d["refined_material_type"] for d, _ in items))
            for m, items in sorted(by_module.items(), key=lambda kv: -len(kv[1]))[:20]
        },
    }
    (OUT_DIR / "refined_coverage_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")

    # Build rich, privacy-safe evidence dossiers for the top 12 modules
    priority_modules = [
        "MAT111", "PHY112", "CHE101", "BIO111", "ICT121", "COM141",
        "MAT122", "CHE102", "BIO112", "PHY122", "ICT141", "ICT122",
    ]

    for mod in priority_modules:
        items = by_module.get(mod, [])
        # Also pull any marking_guidance or outline from necessary_kritic if extra
        lines = [
            f"# Evidence Dossier: {mod}",
            f"- Ready non-duplicate extracted documents: {len(items)}",
            f"- UB header verified docs: {sum(1 for d, _ in items if d['ub_header_verified'])}",
            f"- Material breakdown: {dict(Counter(d['refined_material_type'] for d, _ in items))}",
            f"- Academic years observed: {sorted(set(d['academic_year'] for d, _ in items if d['academic_year'] != 'unknown'))}",
            "",
        ]

        # Prioritize: course_outline -> marking_scheme -> past_exam -> past_test -> lab_manual -> tutorial_sheet -> lecture_notes -> tutor_compilation
        order = {
            "course_outline": 0, "marking_scheme": 1, "past_exam": 2, "past_test": 3,
            "lab_manual": 4, "tutorial_sheet": 5, "lecture_notes": 6, "tutor_compilation": 7, "unknown": 8,
        }
        items_sorted = sorted(items, key=lambda pair: (order.get(pair[0]["refined_material_type"], 9), -pair[0]["word_count"]))

        # Section 1: Course Outlines (generous excerpt)
        outlines = [(d, t) for d, t in items_sorted if d["refined_material_type"] == "course_outline"]
        lines.append(f"## 1. Course Outlines ({len(outlines)})")
        for d, t in outlines[:4]:
            lines.append(f"### Source `{d['sha256'][:12]}` | {d['original_filename']} | year={d['academic_year']} | authority={d['refined_source_authority']} | pages={d['page_count']}")
            lines.append(t[:6000].strip())
            lines.append("")

        # Section 2: Marking Schemes & Past Exams / Tests (excerpts showing structure, instructions, marks, questions)
        assessments = [(d, t) for d, t in items_sorted if d["refined_material_type"] in ("marking_scheme", "past_exam", "past_test")]
        lines.append(f"## 2. Historical Assessments & Marking Guidance ({len(assessments)})")
        for d, t in assessments[:14]:
            marks = [int(a or b) for a, b in RE_MARKS.findall(t)][:12]
            lines.append(
                f"### Source `{d['sha256'][:12]}` | {d['refined_material_type']} | {d['original_filename']} | year={d['academic_year']} | authority={d['refined_source_authority']} | words={d['word_count']} | sample_marks={marks}"
            )
            lines.append(t[:2400].strip())
            lines.append("")

        # Section 3: Labs & Tutorials
        labs_tuts = [(d, t) for d, t in items_sorted if d["refined_material_type"] in ("lab_manual", "tutorial_sheet")]
        lines.append(f"## 3. Labs & Tutorials ({len(labs_tuts)})")
        for d, t in labs_tuts[:8]:
            lines.append(f"### Source `{d['sha256'][:12]}` | {d['refined_material_type']} | {d['original_filename']} | year={d['academic_year']}")
            lines.append(t[:1600].strip())
            lines.append("")

        # Section 4: Lecture Notes & Tutor Compilations (topic index + key excerpts)
        notes = [(d, t) for d, t in items_sorted if d["refined_material_type"] in ("lecture_notes", "tutor_compilation")]
        lines.append(f"## 4. Lecture Notes & Tutor Compilations Index ({len(notes)})")
        for d, t in notes[:30]:
            first_lines = " | ".join(
                ln.strip() for ln in t.splitlines()
                if ln.strip() and not ln.strip().startswith("--- [")
            )[:320]
            lines.append(f"- `{d['sha256'][:12]}` [{d['refined_material_type']}/{d['refined_source_authority']}] {d['original_filename']} ({d['word_count']}w, {d['page_count']}p): {first_lines}")
        lines.append("")

        (DOSSIERS_DIR / f"{mod}.md").write_text("\n".join(lines), encoding="utf-8")

    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

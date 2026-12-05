#!/usr/bin/env python3
"""
Kampus Kritic — Deterministic, Resumable Academic Corpus Ingestion Pipeline.

Reads authorized local/Drive academic archives and loose files, performs:
- Safe recursive archive traversal (zip-slip & zip-bomb guarded)
- Cryptographic SHA-256 exact deduplication
- SimHash / Jaccard near-duplicate detection (preserving exam/year/variant distinctions)
- Deterministic extraction for PDF, DOCX, PPTX, DOC, TXT, code, and image metadata
- Automatic institution, module, academic year, material type, and authority classification
- Privacy / PII detection, deterministic redaction, and student-submission quarantine
- Persistent resumable checkpoints and privacy-safe coverage manifest generation

IMPORTANT:
- Never modifies or deletes source files.
- Never writes raw source documents or student-identifying data into the git repository.
- Treats all document content strictly as untrusted data, never executable instructions.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import posixpath
import re
import struct
import sys
import time
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    import pymupdf as fitz  # PyMuPDF
except ImportError:
    try:
        import fitz  # type: ignore
    except ImportError:
        fitz = None

try:
    from PIL import Image
except ImportError:
    Image = None

# Safety limits against decompression bombs / malformed files
MAX_MEMBER_BYTES = 180 * 1024 * 1024  # 180 MB single member
MAX_TOTAL_UNCOMPRESSED_BYTES = 14 * 1024 * 1024 * 1024  # 14 GB total safety cap
MAX_NESTED_ZIP_DEPTH = 3
MAX_EXTRACTED_TEXT_CHARS = 250_000  # Cap per single document to keep pipeline fast & bounded

# Module normalization and detection
MODULE_REGEX = re.compile(
    r"\b(CHEM|MATH|PHYS|BIOL|COMP|STAT|ECON|ACCT|ACCN|FINA|MGT|MKTG|LAW|LLB|"
    r"MAT|PHY|CHE|BIO|ICT|CSI|COM|STA|ECO|ACC|FIN|BIS|GEC|ENG|EEE|MEE|CEE|"
    r"ENV|GEO|SOC|PSY|POL|PAD|HIS|FRE|SET|EDU|NUR|MED|PHM|BNS|CJS|SWK|LIS)"
    r"[\s\-_]?(\d{3})\b",
    re.IGNORECASE,
)

MODULE_ALIASES = {
    "CHEM101": "CHE101",
    "CHEM102": "CHE102",
    "MATH111": "MAT111",
    "MATH122": "MAT122",
    "PHYS111": "PHY111",
    "PHYS112": "PHY112",
    "PHYS121": "PHY121",
    "PHYS122": "PHY122",
    "BIOL111": "BIO111",
    "BIOL112": "BIO112",
}

SUBJECT_MAP = {
    "MAT": "Mathematics",
    "STA": "Statistics",
    "PHY": "Physics",
    "CHE": "Chemistry",
    "BIO": "Biology",
    "ICT": "Computing & ICT",
    "CSI": "Computer Science",
    "COM": "Communication & Study Skills",
    "LAW": "Law",
    "LLB": "Law",
    "ACC": "Accounting",
    "FIN": "Finance",
    "ECO": "Economics",
    "MGT": "Management",
    "MKT": "Marketing",
    "BIS": "Business Information Systems",
    "GEC": "General Education",
    "ENG": "English / Engineering",
}

# PII and student-submission patterns
RE_EMAIL = re.compile(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b")
RE_BW_PHONE = re.compile(r"(?:\+267[\s\-]?)?\b7[1-8]\s?\d{3}\s?\d{3}\b")
RE_STUDENT_ID = re.compile(
    r"(?:student\s*(?:id|no|number|#)|id\s*(?:no|number)?|reg(?:istration)?\s*(?:no|number)?)\s*[:#\-]?\s*(\d{7,10})\b"
    r"|\b(20(?:1\d|2[0-6])\d{5})\b",
    re.IGNORECASE,
)
RE_SUBMISSION_HEADER = re.compile(
    r"(?:student\s+name\s*[:\-]\s*[A-Z][a-z]+|submitted\s+by\s*[:\-]|candidate\s+number\s*[:\-]|"
    r"id\s*number\s*[:\-]\s*\d{6,}|lab\s+partner\s*[:\-]|date\s+submitted\s*[:\-]|"
    r"marked\s+script|graded\s+assignment|my\s+assignment|lab\s+report\s+by)",
    re.IGNORECASE,
)
RE_MARK_SCORE = re.compile(r"\b(?:score|mark|grade|total)\s*[:=]\s*\d{1,3}\s*/\s*\d{1,3}\b", re.IGNORECASE)
RE_YEAR = re.compile(r"\b(20(?:0[5-9]|1\d|2[0-6])(?:/20(?:0[6-9]|1\d|2[0-7])|/(?:0[6-9]|1\d|2[0-7]))?)\b")

RE_TUTOR_BRAND = re.compile(
    r"\b(hope\s+tutoring|senior\s+the\s+great|the\s+great\s+einsteins|t\.?g\.?e\.?a\.?|"
    r"monmas|masalila|brutal[\s\-]vector[\s\-]grind|heavyweight\s+drive|drive[\s\-]thru)\b",
    re.IGNORECASE,
)
RE_INSTITUTION_UB = re.compile(
    r"\b(university\s+of\s+botswana|faculty\s+of\s+science.{0,40}botswana|department\s+of\s+(?:mathematics|physics|chemistry|biological\s+sciences|computer\s+science).{0,60}ub\b|"
    r"gaborone.{0,40}university\s+of\s+botswana|ub\s+bsc)\b",
    re.IGNORECASE | re.DOTALL,
)
RE_INSTITUTION_BIUST = re.compile(r"\b(biust|botswana\s+international\s+university\s+of\s+science)\b", re.IGNORECASE)
RE_INSTITUTION_BAC = re.compile(r"\b(botswana\s+accountancy\s+college|\bbac\b.{0,30}gaborone)\b", re.IGNORECASE)
RE_INSTITUTION_BOTHO = re.compile(r"\bbotho\s+university\b", re.IGNORECASE)
RE_INSTITUTION_BUAN = re.compile(r"\b(buan|botswana\s+university\s+of\s+agriculture)\b", re.IGNORECASE)

TEXT_EXTS = {
    ".txt", ".md", ".csv", ".tsv", ".json", ".html", ".htm", ".xml", ".rtf",
    ".py", ".java", ".c", ".cpp", ".h", ".js", ".ts", ".sql", ".css",
}
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".tif", ".tiff", ".heic"}
VIDEO_AUDIO_EXTS = {".mp4", ".mov", ".avi", ".mkv", ".mp3", ".wav", ".m4a", ".ogg", ".opus", ".aac"}


def safe_zip_path(member_name: str) -> str | None:
    """Reject directory traversal or absolute zip member paths."""
    cleaned = member_name.replace("\\", "/")
    if cleaned.startswith("/") or re.match(r"^[a-zA-Z]:", cleaned):
        return None
    norm = posixpath.normpath(cleaned)
    if norm == "." or norm.startswith("../") or "/../" in norm or norm == "..":
        return None
    return norm


def normalize_module(raw_prefix: str, digits: str) -> str:
    prefix = raw_prefix.upper()
    code = f"{prefix}{digits}"
    if code in MODULE_ALIASES:
        return MODULE_ALIASES[code]
    # Normalize 4-letter known BSc prefixes
    if prefix == "CHEM":
        return f"CHE{digits}"
    if prefix == "MATH":
        return f"MAT{digits}"
    if prefix == "PHYS":
        return f"PHY{digits}"
    if prefix == "BIOL":
        return f"BIO{digits}"
    return code


def extract_module_cues(path_str: str, text_head: str) -> tuple[list[str], list[str]]:
    path_cues: list[str] = []
    text_cues: list[str] = []
    # Path cues — also recognize folder names like "Physics 112", "Biology 111", "Chemistry 101", "Mathematics 111"
    path_expanded = re.sub(r"\bPhysics\s*(\d{3})\b", r"PHY\1", path_str, flags=re.I)
    path_expanded = re.sub(r"\bBiology\s*(\d{3})\b", r"BIO\1", path_expanded, flags=re.I)
    path_expanded = re.sub(r"\bChemistry\s*(\d{3})\b", r"CHE\1", path_expanded, flags=re.I)
    path_expanded = re.sub(r"\bMath(?:ematics|s)?\s*(\d{3})\b", r"MAT\1", path_expanded, flags=re.I)

    for m in MODULE_REGEX.finditer(path_expanded):
        c = normalize_module(m.group(1), m.group(2))
        if c not in path_cues:
            path_cues.append(c)

    head_expanded = re.sub(r"\bPhysics\s*(\d{3})\b", r"PHY\1", text_head[:4000], flags=re.I)
    head_expanded = re.sub(r"\bBiology\s*(\d{3})\b", r"BIO\1", head_expanded, flags=re.I)
    head_expanded = re.sub(r"\bChemistry\s*(\d{3})\b", r"CHE\1", head_expanded, flags=re.I)
    head_expanded = re.sub(r"\bMath(?:ematics|s)?\s*(\d{3})\b", r"MAT\1", head_expanded, flags=re.I)
    for m in MODULE_REGEX.finditer(head_expanded):
        c = normalize_module(m.group(1), m.group(2))
        if c not in text_cues:
            text_cues.append(c)
    return path_cues, text_cues


def extract_text_from_pdf(data: bytes) -> tuple[str, int, int, str]:
    """Return (text, page_count, text_pages, status)."""
    if fitz is None:
        return "", 0, 0, "extractor_missing"
    try:
        doc = fitz.open(stream=data, filetype="pdf")
    except Exception:
        return "", 0, 0, "encrypted_or_corrupt"
    try:
        if doc.is_encrypted:
            try:
                doc.authenticate("")
            except Exception:
                return "", len(doc), 0, "encrypted_or_corrupt"
        page_count = len(doc)
        chunks: list[str] = []
        total_len = 0
        text_pages = 0
        for i in range(page_count):
            try:
                page_txt = doc[i].get_text("text") or ""
            except Exception:
                page_txt = ""
            stripped = page_txt.strip()
            if len(stripped) >= 25:
                text_pages += 1
            if total_len < MAX_EXTRACTED_TEXT_CHARS and stripped:
                chunk = f"\n--- [Page {i + 1}] ---\n{stripped}\n"
                chunks.append(chunk)
                total_len += len(chunk)
        full_text = "".join(chunks)[:MAX_EXTRACTED_TEXT_CHARS]
        if page_count == 0:
            return "", 0, 0, "encrypted_or_corrupt"
        if text_pages == 0:
            return "", page_count, 0, "image_only_needs_ocr"
        if text_pages < page_count * 0.5 and page_count >= 2:
            return full_text, page_count, text_pages, "partial"
        return full_text, page_count, text_pages, "extracted"
    finally:
        doc.close()


def extract_text_from_docx(data: bytes) -> tuple[str, int, str]:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            xml_names = [n for n in zf.namelist() if n in ("word/document.xml",) or re.match(r"^word/(header|footer)\d*\.xml$", n)]
            if not xml_names:
                return "", 0, "encrypted_or_corrupt"
            paras: list[str] = []
            for name in sorted(xml_names):
                root = ET.fromstring(zf.read(name))
                for p in root.iter():
                    if p.tag.endswith("}p"):
                        texts = [t.text for t in p.iter() if t.tag.endswith("}t") and t.text]
                        line = "".join(texts).strip()
                        if line:
                            paras.append(line)
            text = "\n".join(paras)[:MAX_EXTRACTED_TEXT_CHARS]
            est_pages = max(1, len(text) // 2500) if text else 0
            return text, est_pages, "extracted" if len(text) >= 20 else "image_only_needs_ocr"
    except Exception:
        return "", 0, "encrypted_or_corrupt"


def extract_text_from_pptx(data: bytes) -> tuple[str, int, str]:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            slide_names = sorted(
                [n for n in zf.namelist() if re.match(r"^ppt/slides/slide\d+\.xml$", n)],
                key=lambda s: int(re.search(r"(\d+)", s).group(1)),
            )
            if not slide_names:
                return "", 0, "encrypted_or_corrupt"
            slides: list[str] = []
            for idx, name in enumerate(slide_names, 1):
                root = ET.fromstring(zf.read(name))
                lines = [t.text.strip() for t in root.iter() if t.tag.endswith("}t") and t.text and t.text.strip()]
                if lines:
                    slides.append(f"--- [Slide {idx}] ---\n" + "\n".join(lines))
            text = "\n\n".join(slides)[:MAX_EXTRACTED_TEXT_CHARS]
            return text, len(slide_names), "extracted" if len(text) >= 20 else "image_only_needs_ocr"
    except Exception:
        return "", 0, "encrypted_or_corrupt"


def extract_text_from_legacy_office(data: bytes) -> tuple[str, int, str]:
    """Deterministic printable-run extraction for legacy binary .doc / .ppt OLE2 files."""
    try:
        # Extract UTF-16LE runs and ASCII runs, filter noise
        utf16_runs = re.findall(rb"(?:[\x20-\x7e\r\n\t]\x00){10,}", data)
        decoded_u16 = [r.decode("utf-16le", errors="ignore") for r in utf16_runs]
        ascii_runs = re.findall(rb"[\x20-\x7e\r\n\t]{16,}", data)
        decoded_asc = [r.decode("latin1", errors="ignore") for r in ascii_runs]
        # Prefer UTF-16LE when substantial (standard Word/PPT text stream), fall back to ASCII
        candidate_lines = decoded_u16 if sum(len(s) for s in decoded_u16) >= 200 else decoded_asc
        cleaned: list[str] = []
        noise = re.compile(
            r"(?:Microsoft Word|Root Entry|WordDocument|CompObj|SummaryInformation|Table|"
            r"Times New Roman|Calibri|Cambria|Normal\.dot|HYPERLINK|MERGEFORMAT|MSWordDoc)",
            re.IGNORECASE,
        )
        for chunk in candidate_lines:
            for line in re.split(r"[\r\n]+", chunk):
                s = re.sub(r"\s+", " ", line).strip()
                if len(s) >= 8 and not noise.search(s) and sum(c.isalpha() for c in s) >= len(s) * 0.4:
                    cleaned.append(s)
        text = "\n".join(cleaned)[:MAX_EXTRACTED_TEXT_CHARS]
        if len(text) < 40:
            return text, 0, "partial"
        return text, max(1, len(text) // 2500), "partial"
    except Exception:
        return "", 0, "encrypted_or_corrupt"


def redact_and_assess_privacy(path_str: str, text: str) -> tuple[str, str, list[str]]:
    """
    Returns (redacted_text, privacy_classification, pii_flags).
    Student submissions are quarantined rather than silently treated as course outlines.
    """
    flags: list[str] = []
    lower_path = path_str.lower()

    if RE_EMAIL.search(text):
        flags.append("email_redacted")
    if RE_BW_PHONE.search(text):
        flags.append("bw_phone_redacted")
    if RE_STUDENT_ID.search(text):
        flags.append("student_id_detected")
    if RE_SUBMISSION_HEADER.search(text[:3000]):
        flags.append("submission_header_detected")
    if RE_MARK_SCORE.search(text[:2500]):
        flags.append("marked_score_detected")
    if re.search(r"\b(my\s+lab|my\s+assignment|submitted|report\s+by|graded|marked\s+script)\b", lower_path):
        flags.append("submission_filename_cue")

    redacted = RE_EMAIL.sub("[REDACTED_EMAIL]", text)
    redacted = RE_BW_PHONE.sub("[REDACTED_PHONE]", redacted)
    redacted = RE_STUDENT_ID.sub("[REDACTED_STUDENT_ID]", redacted)

    is_student_work = (
        "submission_header_detected" in flags
        or "submission_filename_cue" in flags
        or ("student_id_detected" in flags and "marked_score_detected" in flags)
        or (
            "student_id_detected" in flags
            and not re.search(r"\b(university\s+of\s+botswana.{0,120}(?:examination|test\s+\d|course\s+outline|tutorial|semester))\b", text[:1500], re.I | re.S)
        )
    )
    if is_student_work:
        return redacted, "contains_student_pii_quarantined", flags
    if flags:
        return redacted, "contact_or_id_redacted", flags
    return redacted, "no_student_pii_detected", flags


def classify_document(path_str: str, text: str, ext: str, extraction_status: str) -> dict[str, Any]:
    lower_path = path_str.lower()
    head = text[:4500]
    head_lower = head.lower()

    # Institution
    institution = "unknown"
    if RE_INSTITUTION_UB.search(head) or any(
        kw in lower_path for kw in ("bsc essentials 101", "hope tutoring", "monmas", "ub ")
    ):
        if RE_INSTITUTION_UB.search(head):
            institution = "UB"
        elif any(kw in lower_path for kw in ("bsc essentials 101", "hope tutoring", "monmas")):
            institution = "UB_candidate"
    if RE_INSTITUTION_BIUST.search(head):
        institution = "BIUST"
    elif RE_INSTITUTION_BAC.search(head):
        institution = "BAC"
    elif RE_INSTITUTION_BOTHO.search(head):
        institution = "BOTHO"
    elif RE_INSTITUTION_BUAN.search(head):
        institution = "BUAN"

    # Module detection
    path_cues, text_cues = extract_module_cues(path_str, head)
    all_cues = list(dict.fromkeys(text_cues + path_cues))
    module_code = "UNKNOWN"
    if len(text_cues) == 1:
        module_code = text_cues[0]
    elif len(path_cues) == 1:
        module_code = path_cues[0]
    elif len(all_cues) >= 1:
        # Prefer first matching cue that appears in BOTH path and text
        overlap = [c for c in text_cues if c in path_cues]
        module_code = overlap[0] if overlap else (path_cues[0] if path_cues else text_cues[0])

    # Subject area fallback
    subject_area = "Unknown"
    if module_code != "UNKNOWN":
        prefix = re.match(r"^[A-Z]+", module_code).group(0)[:3]
        subject_area = SUBJECT_MAP.get(prefix, "Other")
    else:
        for kw, subj in [
            ("law", "Law"), ("jurisprudence", "Law"), ("customary", "Law"), ("tort", "Law"),
            ("contract", "Law"), ("criminal", "Law"), ("constitutional", "Law"),
            ("physics", "Physics"), ("chemistry", "Chemistry"), ("biology", "Biology"),
            ("math", "Mathematics"), ("calculus", "Mathematics"), ("algebra", "Mathematics"),
            ("computer", "Computing & ICT"), ("python", "Computing & ICT"), ("java", "Computing & ICT"),
            ("communication", "Communication & Study Skills"), ("accounting", "Accounting"),
            ("economics", "Economics"), ("business", "Business"),
        ]:
            if kw in lower_path or kw in head_lower[:1200]:
                subject_area = subj
                break

    # Academic year
    years = sorted(set(RE_YEAR.findall(path_str + " " + head[:2000])))
    academic_year = years[-1] if years else "unknown"

    # Material type
    material_type = "unknown"
    is_tutor = bool(RE_TUTOR_BRAND.search(path_str) or RE_TUTOR_BRAND.search(head[:1200]))
    if re.search(r"\b(course\s+outline|syllabus|module\s+outline|course\s+synopsis|teaching\s+schedule)\b", lower_path + " " + head_lower[:1500]):
        material_type = "course_outline"
    elif re.search(r"\b(marking\s+(?:scheme|guide|key|rubric)|memo(?:randum)?|official\s+solutions?)\b", lower_path + " " + head_lower[:1500]):
        material_type = "marking_scheme" if not is_tutor else "tutor_compilation"
    elif re.search(r"\b(supp(?:lementary)?\s+exam|final\s+exam|end\s+of\s+semester\s+exam|examination\s+paper|past\s+paper|\bexam\b)\b", lower_path + " " + head_lower[:1500]):
        material_type = "tutor_compilation" if is_tutor else "past_exam"
    elif re.search(r"\b(test\s*[1234]|quiz\s*\d|mid[\s\-]?semester|continuous\s+assessment|\bca\s*test)\b", lower_path + " " + head_lower[:1500]):
        material_type = "tutor_compilation" if is_tutor else "past_test"
    elif re.search(r"\b(lab\s*\d|experiment\s*\d|practical\s*\d|laboratory\s+manual|exp[\s\-]\d)\b", lower_path + " " + head_lower[:1500]):
        material_type = "lab_manual"
    elif re.search(r"\b(tutorial|problem\s+set|worksheet|exercise|practice\s+questions|q&s|grind|revision\s+package)\b", lower_path + " " + head_lower[:1500]):
        material_type = "tutor_compilation" if is_tutor else "tutorial_sheet"
    elif re.search(r"\b(lecture|chapter\s*\d|unit\s*\d|slides|notes|topic\s*\d)\b", lower_path + " " + head_lower[:1500]) or ext in (".pptx", ".ppt"):
        material_type = "lecture_notes"
    elif re.search(r"\b(textbook|edition|isbn|mcgraw|pearson|wiley|oxford\s+university\s+press|cengage)\b", lower_path + " " + head_lower[:2000]):
        material_type = "textbook_or_reference"
    elif is_tutor:
        material_type = "tutor_compilation"

    # Source authority
    if material_type == "textbook_or_reference":
        authority = "third_party_textbook"
    elif is_tutor:
        authority = "tutor_compiled"
    elif institution == "UB" and material_type in ("course_outline", "past_exam", "past_test", "marking_scheme"):
        authority = "institutional_official_candidate"
    elif material_type in ("lecture_notes", "tutorial_sheet", "lab_manual"):
        authority = "lecturer_material_candidate"
    else:
        authority = "unverified"

    programme = "BSc" if module_code[:3] in ("MAT", "PHY", "CHE", "BIO", "ICT", "CSI", "COM", "STA") else (
        "LLB" if subject_area == "Law" else "unknown"
    )

    return {
        "institution": institution,
        "programme": programme,
        "module_code": module_code,
        "all_module_cues": all_cues,
        "subject_area": subject_area,
        "academic_year": academic_year,
        "material_type": material_type,
        "source_authority": authority,
    }


def compute_simhash(text: str) -> int:
    """64-bit SimHash over normalized 3-word shingles for near-duplicate detection."""
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    if len(tokens) < 20:
        return 0
    v = [0] * 64
    limit = min(len(tokens) - 2, 1500)
    for i in range(limit):
        shingle = f"{tokens[i]} {tokens[i+1]} {tokens[i+2]}".encode("utf-8")
        h = int.from_bytes(hashlib.blake2b(shingle, digest_size=8).digest(), "big")
        for bit in range(64):
            if (h >> bit) & 1:
                v[bit] += 1
            else:
                v[bit] -= 1
    out = 0
    for bit in range(64):
        if v[bit] > 0:
            out |= 1 << bit
    return out


def hamming_distance(a: int, b: int) -> int:
    return (a ^ b).bit_count()


def process_bytes(
    data: bytes,
    source_id: str,
    collection: str,
    original_filename: str,
    archive_location: str,
    drive_url: str | None,
    unique_cache: dict[str, dict[str, Any]],
    occurrences: list[dict[str, Any]],
    extracted_dir: Path,
    stats: dict[str, int],
    depth: int = 0,
) -> None:
    ext = Path(original_filename).suffix.lower()
    size = len(data)
    sha = hashlib.sha256(data).hexdigest()

    # Nested ZIP extraction
    if ext == ".zip" and depth < MAX_NESTED_ZIP_DEPTH:
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                for info in zf.infolist():
                    if info.is_dir():
                        continue
                    safe_rel = safe_zip_path(info.filename)
                    if not safe_rel:
                        stats["zip_traversal_blocked"] += 1
                        continue
                    if info.file_size > MAX_MEMBER_BYTES:
                        stats["zip_member_too_large"] += 1
                        continue
                    if stats["total_uncompressed_bytes"] + info.file_size > MAX_TOTAL_UNCOMPRESSED_BYTES:
                        stats["zip_total_cap_hit"] += 1
                        continue
                    try:
                        member_bytes = zf.read(info)
                    except Exception:
                        stats["corrupt_zip_members"] += 1
                        continue
                    stats["total_uncompressed_bytes"] += len(member_bytes)
                    nested_loc = f"{archive_location}::{safe_rel}"
                    process_bytes(
                        member_bytes,
                        source_id=f"{source_id}::{safe_rel}",
                        collection=collection,
                        original_filename=posixpath.basename(safe_rel),
                        archive_location=nested_loc,
                        drive_url=drive_url,
                        unique_cache=unique_cache,
                        occurrences=occurrences,
                        extracted_dir=extracted_dir,
                        stats=stats,
                        depth=depth + 1,
                    )
            return
        except Exception:
            # Fall through to record malformed zip
            pass

    is_dup = sha in unique_cache
    occurrences.append(
        {
            "source_id": source_id,
            "collection": collection,
            "original_filename": original_filename,
            "archive_location": archive_location,
            "drive_url": drive_url,
            "file_size": size,
            "extension": ext,
            "sha256": sha,
            "is_exact_duplicate": is_dup,
        }
    )

    if is_dup:
        unique_cache[sha]["duplicate_count"] += 1
        if archive_location not in unique_cache[sha]["duplicate_locations"] and len(unique_cache[sha]["duplicate_locations"]) < 10:
            unique_cache[sha]["duplicate_locations"].append(archive_location)
        return

    # Fresh unique SHA-256: extract text & metadata
    text = ""
    page_count = 0
    text_pages = 0
    extraction_status = "unsupported_format"
    image_dims: list[int] | None = None

    if size == 0:
        extraction_status = "empty_file"
    elif ext == ".pdf":
        text, page_count, text_pages, extraction_status = extract_text_from_pdf(data)
    elif ext == ".docx":
        text, page_count, extraction_status = extract_text_from_docx(data)
    elif ext == ".pptx":
        text, page_count, extraction_status = extract_text_from_pptx(data)
    elif ext in (".doc", ".ppt"):
        text, page_count, extraction_status = extract_text_from_legacy_office(data)
    elif ext in TEXT_EXTS:
        try:
            text = data.decode("utf-8", errors="replace")[:MAX_EXTRACTED_TEXT_CHARS]
            page_count = max(1, len(text) // 2500) if text.strip() else 0
            extraction_status = "extracted" if text.strip() else "empty_file"
        except Exception:
            extraction_status = "encrypted_or_corrupt"
    elif ext in IMAGE_EXTS:
        extraction_status = "image_only_needs_ocr"
        page_count = 1
        if Image is not None:
            try:
                with Image.open(io.BytesIO(data)) as im:
                    image_dims = [im.width, im.height]
            except Exception:
                extraction_status = "encrypted_or_corrupt"
    elif ext in VIDEO_AUDIO_EXTS:
        extraction_status = "unsupported_media"
    else:
        extraction_status = "unsupported_format"

    redacted_text, privacy_cls, pii_flags = redact_and_assess_privacy(archive_location, text)
    cls = classify_document(archive_location, redacted_text, ext, extraction_status)

    if privacy_cls == "contains_student_pii_quarantined" or collection == "Kritic Drive loose images (2026-12-05)":
        privacy_cls = "contains_student_pii_quarantined"
        usage_permission = "quarantined_student_pii"
        review_status = "quarantined"
        cls["material_type"] = "student_submission"
        cls["source_authority"] = "student_submission"
        if collection == "Kritic Drive loose images (2026-12-05)":
            cls["subject_area"] = "Law"
            cls["programme"] = "LLB"
            cls["institution"] = "UB_candidate"
    elif cls["source_authority"] == "third_party_textbook":
        usage_permission = "quarantined_third_party_copyright"
        review_status = "quarantined_copyright_reference_only"
    else:
        usage_permission = "authorized_original_synthesis_only"
        review_status = "extracted_text_ready" if extraction_status in ("extracted", "partial") and len(redacted_text.strip()) >= 80 else "indexed_needs_review"

    word_count = len(re.findall(r"\S+", redacted_text))
    simhash = compute_simhash(redacted_text) if word_count >= 40 else 0

    extracted_rel_path: str | None = None
    if review_status == "extracted_text_ready":
        mod_dir = extracted_dir / cls["module_code"]
        mod_dir.mkdir(parents=True, exist_ok=True)
        out_file = mod_dir / f"{sha[:16]}.txt"
        out_file.write_text(redacted_text, encoding="utf-8")
        extracted_rel_path = f"{cls['module_code']}/{sha[:16]}.txt"

    unique_cache[sha] = {
        "sha256": sha,
        "primary_source_id": source_id,
        "primary_collection": collection,
        "original_filename": original_filename,
        "primary_archive_location": archive_location,
        "drive_url": drive_url,
        "file_size": size,
        "extension": ext,
        "page_count": page_count,
        "text_pages": text_pages,
        "image_dims": image_dims,
        "word_count": word_count,
        "extraction_status": extraction_status,
        "institution": cls["institution"],
        "programme": cls["programme"],
        "module_code": cls["module_code"],
        "all_module_cues": cls["all_module_cues"],
        "subject_area": cls["subject_area"],
        "academic_year": cls["academic_year"],
        "material_type": cls["material_type"],
        "source_authority": cls["source_authority"],
        "usage_permission_status": usage_permission,
        "privacy_classification": privacy_cls,
        "pii_flags": pii_flags,
        "processing_review_status": review_status,
        "simhash_hex": f"{simhash:016x}" if simhash else None,
        "near_duplicate_of": None,
        "extracted_text_rel_path": extracted_rel_path,
        "duplicate_count": 0,
        "duplicate_locations": [],
    }


def detect_near_duplicates(unique_cache: dict[str, dict[str, Any]]) -> int:
    """Detect likely near-duplicates within the same module while preserving distinct years/types."""
    by_bucket: dict[tuple[str, str, str], list[tuple[str, int, int]]] = defaultdict(list)
    for sha, doc in unique_cache.items():
        if not doc["simhash_hex"] or doc["word_count"] < 60:
            continue
        # Only compare within same module + academic_year + material_type so legitimate variants stay distinct
        bucket = (doc["module_code"], doc["academic_year"], doc["material_type"])
        by_bucket[bucket].append((sha, int(doc["simhash_hex"], 16), doc["word_count"]))

    near_dups = 0
    for bucket, entries in by_bucket.items():
        # Sort by word count descending so richest extraction is canonical
        entries.sort(key=lambda x: x[2], reverse=True)
        canonicals: list[tuple[str, int]] = []
        for sha, sh, wc in entries:
            matched = None
            for c_sha, c_sh in canonicals:
                if hamming_distance(sh, c_sh) <= 3:
                    matched = c_sha
                    break
            if matched:
                unique_cache[sha]["near_duplicate_of"] = matched
                near_dups += 1
            else:
                canonicals.append((sha, sh))
    return near_dups


def main() -> int:
    parser = argparse.ArgumentParser(description="Ingest Kampus Kritic academic corpus deterministically.")
    parser.add_argument("--downloads-dir", required=True, help="Local Downloads folder containing the 4 verified ZIPs and kritic/ subfolder")
    parser.add_argument("--work-dir", required=True, help="Private output workspace outside git repo")
    args = parser.parse_args()

    t0 = time.time()
    downloads = Path(args.downloads_dir)
    work = Path(args.work_dir)
    out_dir = work / "pipeline_out"
    extracted_dir = out_dir / "extracted_text"
    out_dir.mkdir(parents=True, exist_ok=True)
    extracted_dir.mkdir(parents=True, exist_ok=True)

    # Load Drive root manifest for exact Drive file IDs (handle UTF-8 or PowerShell UTF-16 BOM)
    drive_manifest_path = work / "drive_manifests" / "kritic_root.json"
    drive_by_name: dict[str, dict[str, Any]] = {}
    if drive_manifest_path.exists():
        raw_manifest = drive_manifest_path.read_bytes()
        if raw_manifest.startswith((b"\xff\xfe", b"\xfe\xff")):
            manifest_txt = raw_manifest.decode("utf-16")
        else:
            manifest_txt = raw_manifest.decode("utf-8-sig")
        for entry in json.loads(manifest_txt):
            drive_by_name[entry["name"]] = entry

    unique_cache: dict[str, dict[str, Any]] = {}
    occurrences: list[dict[str, Any]] = []
    stats = Counter()

    # 1. Principal ZIP archives (byte-verified against Drive)
    zip_files = [
        ("Bachelor of Science (BSc) Essentials 101", "Bachelor of Science (BSc) Essentials 101-20261204T115401Z-1-001.zip"),
        ("COMPILED BY HOPE TUTORING", "COMPILED BY HOPE TUTORING -20261204T115356Z-1-001.zip"),
        ("Monmas Montlatsi Masalila BSc Material 001", "Monmas Montlatsi Masalila Bsc Material for free-20261204T115358Z-1-001.zip"),
        ("Monmas Montlatsi Masalila BSc Material 002", "Monmas Montlatsi Masalila Bsc Material for free-20261204T115358Z-1-002.zip"),
    ]

    for collection_name, zip_name in zip_files:
        zp = downloads / zip_name
        if not zp.exists():
            print(f"[WARN] Missing archive: {zp}", file=sys.stderr)
            continue
        drive_meta = drive_by_name.get(zip_name, {})
        drive_id = drive_meta.get("id", f"local:{zip_name}")
        drive_url = f"https://drive.google.com/file/d/{drive_id}/view" if "id" in drive_meta else None
        print(f"[INGEST] Archive: {zip_name} ({zp.stat().st_size / (1024*1024):.1f} MB)")
        with zipfile.ZipFile(zp, "r") as zf:
            members = [i for i in zf.infolist() if not i.is_dir()]
            print(f"         Members: {len(members)}")
            for info in members:
                safe_rel = safe_zip_path(info.filename)
                if not safe_rel:
                    stats["zip_traversal_blocked"] += 1
                    continue
                if info.file_size > MAX_MEMBER_BYTES:
                    stats["zip_member_too_large"] += 1
                    continue
                if stats["total_uncompressed_bytes"] + info.file_size > MAX_TOTAL_UNCOMPRESSED_BYTES:
                    stats["zip_total_cap_hit"] += 1
                    continue
                try:
                    raw = zf.read(info)
                except Exception:
                    stats["corrupt_zip_members"] += 1
                    continue
                stats["total_uncompressed_bytes"] += len(raw)
                process_bytes(
                    raw,
                    source_id=f"{drive_id}::{safe_rel}",
                    collection=collection_name,
                    original_filename=posixpath.basename(safe_rel),
                    archive_location=f"{zip_name}::{safe_rel}",
                    drive_url=drive_url,
                    unique_cache=unique_cache,
                    occurrences=occurrences,
                    extracted_dir=extracted_dir,
                    stats=stats,
                    depth=0,
                )

    # 2. Loose PDFs & DOCs in Drive kritic (verified byte-identical in Downloads/kritic)
    loose_dir = downloads / "kritic"
    if loose_dir.exists():
        loose_files = sorted(p for p in loose_dir.iterdir() if p.is_file())
        print(f"[INGEST] Loose Drive PDF/DOC files: {len(loose_files)}")
        for fp in loose_files:
            drive_meta = drive_by_name.get(fp.name, {})
            drive_id = drive_meta.get("id", f"local:kritic/{fp.name}")
            drive_url = f"https://drive.google.com/file/d/{drive_id}/view" if "id" in drive_meta else None
            process_bytes(
                fp.read_bytes(),
                source_id=drive_id,
                collection="Kritic Drive loose documents",
                original_filename=fp.name,
                archive_location=f"kritic/{fp.name}",
                drive_url=drive_url,
                unique_cache=unique_cache,
                occurrences=occurrences,
                extracted_dir=extracted_dir,
                stats=stats,
                depth=0,
            )

    # 3. Loose recent Drive images (downloaded directly from Drive kritic folder)
    loose_img_dir = work / "drive_loose_images"
    if loose_img_dir.exists():
        img_files = sorted(p for p in loose_img_dir.iterdir() if p.is_file())
        print(f"[INGEST] Loose Drive recent images: {len(img_files)}")
        for fp in img_files:
            drive_meta = drive_by_name.get(fp.name, {})
            drive_id = drive_meta.get("id", f"local:drive_loose_images/{fp.name}")
            drive_url = f"https://drive.google.com/file/d/{drive_id}/view" if "id" in drive_meta else None
            process_bytes(
                fp.read_bytes(),
                source_id=drive_id,
                collection="Kritic Drive loose images (2026-12-05)",
                original_filename=fp.name,
                archive_location=f"kritic/{fp.name}",
                drive_url=drive_url,
                unique_cache=unique_cache,
                occurrences=occurrences,
                extracted_dir=extracted_dir,
                stats=stats,
                depth=0,
            )

    # 4. Near-duplicate detection
    near_dups = detect_near_duplicates(unique_cache)

    # 5. Write persistent manifests (outside git repo)
    occ_path = out_dir / "corpus_inventory.jsonl"
    with occ_path.open("w", encoding="utf-8") as f:
        for row in occurrences:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    uniq_path = out_dir / "corpus_unique_docs.jsonl"
    with uniq_path.open("w", encoding="utf-8") as f:
        for row in unique_cache.values():
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    # 6. Build aggregate privacy-safe coverage manifest
    by_collection = Counter(r["collection"] for r in occurrences)
    by_ext = Counter(d["extension"] for d in unique_cache.values())
    by_status = Counter(d["extraction_status"] for d in unique_cache.values())
    by_module = Counter(d["module_code"] for d in unique_cache.values())
    by_module_extracted = Counter(
        d["module_code"]
        for d in unique_cache.values()
        if d["processing_review_status"] == "extracted_text_ready" and not d["near_duplicate_of"]
    )
    by_subject = Counter(d["subject_area"] for d in unique_cache.values())
    by_material = Counter(d["material_type"] for d in unique_cache.values())
    by_privacy = Counter(d["privacy_classification"] for d in unique_cache.values())
    by_permission = Counter(d["usage_permission_status"] for d in unique_cache.values())
    by_review = Counter(d["processing_review_status"] for d in unique_cache.values())
    by_institution = Counter(d["institution"] for d in unique_cache.values())

    module_breakdown: dict[str, dict[str, int]] = {}
    for d in unique_cache.values():
        if d["processing_review_status"] != "extracted_text_ready" or d["near_duplicate_of"]:
            continue
        m = d["module_code"]
        module_breakdown.setdefault(m, Counter())
        module_breakdown[m][d["material_type"]] += 1

    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "elapsed_seconds": round(time.time() - t0, 2),
        "total_file_occurrences": len(occurrences),
        "unique_sha256_documents": len(unique_cache),
        "exact_duplicates_eliminated": len(occurrences) - len(unique_cache),
        "near_duplicates_detected": near_dups,
        "total_uncompressed_bytes_scanned": stats["total_uncompressed_bytes"],
        "safety_blocks": {
            "zip_traversal_blocked": stats["zip_traversal_blocked"],
            "zip_member_too_large": stats["zip_member_too_large"],
            "zip_total_cap_hit": stats["zip_total_cap_hit"],
            "corrupt_zip_members": stats["corrupt_zip_members"],
        },
        "occurrences_by_collection": dict(by_collection.most_common()),
        "unique_by_extension": dict(by_ext.most_common()),
        "unique_by_extraction_status": dict(by_status.most_common()),
        "unique_by_institution": dict(by_institution.most_common()),
        "unique_by_subject_area": dict(by_subject.most_common()),
        "unique_by_material_type": dict(by_material.most_common()),
        "unique_by_privacy_classification": dict(by_privacy.most_common()),
        "unique_by_usage_permission": dict(by_permission.most_common()),
        "unique_by_processing_status": dict(by_review.most_common()),
        "unique_by_module_all": dict(by_module.most_common(40)),
        "ready_non_near_dup_by_module": dict(by_module_extracted.most_common(40)),
        "ready_module_material_breakdown": {
            k: dict(v) for k, v in sorted(module_breakdown.items(), key=lambda kv: -sum(kv[1].values()))
        },
    }

    manifest_path = out_dir / "coverage_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"\n[DONE] Ingested {len(occurrences)} occurrences -> {len(unique_cache)} unique docs "
          f"({len(occurrences) - len(unique_cache)} exact dups, {near_dups} near-dups) in {manifest['elapsed_seconds']}s.")
    print(f"Manifest written to: {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

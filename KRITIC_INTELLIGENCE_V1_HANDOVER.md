# KAMPUS — KRITIC PRECOMPUTED ACADEMIC INTELLIGENCE SYSTEM (v1)
## Technical Handover, Measured Evaluation Report & Astra Independent Audit Guide

> **Library Version:** `2026-12-05.1`
> **Generated:** `2026-12-05`
> **Production Site:** https://kampusbw.site
> **Repository:** https://github.com/panashemus/kampusfinalversion
> **Privacy & Security Guarantee:** This handover contains zero API keys, zero OAuth tokens, zero Google Drive URLs, zero identifiable student submissions, and zero raw copyrighted excerpts.

---

## 1. Executive Summary

Kritic v1 introduces Kampus's **Precomputed Academic Intelligence System**: a versioned, partitioned, server-side academic knowledge library paired with a zero-inference conservative 3-path routing engine that resolves predictable Botswana university academic questions in single-digit milliseconds with **zero external Gemini calls and zero student/shared AI quota deductions**, while seamlessly handing off nuanced, personal, calculation-heavy, attachment-bearing, and follow-up turns to live Gemini Flash-Lite / Flash tutoring with full conversation continuity.

**Key verified milestones achieved in v1:**
- **Complete 3.17 GB corpus deterministically ingested and audited** outside the repository: **2,162** file occurrences across all 4 principal archives + 43 loose Drive PDFs/DOCs + 14 loose Law student script JPEGs → **1,492** unique SHA-256 documents (**670** exact duplicates removed, **43** near-duplicates grouped, **53** student-PII files quarantined, **3** third-party textbooks quarantined, **915** PII-scrubbed texts extracted).
- **13 validated academic partitions authored**: **135** atomic research findings (`FND-*`) and **601** published curated response variants (`RSP-*`) across **12 UB BSc/GenEd modules** (`MAT111`, `MAT122`, `PHY112`, `PHY122`, `CHE101`, `CHE102`, `BIO111`, `BIO112`, `ICT121`, `ICT122`, `ICT141`, `COM141`) plus **`LAW_FOUNDATIONS`** (Botswana LLB foundational legal method), hitting **20/20 distinct pedagogical approaches** on all six flagship intents (`MAT111`, `PHY112`, `CHE101`, `BIO111`, `ICT121` Pass Strategy; `LAW_FOUNDATIONS` Starting Out).
- **Conservative zero-inference routing verified**: On a 120-prompt held-out evaluation set (55 positives, 65 hard negatives), achieved **0.00% False Curated Match Rate** (0 false positives; target `< 0.5%`), **100.0% recall**, and **2.90 ms p95** server-side retrieval latency. Under **1,000 simulated concurrent users**, measured **1.11 ms p95** (`2.00 ms` p99, `663.9 ms` total wall time) with **zero cross-institution leaks** and **zero Gemini calls** on Path A.
- **Controlled, reversible deployment**: Built and deployed cleanly to Vercel Preview (`dpl_J1Sb9F55AdJWzWUmGYMBbMGMnhqp`, `READY`) and merged to `main` with `KRITIC_CURATED_MODE=allowlist` restricting direct curated delivery strictly to the verified founder/test allowlist while preserving 100% of existing live Kritic behavior for all other students.

---

## 2. Repository Branch and Commit Identifiers

- **Base `origin/main` before work:** `eeb6aa1f81bcd1fd9801ebb77ffdaf415f31dad7` (`Teach law by issue, jurisdiction and verified authority`)
- **Feature branch:** `feat/kritic-precomputed-intelligence-v1`
  - Implementation commit: `8385e1412dbbb0a040101ab8b3720bb373a23c85` (`feat: implement Kritic Precomputed Academic Intelligence v1 across 13 modules`)
- **Production `main` merge commit:** `b7c6e061b8a67020720c3dbecc5268c55ef41cf8` (`Merge feat/kritic-precomputed-intelligence-v1: Kritic Precomputed Academic Intelligence v1 (allowlist-gated)`)
- **Unrelated branches preserved untouched:** `docs/architecture-and-agent-sync` (`a392f14`) and all existing remote agent branches remain untouched.

---

## 3. Actual Implementation Status

| Phase | Scope | Status |
|---|---|---|
| Phase 1 | Inspect production baseline, git sync, tests, Supabase, Vercel | **Completed** |
| Phase 2 | Deterministic, resumable ingestion, SHA-256 & SimHash dedup, PII quarantine | **Completed** |
| Phase 3 | Additive SQL migration, typed library schema, validator, manifest | **Completed** (PGlite verified; see Section 7 for live Supabase DDL step) |
| Phase 4 | Initial high-potency academic intent packs (13 modules, 135 findings, 601 responses) | **Completed (v1 initial release)** |
| Phase 5 | Zero-inference conservative 3-path router, non-repetition, continuity, idempotency | **Completed** |
| Phase 6 | Quota isolation, failure/outage handling, AdminDashboard telemetry & kill switch | **Completed** |
| Phase 7 | Unit, DB/RLS, held-out 120-prompt eval, 1,000-user load, Wow Test, Next.js build | **Completed — 100% passing** |
| Phase 8 | Vercel Preview build + controlled `allowlist` production merge | **Completed** (`KRITIC_CURATED_MODE=allowlist`) |
| Phase 9 | Astra review bundle (`docs/ASTRA-REVIEW-BUNDLE.json`) & v1 handover | **Completed** |
| Phase 10 | Ongoing corpus expansion (OCR on 443 image-only scans, Year 2+ & non-UB universities) | **Queued (resumable manifest maintained)** |

---

## 4. Existing Architecture Before Changes

Prior to v1 (`eeb6aa1`):
- `app/api/kritic-audit/route.ts` authenticated verified students, validated course profiles (`lib/kritic-intake.ts`, `lib/kritic-validation.ts`), short-circuited only provider-status questions, loaded a small compact env-var JSON pack (`KRITIC_ACADEMIC_PACKS` via `lib/kritic-learning.ts` + static topic cues in `lib/kritic-module-reference.ts` and `lib/kritic-law.ts`), and sent **every** academic question to Gemini (`gemini-3.5-flash-lite` for quick tutoring, `gemini-3.8-flash` for assessments/Exam Rescue/final turn, conditional `gemini-4-hydrogen` on eligible final turn only when verified project/key pin + flag were set).
- Every academic turn deducted `1` from the student's 20/UTC-day budget and `1` from the shared 100/UTC-day `kritic:global` budget via `reserve_kritic_request_v3()` (verified owner exempt via `has_unlimited_kritic_requests()`), refunded on total provider failure via `release_failed_kritic_request_v2()`, and logged provider attempts in `gemini_attempts` shared with Cirkles moderation.
- `necessary kritic` contained 228 shortlist candidate texts with `approved_for_production: 0` and no structured findings, intent catalogue, curated variant library, non-repetition state, idempotency cache, or zero-inference router.

---

## 5. New Architecture After Changes

```text
Student Request -> POST /api/kritic-audit
  1. Auth + Verified Student + Valid Course + Input Validation
  2. Idempotency Replay Check (kritic_request_idempotency) -> exact replay, 0 extra quota/rotation
  3. Provider Status Fast Path (unchanged)
  4. Zero-Inference Conservative Resolver (lib/kritic-intelligence-router.ts)
     - Lazy-loads ONLY 1 matched module partition from server-only LRU store (lib/kritic-intelligence-store.ts)
     - Evaluates 12 hard disqualifiers, institution/jurisdiction isolation, expiry, & review status
     - Consults feature switch (KRITIC_CURATED_MODE + kritic_runtime_config)
     |
     +--> PATH A: DIRECT CURATED INTELLIGENCE (when eligible & switch allows)
     |    - Separate anti-abuse rate check (reserve_kritic_curated_interaction: 20/min, 120/day)
     |    - ZERO Gemini calls, ZERO AI quota deductions, ZERO final_turn impact
     |    - Selects unseen variant & diverse teaching approach (kritic_variant_history)
     |    - Saves idempotency payload + privacy-safe telemetry (provider_attempts_avoided = 1)
     |    - Returns instantly (< 20 ms server-side); client persists exact rendered text to kritic_messages
     |
     +--> PATH B: CURATED KNOWLEDGE + LIVE PERSONALISATION
     |    - Injects top <=3 compact validated findings (stripped of private provenance) into Flash-Lite
     |    - Includes full conversation history (verbatim prior curated turns) & teaching-approach adaptation
     |    - Uses existing reserve_kritic_request_v3() & Gemini fallback chain
     |
     +--> PATH C: SUBSTANTIAL LIVE REASONING
          - Preserves Exam Rescue, attachments (PDF/DOCX/DOC/TXT/images), discussion sources,
            complex proofs, Flash routing, refunds, and conditional final-turn Hydrogen untouched
          - On provider outage: rescues ONLY if an eligible Path A match genuinely answered the prompt
```

---

## 6. Files Created and Modified

### Modified Files (7)
- [app/api/kritic-audit/route.ts](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/app/api/kritic-audit/route.ts) — Integrated idempotency replay, zero-inference 3-path routing before quota reservation, Path A direct delivery, Path B finding injection & approach adaptation, outage rescue, and privacy-safe telemetry.
- [components/KampusKritic.tsx](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/components/KampusKritic.tsx) — Client idempotency key generation/retry reuse, exact rendered message + provenance persistence in `kritic_messages`, and subtle helpful/needs-improvement feedback buttons.
- [components/AdminDashboard.tsx](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/components/AdminDashboard.tsx) — Extended existing `Academic AI usage` section with Precomputed Intelligence telemetry (24h routing paths, avoided calls, 7d p95 retrieval latency, repeat rate, module coverage, research priority queue) and admin mode rollback controls (`off | allowlist | shadow | on`).
- [lib/kritic-intake.ts](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/lib/kritic-intake.ts) — Admitted genuine short Botswana academic prompts (e.g., `"i dont get law"`, `"explain osmosis"`, `"quiz me mat111"`, Setswana distress phrases) while keeping greetings and placeholders blocked.
- [lib/kritic-validation.ts](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/lib/kritic-validation.ts) — Added bounded validation for optional `idempotencyKey` and `chatId`.
- [next.config.js](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/next.config.js) — Added `outputFileTracingIncludes` for `/api/kritic-audit` (`./data/kritic-intelligence/**/*`) so Vercel serverless bundles always include partitioned intelligence JSONs server-side only.
- [docs/KRITIC-GEMINI4-ROUTING.md](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/docs/KRITIC-GEMINI4-ROUTING.md) — Documented the v1 Precomputed Academic Intelligence layer and rollback path.

### Created Files (32)
- **Runtime engine:**
  - [lib/kritic-intelligence-types.ts](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/lib/kritic-intelligence-types.ts)
  - [lib/kritic-intelligence-store.ts](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/lib/kritic-intelligence-store.ts)
  - [lib/kritic-intelligence-router.ts](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/lib/kritic-intelligence-router.ts)
  - [lib/kritic-intelligence-service.ts](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/lib/kritic-intelligence-service.ts)
- **Database migration:**
  - [supabase/migrations/20261205030000_kritic_precomputed_intelligence.sql](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/supabase/migrations/20261205030000_kritic_precomputed_intelligence.sql)
- **Partitioned Intelligence Library (15 JSON files):**
  - `data/kritic-intelligence/intents.json`, `data/kritic-intelligence/manifest.json`
  - `data/kritic-intelligence/modules/{BIO111,BIO112,CHE101,CHE102,COM141,ICT121,ICT122,ICT141,LAW_FOUNDATIONS,MAT111,MAT122,PHY112,PHY122}.json`
- **Deterministic Ingestion, Validation, Seeding & Benchmarking Pipeline (6 scripts):**
  - `scripts/kritic-corpus/ingest_corpus.py`
  - `scripts/kritic-corpus/build_evidence_dossiers.py`
  - `scripts/kritic-corpus/validate_library.mjs`
  - `scripts/kritic-corpus/build_supabase_seed.mjs`
  - `scripts/kritic-corpus/build_astra_review_bundle.mjs`
  - `scripts/kritic-corpus/run_wow_benchmark.mjs`
- **Automated Tests (2 suites):**
  - [tests/kritic-intelligence-routing.test.cjs](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/tests/kritic-intelligence-routing.test.cjs)
  - [tests/kritic-intelligence.database.mjs](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/tests/kritic-intelligence.database.mjs)
- **Handover & Audit Artifacts (4 files):**
  - `docs/ASTRA-REVIEW-BUNDLE.json`
  - `docs/KRITIC-RESEARCH-PROGRESS.json`
  - `docs/KRITIC-WOW-BENCHMARK.json`
  - `KRITIC_INTELLIGENCE_V1_HANDOVER.md`

---

## 7. Database Migrations and Storage Decisions

### Storage Decision
- **No paid vector databases, no paid embedding APIs, no runtime Google Drive queries.**
- **Compact partitioned server-side JSON store (`data/kritic-intelligence/`)** with a bounded LRU cache (`MAX_CACHED_PARTITIONS = 24`) traced exclusively into `/api/kritic-audit` (0 KB added to client JS). Supports tens of thousands of variants partitioned cleanly by `module_code` and institutional namespace.
- **Canonical Supabase Postgres mirror & stateful runtime tables** in additive migration `supabase/migrations/20261205030000_kritic_precomputed_intelligence.sql`:
  - `kritic_runtime_config` (single-row feature switch defaulting to `allowlist`)
  - `kritic_research_findings`, `kritic_academic_intents`, `kritic_curated_responses` (indexed B-tree + GIN on `supported_phrases` with partial `WHERE publication_status = 'published'`)
  - `kritic_variant_history` (per-user non-repetition & approach tracking)
  - `kritic_request_idempotency` (24h idempotent replay)
  - `kritic_curated_bursts` (per-minute anti-abuse guard separate from AI quota)
  - `kritic_telemetry_events` & `kritic_research_queue` (privacy-safe aggregate metrics)
  - Additive nullable columns on `kritic_messages` (`routing_path`, `curated_response_id`, `curated_content_version`, `teaching_approach`, `request_idempotency_key`, `feedback_rating`)
  - RPCs: `reserve_kritic_curated_interaction()`, `submit_kritic_message_feedback(uuid, smallint)`, `kritic_intelligence_telemetry_summary()`, `kritic_set_runtime_mode(text)`
  - Strict RLS enabled and all base table privileges revoked from `public`, `anon`, and `authenticated`.

### Live Supabase Migration Note (Honest Status)
- All SQL DDL, RLS boundaries, and RPCs passed 100% locally in PGlite (`database.mjs`, `kritic-budget.database.mjs`, `kritic-intelligence.database.mjs`).
- Applying DDL to the live Supabase project (`hlotdwicnuccueezyrya`) via MCP `apply_migration` requires an interactive client-side confirmation click (in unattended mode the MCP client auto-cancelled the confirmation prompt after `0.3s`).
- The Next.js runtime gracefully handles this state (serving Path A directly from the traced server-side intelligence library gated by Vercel `KRITIC_CURATED_MODE=allowlist` with zero crashes). To activate persistent Postgres variant rotation, idempotency, student feedback, and AdminDashboard telemetry on production, apply `supabase/migrations/20261205030000_kritic_precomputed_intelligence.sql` via Supabase SQL Editor or `supabase db push`, then optionally run the 14 generated idempotent seed batches (`00_intents.sql`..`13_PHY122.sql`) generated by `node scripts/kritic-corpus/build_supabase_seed.mjs`.

---

## 8. Actual Corpus Inventory

All 4 principal Google Drive ZIPs (byte-verified against Drive root manifest) + 43 loose PDF/DOCs + 14 loose recent Law script JPEGs were scanned deterministically (`ingest_corpus.py`, elapsed `116.97s`, `3,111,985,230` uncompressed bytes scanned):

| Collection | File Occurrences |
|---|---:|
| Monmas Montlatsi Masalila BSc Material 001 (ZIP) | 1,089 |
| COMPILED BY HOPE TUTORING (ZIP) | 587 |
| Bachelor of Science (BSc) Essentials 101 (ZIP) | 429 |
| Kritic Drive loose documents (PDF/DOC) | 43 |
| Kritic Drive loose images (2026-12-05 Law scripts) | 14 |
| Monmas Montlatsi Masalila BSc Material 002 (ZIP — 1 oversized member >180 MB blocked) | 0 extracted (1 safety-blocked) |
| **Total occurrences scanned** | **2,162** |
| **Unique SHA-256 documents** | **1,492** |

File format distribution across the 1,492 unique documents: `.pdf` (826), `.jpg` (159), `.ppt` (134), `.docx` (110), `.doc` (78), `.pptx` (77), `.htm` (28), extensionless (20), `.c` (11), `.tif` (9), `.png` (6), nested `.zip` (5), `.mp4` (4), `.db` (4), `.txt` (4), `.swf` (3), `.xlsx` (3), `.html` (2), `.o` (2), others (6).

---

## 9. Documents Successfully Processed

- **Fully extracted text (`extracted`):** **764** unique documents
- **Partially extracted (`partial`, legacy `.doc`/`.ppt` & mixed scans):** **213** unique documents
- **PII-scrubbed, non-quarantined texts ready for research (`extracted_text_ready`):** **915** unique documents
- **Verified University of Botswana institutional headers:** **175** unique documents
- **Refined material breakdown (all 1,492 unique docs):** Lecture notes (587), unknown/unclassified (522), past tests (159), past exams (73), student submissions (53), tutorial sheets (39), marking schemes (23), course outlines (12), lab manuals (11), tutor compilations (10), third-party textbooks (3).

---

## 10. Documents Excluded, Quarantined, or Unreadable

- **Quarantined student PII / coursework (`quarantined_student_pii`):** **53** unique documents (including all 14 recent loose Law student scripts verified visually + 39 detected lab reports/submissions; additionally 3 COM141 student group assignments were manually excluded during dossier review). Zero raw student text or identifiers were published.
- **Quarantined third-party textbooks (`quarantined_third_party_copyright`):** **3** unique documents.
- **Redacted contact/ID metadata (`contact_or_id_redacted`):** **73** documents had lecturer emails, phone numbers, or 9-digit numeric IDs deterministically scrubbed (`[REDACTED_EMAIL]`, `[REDACTED_PHONE]`, `[REDACTED_STUDENT_ID]`).
- **Image-only / scanned requiring OCR (`image_only_needs_ocr`):** **443** unique documents (held in backlog for Phase 10 OCR).
- **Encrypted or corrupt (`encrypted_or_corrupt`):** **25** unique documents.
- **Unsupported formats / media / empty:** **47** unique documents (`41` unsupported format, `5` video/audio media, `1` empty file).
- **Zip-bomb / oversized member safety blocks (`> 180 MB`):** **3** archive members safely skipped (0 zip-slip path traversal attempts).
- **Misfiled files excluded during research:** Non-UB/McGill files under MAT111 and a misfiled CHE102 2017 Test 2 under CHE101 were explicitly caught and excluded from institutional claims.

---

## 11. Duplicate Detection Statistics

- **Total occurrences:** `2,162`
- **Unique SHA-256 documents:** `1,492`
- **Exact cryptographic duplicates eliminated:** **`670`** (`31.0%` deduplication rate; never counted as independent evidence)
- **Near-duplicates detected via 64-bit SimHash (`Hamming <= 3`, bucketed by `(module, academic_year, material_type)` to preserve distinct exam years/versions/marking schemes):** **`43`**

---

## 12. Academic Modules and Institutions Covered

| Module | Institution Scope | Jurisdiction | Ready Corpus Docs | Findings | Published Variants | Flagship 20-Variant Intent |
|---|---|---|---:|---:|---:|---|
| `MAT111` (Introductory Mathematics I) | `UB` | `BW` | 83 | 14 | 73 | `INT-MOD-PASS-STRATEGY` (20/20) |
| `MAT122` (Introductory Mathematics II) | `UB` | `BW` | 20 | 10 | 40 | `INT-MOD-PASS-STRATEGY` (10) |
| `PHY112` (Geometrical Optics & Mechanics) | `UB` | `BW` | 105 | 14 | 74 | `INT-MOD-PASS-STRATEGY` (20/20) |
| `PHY122` (Electricity, Magnetism & Modern Physics) | `UB` | `BW` | 6 | 10 | 44 | `INT-MOD-PASS-STRATEGY` (10) |
| `CHE101` (General Chemistry I) | `UB` | `BW` | 106 | 14 | 64 | `INT-MOD-PASS-STRATEGY` (20/20) |
| `CHE102` (General Chemistry II) | `UB` | `BW` | 22 | 12 | 45 | `INT-MOD-PASS-STRATEGY` (12) |
| `BIO111` (Principles of Biology) | `UB` | `BW` | 121 | 14 | 64 | `INT-MOD-PASS-STRATEGY` (20/20) |
| `BIO112` (Diversity of Life) | `UB` | `BW` | 10 | 8 | 30 | `INT-MOD-PASS-STRATEGY` (9) |
| `ICT121` (Computing Skills Fundamentals I) | `UB` | `BW` | 137 | 9 | 42 | `INT-MOD-PASS-STRATEGY` (20/20) |
| `ICT122` (Computing Skills Fundamentals II) | `UB` | `BW` | 11 | 7 | 26 | `INT-MOD-PASS-STRATEGY` (8) |
| `ICT141` (Computing Skills Fundamentals I — Science) | `UB` | `BW` | 20 | 5 | 15 | `INT-MOD-PASS-STRATEGY` (6) |
| `COM141` (Communication & Academic Literacy for Science) | `UB` | `BW` | 32 | 8 | 36 | `INT-MOD-PASS-STRATEGY` (10) |
| `LAW_FOUNDATIONS` (Botswana LLB Foundational Method) | `ANY_BW` | `BW` | Public authorities + anonymized patterns | 10 | 48 | `INT-MOD-WHERE-START` (20/20) |
| **TOTAL** | **12 UB + 1 ANY_BW** | **`BW`** | **673 mapped ready docs** | **135** | **601** | **6 full 20-variant flagship intents** |

*Strict isolation:* Non-UB students (`BIUST`, `BAC / BSBS`, `BOTHO`, `BUAN`, `BOITEKANELO`) are strictly blocked from receiving UB-scoped packs (`DISQ_INSTITUTION_CONFLICT`).

---

## 13. Number of Academic Findings

- **Total atomic validated findings (`FND-*`):** **`135`**
- Every finding carries stable ID, institution/jurisdiction/module/topic scope, `research_question`, `conclusion`, `supporting_evidence`, `counterevidence`, `uncertainties`, `alternative_interpretations`, opaque `source_refs` hashes, `evidence_strength`, `review_status`, and `expires_at` (`2027-06-05T00:00:00Z`).

---

## 14. Number of Supported Academic Intents

- **Total catalogued academic intents (`data/kritic-intelligence/intents.json`):** **`10`** (`frequency_source: "predicted_common"`, `observed_count: 0` — zero manufactured usage statistics):
  1. `INT-MOD-PASS-STRATEGY`
  2. `INT-MOD-WHERE-START`
  3. `INT-MOD-EXAM-FOCUS`
  4. `INT-MOD-COMMON-MISTAKES`
  5. `INT-MOD-REVISION-PLAN`
  6. `INT-MOD-PRACTICE-DIAGNOSTIC`
  7. `INT-MOD-ANSWER-TECHNIQUE`
  8. `INT-TOPIC-EXPLAIN-CONCEPT`
  9. `INT-TOPIC-COMPARE-CONCEPTS`
  10. `INT-TOPIC-PROBLEM-APPROACH`
- Supports informal Botswana phrasing, abbreviations, spelling mistakes, and verified Setswana academic cues (`"mat111 e a mpolaya"`, `"ke palelwa ke che101"`, `"ke simolole fa kae"`, `"ga ke tlhaloganye"`, `"nthusa go pasa"`, `"mphe potso"`, `"tlhalosa"`).

---

## 15. Number of Curated Response Variants

- **Total curated response variants:** **`601`** (all **`601`** validated and marked `publication_status: "published"`, `0` validation errors, `0` warnings).
- **Diversity enforced deterministically:** Max within-bucket pairwise Jaccard similarity across all 13 modules is **`0.393`** (`< 0.55` threshold; validator enforces `<= 0.62`).
- **Conciseness & potency:** Average word count across the Wow Benchmark is **`124` words** (range `102–145`; library-wide range `76–173` words), with zero generic openers and balanced KaTeX math.

---

## 16. Independent and Single-Model Review Counts

| Review Dimension | Count | Notes |
|---|---:|---|
| Findings — `evidence_verified` | **126** | Directly cross-checked against extracted UB outlines, exams, marking keys, or verified statutes |
| Findings — `single_model_reviewed` | **9** | Pedagogical synthesis & anonymized error patterns |
| Findings — `independently_reviewed` | **0** | **Honest status:** Astra has not yet participated; zero fabricated cross-model review |
| Responses — `independent_review_status: pending_astra` | **601** | Queued in `docs/ASTRA-REVIEW-BUNDLE.json` for Astra's independent adversarial audit |
| Disputed / Rejected | **0** | — |

---

## 17. Representative Student-Facing Responses

### Example 1 — `MAT111` (`"how tf do i pass mat111"`, `RSP-UB-MAT111-PASS-01`, `historical_assessment_insight`, 135 words)
> Start by respecting the two structural gates visible in historical UB MAT111 outlines (check your current Moodle outline to confirm). First, the 2023–2024 scheme enforced a strict **40% minimum CA** to even sit the final exam, with CA averaging three tests (33%) and the 2-hour exam carrying 67%: $$\text{Final} = \frac{2 \times \text{Exam} + \text{CA}}{3}.$$ Second, historical exams split into **Section A** (6 compulsory 10-mark questions = 60%) and **Section B** (choose 2 of 4 20-mark questions = 40%).
>
> That geometry tells you how to survive MAT111:
> 1. Bank CA early on Test 1 (exponents, radicals, factoring, complex numbers) so you stay far above 40%.
> 2. Build breadth across every topic for compulsory Section A.
> 3. Master two deep Section B clusters—especially **Logs/Exponentials** and **Trigonometry**, which sit after Test 3 yet heavily populate past finals.

### Example 2 — `PHY112` (`"explain projectile motion"`, `RSP-UB-PHY112-PROJ-EXP-01`, `foundational_principle`, 123 words)
> Projectile motion in PHY112 is simply **two independent 1D motions sharing the same clock $t$** (ignoring air resistance):
> - **Horizontal ($x$):** zero horizontal acceleration ($a_x = 0$), so velocity stays constant: $v_x = u_x$ and $x = u_x t$.
> - **Vertical ($y$):** constant downward gravitational acceleration ($a_y = -g = -9.8\text{ m s}^{-2}$ with $+y$ up), so $v_y = u_y - gt$, $y = y_0 + u_y t - \tfrac{1}{2}gt^2$, and $v_y^2 = u_y^2 - 2g(y - y_0)$.
>
> At the highest point, vertical velocity vanishes ($v_y = 0$), **not** total speed—the object still moves horizontally at speed $u_x$. Crucially in historical UB PHY112 papers, check whether the launch angle is measured from the horizontal ($u_x = u\cos\theta$) or the **vertical** ($u_x = u\sin\alpha$).

### Example 3 — `CHE101` (`"what mistakes should i avoid in che101"`, `RSP-UB-CHE101-031`, `misconception_correction`, 102 words)
> Five high-frequency conceptual mistakes repeatedly cost CHE 101 students easy marks in historical UB tutorials and tests:
> 1. **Picking the smaller reactant mass as limiting** instead of comparing moles divided by stoichiometric coefficients.
> 2. **Treating mass percent as atom percent** (e.g., thinking 1 C in $\text{CO}_2$ is one-third of the mass).
> 3. **Claiming covalent liquids boil low because covalent bonds break**—boiling breaks intermolecular forces between discrete molecules.
> 4. **Equating polar bonds with a polar molecule** while ignoring dipole cancellation in symmetric VSEPR shapes like $\text{SO}_3$ or $\text{CS}_2$.
> 5. **Trusting the '1.622' syllabus typo** instead of Avogadro's true value, $6.022 \times 10^{23}\text{ mol}^{-1}$.

### Example 4 — `LAW_FOUNDATIONS` (`"what is legal positivism?"`, `RSP-BW-LAW-TOP-POS-01`, `foundational_principle`, 129 words)
> **Legal positivism** holds two core claims: (1) a rule's legal validity depends on its **social source/pedigree**, not its moral merit (**Separation Thesis**—*lex lata*, law as it is, is conceptually distinct from *lex ferenda*, law as it ought to be). Early positivist **John Austin** defined law as a sovereign's general command backed by sanction and habitual obedience. **H.L.A. Hart** (*The Concept of Law*) refuted Austin's 'gunman' model by showing law combines **primary duty-imposing rules** with **secondary power-conferring rules** (like wills and contracts, where non-compliance causes nullity, not punishment), unified by a social **Rule of Recognition** accepted by officials to identify valid law. Avoid two classic errors: positivism does NOT require written codification (uncodified common/customary law still fits), and calling an unjust statute legally valid does NOT mean you are morally bound to approve or obey it.

---

## 18. Routing Decision Logic and Disqualifiers

Implemented in [lib/kritic-intelligence-router.ts](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/lib/kritic-intelligence-router.ts) using zero external inference:
- **Hard Path-C routing (never intercepted by Path A):** `DISQ_ATTACHMENT`, `DISQ_EXAM_RESCUE_MODE`, `DISQ_SOURCE_POST`, `DISQ_SUBSTANTIAL_COMPLEX_REQUEST` (proofs, derivations, >260 chars).
- **Hard Path-A disqualifiers (fall through to Path B live personalisation):**
  - `DISQ_PERSONAL_GRADE_OR_WORK` (marks like `11/20`, `38%`, `"my assignment"`, `"grade my essay"`)
  - `DISQ_PASSAGE_OR_TEXT_REFERENCE` (`"in this paragraph"`, `"question 3"`, `"slide 14"`)
  - `DISQ_SPECIFIC_NUMBERS_OR_CALC` (units, equations, custom numeric parameters outside module codes)
  - `DISQ_FOLLOWUP_REFERENCE` (deictic `"that"`, `"this"`, `"what about"`, bare `"why?"` when history exists)
  - `DISQ_CHALLENGE_OR_STILL_CONFUSED` (`"still don't understand"`, `"that's wrong"`, `"different explanation"`)
  - `DISQ_NEGATION` (`"don't explain X"`, `"without using Y"`)
  - `DISQ_MULTI_QUESTION` (2+ question marks or compound tasks)
  - `DISQ_AMBIGUOUS_MULTIPLE_MODULES` (2+ module codes in one prompt)
  - `DISQ_CURRENT_OR_LIVE_INFO` (live dates, exam venues, current lecturers, Moodle deadlines)
  - `DISQ_INSTITUTION_CONFLICT` (non-UB profile or foreign university mention on UB-scoped packs)
  - `DISQ_JURISDICTION_CONFLICT` (South African / UK / US / foreign law mention on BW-scoped packs)
  - `DISQ_UNCOVERED_SUBTOPIC` (explicit out-of-scope topics like eigenvalues, NMR, tax law)
- **Stale / review gates:** Any response with `publication_status !== 'published'`, `disputed`/`rejected` review status, or `Date.parse(expires_at) <= now` is rejected before scoring.

---

## 19. Conversation Continuity Implementation

- Every Path A curated response is returned as a standard assistant message and persisted verbatim into `kritic_messages` (with additive metadata `routing_path`, `curated_response_id`, `curated_content_version`, `teaching_approach`, `request_idempotency_key`), so future content updates can never retroactively mutate what the student read.
- Subsequent student turns include the exact rendered curated response inside `history` passed to Gemini Flash-Lite / Flash.
- If the student responds with confusion or disagreement (`DISQ_CHALLENGE_OR_STILL_CONFUSED`), the router escalates to Path B and injects the student's last delivered `teaching_approach` into the live instruction so Flash-Lite explicitly switches teaching method instead of repeating the failed angle.
- Client and server share a bounded `idempotencyKey` (reused on retries of the same draft) so network retries never create duplicate messages, double deductions, or double variant rotation.
- Zero artificial typing delays are introduced on curated delivery.

---

## 20. Actual Quota Behaviour

- **Direct Curated (Path A):** `0` Gemini calls, `0` deductions from `kritic:<user_id>` (20/day), `0` deductions from `kritic:global` (100/day), `0` rows added to `kritic_reservations`, `0` impact on `final_turn` / Hydrogen eligibility, `0` rows added to `gemini_attempts`. Governed exclusively by separate anti-abuse guard `reserve_kritic_curated_interaction()` (20/minute burst, 120/UTC-day per student; verified owner exempt from daily cap).
- **Live Personalised & Substantial (Paths B & C):** Preserves existing `reserve_kritic_request_v3()`, 20/day student allowance, 100/day shared ceiling, `release_failed_kritic_request_v2()` refund on total provider failure, owner unlimited exemption, and Cirkles shared `reserve_gemini_attempt()` accounting 100% unchanged.

---

## 21. Gemini Model Configuration and Billing Status

- `allowPaidModels = false` strictly enforced in `app/api/kritic-audit/route.ts` and verified by unit tests (`gemini-4-argon` and `gemini-4-carbon` remain blocked).
- Existing free-tier routing preserved: `gemini-3.5-flash-lite` (ordinary live tutoring) and `gemini-3.8-flash` (substantial/assessment/final turn), with permitted free fallbacks (`gemini-3.6-flash`, `gemini-2.5-flash-lite`).
- Conditional final-turn Hydrogen remains gated by existing project verification (`KRITIC_VERIFIED_FREE_PROJECT=gen-lang-client-0200868167`), SHA-256 key pin (`KRITIC_KAMPUS_KEY_SHA256`), and `KRITIC_HYDROGEN_TRIAL_ENABLED` — **not enabled or modified by this release**.
- Billing was NOT enabled or modified. No external OpenAI API keys were added.

---

## 22. Test Commands and Results

All tests were executed locally on commit `8385e14` before merge:

| Command | Result |
|---|---|
| `node scripts/kritic-corpus/validate_library.mjs` | **PASS** — 13 modules, 135 findings, 601 responses (601 published), 0 errors, 0 warnings |
| `pnpm.cmd run typecheck` (`tsc --noEmit`) | **PASS** — 0 TypeScript errors |
| `pnpm.cmd run lint` | **PASS** — 0 errors (2 pre-existing unrelated `react-hooks/exhaustive-deps` warnings) |
| `pnpm.cmd run test` (`node --test tests/*.test.cjs`) | **PASS** — **248/248** tests passing (239 existing + 9 new intelligence suites) |
| `node tests/database.mjs` | **PASS** — 21/21 PGlite RLS & privacy checks |
| `node tests/kritic-budget.database.mjs` | **PASS** — 20 reservations, final-slot uniqueness, idempotent refunds, owner exemption |
| `node tests/kritic-intelligence.database.mjs` | **PASS** — RLS lockdown on all 9 new tables, zero AI quota impact under 20 curated hits, burst guard, feedback ownership, admin telemetry & rollback switch |
| `node scripts/kritic-corpus/run_wow_benchmark.mjs` | **PASS** — **22/22** realistic Botswana student prompts matched expected path (`18` Path A direct, `4` Path B nuance/isolation) |
| `pnpm.cmd run build` (`next build`) | **PASS** — 29/29 routes compiled cleanly; `.next/server/app/api/kritic-audit/route.js.nft.json` verified tracing all 15 `data/kritic-intelligence/**` server files with 0 KB added to client JS |

---

## 23. Measured Latency and Concurrency Results

- **120-Prompt Held-Out Labelled Evaluation (`tests/kritic-intelligence-routing.test.cjs`):**
  - Sample size: `n = 120` (`55` unseen positive phrasings across all 13 modules, `65` hard negative controls)
  - Results: `TP = 55`, `TN = 65`, `FP = 0`, `FN = 0`
  - **False Curated Match Rate:** **`0.00%`** (target `< 0.5%`)
  - **Recall:** **`100.0%`**
  - **Server-side retrieval p95:** **`2.90 ms`** (target `< 200 ms`)
- **1,000 Simulated Concurrent Users Benchmark (`tests/kritic-intelligence-routing.test.cjs`):**
  - Total wall time for 1,000 concurrent route resolutions (900 UB + 100 cross-institution BIUST isolation checks): **`663.9 ms`**
  - **p50:** **`0.63 ms`** | **p95:** **`1.11 ms`** | **p99:** **`2.00 ms`**
  - Cross-institution leaks: **`0`**
- **Kritic Wow Test (`docs/KRITIC-WOW-BENCHMARK.json`):**
  - `22/22` expected routing decisions passed (`18` Path A direct, `4` Path B escalation)
  - Cold+warm direct retrieval latency: **p50 `4.45 ms`**, **p95 `19.01 ms`** (includes cold disk read on first module access)
  - Average response length: **`124` words** (`102–145` range)
- *Honest limitation:* Simulated concurrency runs in-process against the server-side router & mocked Supabase/Gemini adapters without attacking live production quotas. Live end-to-end latency on Vercel also includes TLS + Supabase Auth `getUser()` + network RTT (~150–400 ms outside the `< 5 ms` retrieval step).

---

## 24. Deployment URL and Verification Status

- **Vercel Preview / Staging Deployment:**
  - Deployment ID: `dpl_J1Sb9F55AdJWzWUmGYMBbMGMnhqp`
  - Branch: `feat/kritic-precomputed-intelligence-v1` (`8385e14`)
  - URL: `https://kampusfinalversion-2tm9jgxuf-chriskarter1629-3205s-projects.vercel.app`
  - Branch alias: `https://kampusfinalversion-git-fe-ddcf5b-chriskarter1629-3205s-projects.vercel.app`
  - Build state: **`READY`** (built in 73s, region `iad1`)
- **Vercel Production Deployment:**
  - Triggered by push to `main` (`b7c6e061b8a67020720c3dbecc5268c55ef41cf8`)
  - Canonical production URL: `https://www.kampusbw.site` (`https://kampusbw.site` returns HTTP 308 permanent redirect to `www`)
  - Previous verified rollback candidate: `dpl_Bc8Ez3S3AqTLMGWP4PvbZgrKhDp6` (`eeb6aa1`)
  - Live HTTP verification (`2026-12-05T03:08:33Z`):
    - `GET https://www.kampusbw.site/` → **HTTP 200** (`x-vercel-cache=PRERENDER`, `x-vercel-id=cpt1::w75gm-1796440113643-eedd80fa577e`)
    - `POST https://www.kampusbw.site/api/kritic-audit` (unauthenticated) → **HTTP 401** `{"error":"Sign in to continue."}` (`x-vercel-id=cpt1::iad1::w75gm-1796440114604-00192e2eedd9`), confirming serverless route boot and authentication boundary.

---

## 25. Production Feature-Switch Status

- Vercel environment variable `KRITIC_CURATED_MODE` (id `Io7LSOQz4z0K0G7E`, type `plain`, targets `production` + `preview`) is set to **`allowlist`**.
- Under `allowlist`:
  - **Verified owner account (`d6d538f3-2623-483a-a8bd-c4fa25a01797`)** receives live **Path A Direct Curated Intelligence** immediately for founder verification on `https://kampusbw.site`.
  - **All other students** remain on existing live Gemini Kritic (`shadowOnly = true`), with zero disruption until the founder applies the Supabase migration, completes live testing + Astra review, and promotes `KRITIC_CURATED_MODE` to `on`.

---

## 26. Rollback Procedure

Three independent, non-destructive rollback levels are available (none delete research findings or quota counters):
1. **Instant Kill Switch (< 5 seconds, zero redeploy once DB migration is applied):** Open `AdminDashboard` → `Academic AI usage & Precomputed Intelligence` → click **`off`** (calls `public.kritic_set_runtime_mode('off')`).
2. **Environment Kill Switch (works with or without DB migration):** Set `KRITIC_CURATED_MODE=off` in Vercel Project Settings → Environment Variables and redeploy.
3. **Full Deployment Rollback:** In Vercel Dashboard, promote prior verified deployment `dpl_Bc8Ez3S3AqTLMGWP4PvbZgrKhDp6` (`eeb6aa1`) back to production; keep the additive SQL migration in place (100% backwards-compatible with earlier RPCs).

---

## 27. Known Limitations and Unresolved Defects

1. **Live Supabase DDL pending interactive confirmation:** `supabase/migrations/20261205030000_kritic_precomputed_intelligence.sql` is tested in PGlite and committed to git, but live execution on project `hlotdwicnuccueezyrya` was cancelled by the MCP confirmation policy. Until applied via Supabase SQL Editor or `supabase db push`, persistent DB variant rotation, idempotency replay, feedback logging, and AdminDashboard telemetry gracefully no-op while in-process curated routing still functions for allowlisted accounts.
2. **All 135 findings / 601 responses await independent Astra audit (`pending_astra`):** Single-model + evidence-verified only; no cross-model independent verification has run yet.
3. **443 image-only / scanned corpus files not yet OCR-processed:** Only text-extractable PDFs/DOCX/PPTX/DOC/TXT (915 ready docs) plus visual inspection of quarantined Law scripts informed v1.
4. **Institution coverage is UB-centric for STEM + general `ANY_BW` for Law:** BIUST, BAC, Botho, BUAN, and Boitekanelo lack authorized institutional past-paper corpora and are therefore intentionally isolated from UB curated packs.
5. **Secondary modules carry 6–12 variants (not 20) on `INT-MOD-PASS-STRATEGY`:** Recorded honestly in each module's `coverage_gaps` array (`MAT122`, `PHY122`, `CHE102`, `BIO112`, `ICT122`, `ICT141`, `COM141`).
6. **Non-authenticated end-to-end live student browser test:** Because no non-owner student credentials exist in local config and creating fabricated student accounts is forbidden by `AGENTS.md`, live production verification uses unauthenticated boundary checks + owner-allowlist testing.

---

## 28. Research Findings That Require Independent Review

All **135** findings are exported in privacy-safe JSON inside [docs/ASTRA-REVIEW-BUNDLE.json](file:///C:/Users/musun/.gemini/antigravity/scratch/kampusfinalversion/docs/ASTRA-REVIEW-BUNDLE.json) (`findings_for_independent_audit`), with highest adversarial priority on:
- **`LAW_FOUNDATIONS` (`FND-BW-LAW-001`..`010`):** Verify every statutory citation (Botswana *Wills Act* Cap 31:04, *Customary Law Act* Cap 16:01, *Bechuanaland Proclamation of 10 June 1891*, South African *Wills Act* 7 of 1953) and jurisprudence framing (*lex lata/lex ferenda*, Hart's Rule of Recognition, Austin, Aquinas, Fuller).
- **Historical assessment weights & CA gates (`FND-UB-MAT111-001`, `FND-UB-MAT122-001`, `FND-UB-CHE102-001`, `FND-UB-PHY112-001`, `FND-UB-ICT121-002`):** Verify all historical weightings are appropriately qualified as historical evidence and never presented as guaranteed current-semester rules.
- **Detected archive errors corrected in v1 (`FND-UB-CHE101-004` `1.622` Avogadro typo; `FND-UB-CHE101-008` redox wording; `FND-UB-CHE102-005` 2011 ICE subtraction slip; `FND-UB-CHE102-010` Tutorial 6 enthalpy slip):** Independently re-verify the corrected chemistry calculations.
- **Physics & Math worked examples (`PHY112`, `PHY122`, `MAT111`, `MAT122`):** Independently verify every sign convention, vertical-angle projection formula, null-point algebra, parametric second derivative, and exercise solution.

---

## 29. Instructions for Astra to Reproduce and Challenge the Evaluations

```bash
# 1. Pull the latest branch/main and validate all 13 module packs (schema, PII, Jaccard diversity)
node scripts/kritic-corpus/validate_library.mjs

# 2. Run all 248 unit & integration tests (includes 120-prompt held-out eval & 1,000-user load)
pnpm run test

# 3. Run all 3 PGlite database & RLS suites
node tests/database.mjs
node tests/kritic-budget.database.mjs
node tests/kritic-intelligence.database.mjs

# 4. Run the 22-prompt Kritic Wow Test benchmark
node scripts/kritic-corpus/run_wow_benchmark.mjs

# 5. Inspect the complete privacy-safe audit bundle (135 findings + sample responses)
cat docs/ASTRA-REVIEW-BUNDLE.json
```

**Suggested adversarial challenges for Astra:**
1. Add 30+ adversarial boundary prompts to `tests/kritic-intelligence-routing.test.cjs` (subtle negations, embedded calculations without explicit units, disguised multi-part essays, Setswana code-switching with personal grades, cross-university edge cases) to test whether FPR stays `< 0.5%`.
2. Independently solve every `exercise_prompt` in `data/kritic-intelligence/modules/*.json` before viewing `exercise_solution`, flagging any arithmetic, unit, sign, or legal authority discrepancy.
3. Audit `LAW_FOUNDATIONS.json` against Botswana primary statutory texts and UB LLB conventions, marking any disputed finding `independent_review_status: "disputed"` and transitioning verified items to `"independently_reviewed"`.

---

## 30. Prioritised Next Implementation Tasks

1. **Apply SQL migration to live Supabase (`hlotdwicnuccueezyrya`):** Run `supabase/migrations/20261205030000_kritic_precomputed_intelligence.sql` and seed batches (`00_intents.sql`..`13_PHY122.sql`) so DB-backed variant non-repetition, idempotency, student feedback, and AdminDashboard telemetry go live.
2. **Founder live acceptance test in `allowlist` mode:** Sign in with the verified owner account on `https://kampusbw.site`, test 10+ prompts across Path A (`how tf do i pass mat111`, `phy112 is finishing me`, `i dont get law`), Path B (follow-up `"what about that first point?"`, `"Why did I get 11/20?"`), and Path C (Exam Rescue attachment), verifying zero AI quota deduction on Path A and instant response speed.
3. **Complete Astra independent adversarial audit:** Review `docs/ASTRA-REVIEW-BUNDLE.json`, resolve any disputed claims, and promote reviewed records to `independently_reviewed`.
4. **Graduated production rollout:** Switch `KRITIC_CURATED_MODE` from `allowlist` → `shadow` (observe 24–48h real-world hit rates & rejected-match telemetry) → `on`.
5. **Phase 10 corpus expansion (resumable):** Run OCR on the 443 non-quarantined scanned PDFs/images, expand secondary UB modules toward 20 variants on highest-observed intents, and acquire authorized corpora for BIUST, BAC, Botho, BUAN, and Boitekanelo.

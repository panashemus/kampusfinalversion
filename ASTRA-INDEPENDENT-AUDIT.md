# Astra independent audit of Kampus Kritic

5 December 2026 · Reference implementation `a421c0841a4b6101262f9d1ec9b407434982f6fb` · Owner-only release.

## Decision

Keep the owner allowlist. Four findings failed independent review. The baseline also had routes that could use curated content outside the intended rollout or institutional scope. This audit corrects those routes and several worked answers. The measured results support an owner test. They do not establish the requested production false-positive rate, complete academic reliability or learning gains.

| Review question | Evidence obtained | Open work |
| --- | --- | --- |
| Can the references be traced? | All 736 records checked. All 195 distinct referenced original file digests matched. | Symbolic teaching and law references need individual corroboration. Institutional header and module mismatches need adjudication. |
| Are the findings supported? | Five findings independently verified, four disputed, 126 pending. | Establish the remaining claims individually, especially assertions about frequency, student mistakes, marking policy and current local practice. |
| Are all responses effective and distinct? | All 601 screened for reference integrity, overlap, dependencies and exact repeats. Several worked answers corrected. | An individual content and teaching-method verdict for every response, plus evidence of actual learning benefit. |
| Does routing isolate institutions? | Local positive, negative and simulated load checks. Explicit profile and module exclusions added. | Authenticated production conversations and independent, representative negative prompts. |
| Does production persistence work? | Both migrations executed. RLS, privilege boundaries, owner allowlist, cleanup schedule and delivery lease checked directly. | Browser-to-database delivery, retries, feedback, conversation continuity and observed quota deltas. |

## Corpus and privacy

Four original archives total 3,167,788,224 bytes. The inventory contains 2,162 occurrences and 1,492 unique digests, a difference of 670. The handover also reports 43 near-duplicates grouped, 53 student-PII files and three third-party textbooks quarantined, 915 extracted texts and 443 image-only scans. This pass independently checked the bytes of the originals cited by the library, including nested archive members. It did not re-extract all documents or repeat the near-duplicate classification.

The [evidence ledger](docs/ASTRA-EVIDENCE-LEDGER.csv) has one row per finding or response. The source checker resolves a hash to exactly one authorized original, compares the original SHA-256, and checks the scrubbed text for contiguous 14-word overlap. The final pass found no unresolved digests, restricted source references or such overlaps. Seventeen distinct symbolic references lack an original corpus digest. Flags overlap across records. In 479 records at least one source lacks a verified UB header, 35 have a refined module mismatch, and 58 use a symbolic or external reference. A confirmed digest identifies a file. It cannot establish authorship, institutional attribution, marker policy, or the truth of a sentence in the file.

The supplied handwritten and typed scripts were read as private examples. The four overall marks are 15/20, 16/20, 16/20 and 17/20. A photographed page can support an observation about that answer or a visible marginal comment. It cannot establish the marks lost for an inferred error, or its frequency among students. No student identities, private archive paths or copies of those scripts are included here.

## Academic adjudications

| Record | Decision and basis |
| --- | --- |
| FND-UB-CHE101-004 | Verified after correction. Two archive outlines print 1.622 × 10²³. The 2017 test uses 6.022 × 10²³. The SI mole fixes Avogadro’s constant at exactly 6.02214076 × 10²³ mol⁻¹. [NIST SI definition](https://www.nist.gov/pml/special-publication-330/sp-330-section-2) |
| FND-UB-CHE101-008 | Verified. The archive reverses the verbal descriptions. Sulfur at −2 going to 0 is oxidised and nitrogen at +5 going to +2 is reduced. An oxidation number assigned to sulfur by averaging over thiosulfate requires an explicit average qualifier. |
| FND-UB-CHE102-005 | Verified after checking the marking key and solving the first-order decay relation. At 90% decay the remaining fraction is 0.10, so elapsed time is ln(10)/k. Half-life is ln(2)/k. |
| FND-UB-CHE102-010 | Verified with narrower wording. The historical outline assigns 12 lectures to organic chemistry and two archived assessments provide evidence for hybridisation questions. These documents establish historical coverage only. |
| FND-BW-LAW-005 | Verified after separating jurisdictions, testamentary capacity and domicile. Botswana’s Wills Act is Cap. 31:04. South African Wills Act 7 of 1953 s 4 uses age 16, capacity at execution and the challenger’s burden. South African Domicile Act 3 of 1992 s 1(2) requires lawful presence and intention to settle indefinitely. [Botswana judiciary](https://www.justice.gov.bw/sites/default/files/MAKING%20A%20WILL.pdf) · [South African Wills Act](https://www.justice.gov.za/legislation/acts/1953-07.pdf) · [South African Domicile Act](https://www.justice.gov.za/legislation/acts/1992-003.pdf) |
| FND-BW-LAW-003 | Disputed. The scripts and margins do not support a population-level claim about recurring exam errors. |
| FND-BW-LAW-007 | Disputed. The historical account inadequately distinguishes the chronology of reception and the 1909 instrument. Independent verification of the proclamations and their operative provisions remains open. |
| FND-UB-BIO111-008 | Disputed. The universal description of prokaryotic DNA as naked fails for histone-bearing archaea. [Experimental archaeal chromatin study](https://pubmed.ncbi.nlm.nih.gov/28798133/) |
| FND-UB-BIO112-005 | Disputed. The source does not justify a universal single-chloroplast rule or the description of an extant liverwort lineage as the most primitive. [Hornwort genome study](https://www.nature.com/articles/s41477-020-0618-2) |

The legal review also distinguished the judgment in *Attorney-General v Dow* from subsequent legislation, the written limits on application of Botswana customary law, and the reconstructed wording of Roman law. Table IV addresses release from paternal power after a third sale. Table VIII provides for retaliation in a specified injury case if the parties fail to reach agreement. Neither wording establishes direct application of the ancient rule in modern Botswana. [Dow judgment](https://www.law.cornell.edu/sites/www.law.cornell.edu/files/women-and-justice/Attorney%20General%20v.%20Unity%20Dow.pdf) · [Botswana Customary Law Act](https://landwise-production.s3.amazonaws.com/2022/03/Botswana_Customary-law-Act_1969_ENGLISH-1.pdf) · [Twelve Tables fragments](https://avalon.law.yale.edu/ancient/twelve_tables.asp)

Revised jurisprudence examples distinguish Hart’s power-conferring rules from his classification of secondary rules, Fuller’s procedural requirements from substantive moral goodness, and Aquinas’s account of conscience and the circumstances in which disobedience could cause scandal or disturbance. These checks support particular corrections. Other compound legal findings remain pending. [Hart](https://academic.oup.com/book/9055/chapter-abstract/155578535) · [Aquinas, question 96](https://churchwritings.com/book/thomas-aquinas-summa-theologica-first-part-of-the-second-part/96)

## Worked answers and teaching quality

The structured exercise inventory for the six priority quantitative modules comprised 17 MAT111, 10 MAT122, 10 PHY112, 6 PHY122, 8 CHE101 and 6 CHE102 prompts. The review read the exercise prompts separately from their stored solutions and checked calculations, domain restrictions, physical boundary conditions and the student-visible reply. Inline examples and responses without separate exercise fields require their own coverage.

| Example | Result affecting the student |
| --- | --- |
| MAT111 polynomial remainders | Replaced a source-overlapping example. A linear remainder satisfying R(−2)=7 and R(4)=−5 has slope −2 and intercept 3. |
| MAT111 identity and MAT122 parametric calculus | The tangent–cotangent identity requires both sine and cosine to be nonzero. The worked parametric derivative requires t ≠ 0 where division uses a vanishing derivative. |
| PHY122 deflection | A proton reaches a plate at about 0.91 µs, 7.3 cm along the plates. The 1 µs extrapolation leaves the physical region. Made the impact explicit and distinguished voltage magnitude from a signed potential difference in another answer. |
| PHY practice delivery | Six student-facing replies omitted the exercise to which their solution or practice instructions referred. Included the prompt in the reply. |
| Chemistry calorimetry | A rigid bomb calorimeter measures constant-volume heat. The worked −84.0 result represents ΔU. Conversion to ΔH requires gas stoichiometry and temperature. |

The 601 published records form 105 module–intent groups. Five are singletons. Six flagship groups have 20 distinct approach labels. There are no exactly repeated entire student-response strings. Lexical variation and labels cannot show that 20 explanations offer 20 different cognitive tasks, work equally well, or improve learning. Thirty-six responses depend on disputed findings and one additional response is individually held. The runtime excludes these from direct delivery. A nominal published count of 601 therefore overstates the effective pool of 564. Singleton groups inherently cannot deliver a fresh approach indefinitely.

## Routing and privacy corrections

- The verified profile takes precedence over a university mentioned in the prompt. An unknown institution cannot acquire a Botswana-wide pack by default. The institution boundary applies to retrieved findings as well as direct replies.
- Removed cross-code physics aliases. An explicit unsupported module cannot silently inherit the previously discussed module. Additional restrictions cover foreign jurisdictions, multi-module requests, attachments, source material, exam mode and requests for extended proofs.
- Shadow, outage rescue, replay and findings injection now observe delivery eligibility. A failed curated limiter returns a service error. Idempotency keys bind to the authenticated user, prompt, institution, programme, history, attachments and rollout eligibility.
- A service-only, expiring per-user lease serialises eligible requests before replay checks and variant selection. Feedback joins the assistant message to its server-generated delivery receipt. Repeat ratings no longer inflate the research queue. A scheduled cleanup bounds persistent cache retention.
- Non-repetition is bounded by the available variants and the recent history returned by the service. The conversation path also has turn and length limits. Claims of indefinite non-repetition or unbounded verbatim continuity exceed this design. Some persistence helpers tolerate storage failures, so durable history and exactly-once delivery after partial failures remain open concerns.

## Measurements

| Check | Original checkout | Revised checkout |
| --- | --- | --- |
| Unit and integration suite | 248/248 | 251/251 |
| Held-out prompts | TP 55, TN 65, FP 0, FN 0. p95 7.90 ms | TP 54, TN 65, FP 0, FN 1. Recall 98.2%. p95 11.18 ms |
| 1,000 simulated users | Wall 830.1 ms. p50 0.75, p95 1.44, p99 3.81 ms | Wall 1,347.2 ms. p50 1.30, p95 2.16, p99 3.47 ms |
| Wow routing fixtures | 22/22, 18 direct. p50 15.61, p95 71.86 ms | 22/22, 18 direct. p50 4.89, p95 29.37 ms |
| Adversarial negatives | Original fixture set | 1,200 cross-institution and 1,008 in-scope negative prompts, plus explicit unknown-profile and unsupported-code regressions. All passed. |
| Local SQL | Original PGlite suites passed | Corrective lease, feedback, quota-isolation and RLS regression suite passed. |

The observed held-out FPR is 0/65. Even under independent random sampling, the one-sided exact 95% upper bound is about 4.50%. The generated negatives share templates and are intentionally adversarial, so pooling them with the held-out set would give a misleading confidence interval. The 1,000-user test exercises a local resolver and simulated histories. It measures neither simultaneous authenticated HTTP sessions nor production p95. Timing differences across runs should be interpreted accordingly. The Wow fixtures test routing expectations and descriptive output measures. They do not assess mastery.

## Production database and release controls

Both `20261205030000_kritic_precomputed_intelligence.sql` and `20261205090000_kritic_delivery_integrity.sql` passed a transaction preflight ending in rollback and were then applied to the requested Supabase project. The original nine tables had RLS enabled. The tenth table for delivery leases has RLS enabled, authenticated users lack SELECT, anonymous and authenticated roles lack claim execution, and the service role can claim. The production scheduler has one active cleanup job. A rolled-back service-role transaction verified first claim, second-claim rejection, stale-token release refusal, proper release and reacquisition. The runtime configuration row remained in allowlist mode with one eligible account.

These observations cover database state and role simulation. They do not establish successful owner sign-in, actual quota deltas across web requests, live provider call counts, a persisted conversation, or the behaviour of a non-owner student session. The browser initially presented the guest experience. No fabricated student accounts were used. No billing settings were enabled. No Hydrogen model settings were changed.

For a delivery regression, disable curated delivery through the existing feature switch and verify its effective mode, or revert the application deployment. Preserve the additive database records and existing quota procedures. The cleanup job can be unscheduled independently if necessary. Physical expiry of cache rows is intentional and cannot be reversed by switching off curated mode.

## Reproduction and outstanding gates

From the audited revision, run `node scripts/kritic-corpus/validate_library.mjs`, `pnpm run test`, `node tests/kritic-intelligence.database.mjs`, `node scripts/kritic-corpus/run_wow_benchmark.mjs`, `pnpm run typecheck`, `pnpm run lint` and `pnpm run build`. The [provenance checker](scripts/kritic-corpus/audit_provenance.py) needs the authorized private pipeline and archives supplied through its documented command-line arguments. The checker emits only record IDs, counts and flags. Source files and extracted student content stay outside the repository.

Before expanding access, resolve outstanding claim-level and institutional reviews, individually adjudicate student-facing variants, verify primary historical instruments and run an owner session against the deployed corrective build. Measure before/after student and global counters for direct delivery, replay and live follow-up. Verify distinct approaches across requests, thread continuity, feedback tied to the actual delivery, and the non-owner boundary using an authorized session. Retain the held-out false negative and obtain a representative labelled sample large enough to evaluate the requested FPR threshold.

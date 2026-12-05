# Kritic academic routing

## Production policy

A verified student receives up to 20 academic interactions per UTC day, subject to the shared 100-interaction daily site budget. Clarification about the provider is local. The database issues a reservation before generation. When every model fails, the server refunds that reservation. Model failures still consume provider attempts. Existing answers remain readable after the budget closes.

Ordinary tutoring starts with Gemini 3.5 Flash-Lite. Substantial requests and final-turn consolidation prefer 3.8 Flash. Fallbacks use the permitted Lite or Flash models with the same history and evidence. The production route disables paid models, Search grounding and the optional evidence pass. Cirkles classification and Kritic reserve generation capacity in the same database before contacting a model. Cirkles keeps a deterministic moderation fallback.

## Hydrogen

The verified founder account has an unlimited Kritic request allowance. The database checks the established owner identity and current verified admin profile on every request. Owner requests skip both student counters and never create a final-turn entitlement. They use the same free model capacity as other requests. Disabling the admin role or losing verified status removes the exemption.

The trial defaults off. Only an atomic final reservation, eligible input, available rolling allowance and both server-side approvals can reach Hydrogen. The trial caps are four attempts per rolling minute and fifteen per rolling day. Input is conservatively bounded, media is excluded from the trial, thinking is LOW and there is one Hydrogen attempt. Do not set the approval flags without confirming the deployed key's project, billing status and a controlled rollout. Revert the flag and redeploy to stop the trial.

## Knowledge release

The private pack repository contains original teaching activities. The server reads its compact JSON from the sensitive production setting KRITIC_ACADEMIC_PACKS. Ordinary previews run on test fixtures or general subject guidance. The public repository contains retrieval code, synthetic fixtures, and the partitioned Precomputed Academic Intelligence Library (`data/kritic-intelligence/`), which stores only privacy-safe, original, evidence-grounded findings and curated response variants (zero raw Drive URLs, zero student submissions, zero copyrighted verbatim excerpts). Keep original documents, private submissions and identity-bearing manifests outside both repositories. Historical UB outlines must never be presented as a current syllabus or official rubric.

## Precomputed Academic Intelligence (v1)

Before reserving live AI quota or calling Gemini, `app/api/kritic-audit/route.ts` runs the zero-inference conservative resolver (`lib/kritic-intelligence-router.ts`) over the lazy-loaded partitioned library (`lib/kritic-intelligence-store.ts`):
- **Path A (Direct Curated Intelligence):** Eligible, verified, non-expired variants answer clear academic intents immediately with zero Gemini calls, zero student/global AI quota deductions, separate anti-abuse rate limiting (`reserve_kritic_curated_interaction`), idempotent request replay, and per-user variant non-repetition.
- **Path B (Curated Knowledge + Live Personalisation):** Nuanced questions, follow-ups, personal grades, numerical calculations, and challenges receive up to three compact validated research findings injected into Gemini 3.5 Flash-Lite alongside full conversation history.
- **Path C (Substantial Live Reasoning):** Attachments, Exam Rescue, discussion sources, complex proofs, and eligible final-turn requests preserve existing Flash and conditional Hydrogen routing unchanged.
- **Feature switch & rollback:** Controlled by `KRITIC_CURATED_MODE` (`off` | `allowlist` | `shadow` | `on`, defaulting to `allowlist` restricted to the verified owner/test allowlist) and `public.kritic_runtime_config`. Set `KRITIC_CURATED_MODE=off` or toggle `off` in `AdminDashboard` to restore pure live routing immediately without deleting research assets.

## Operations

Run pnpm test, pnpm typecheck, pnpm lint, pnpm build, pnpm run test:db and node tests/kritic-budget.database.mjs. To exercise the route live, use a verified operator account and ordinary synthetic coursework. The optional smoke script uses KRITIC_SMOKE_STUDENT_TOKEN and never logs it. Review provider attempts by model and feature in the admin dashboard. Vercel function logs carry routing outcome and latency without prompt contents. Raw provider counts are distinct from completed student requests.

Rollback by restoring the preceding production deployment and reverting the application release. Keep the additive database migration in place during rollback because the earlier RPCs still work. Do not delete reservation data or reset counters. Restore a previous reviewed private pack version and redeploy to roll back only the teaching content.

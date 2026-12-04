# Kritic academic routing

## Production policy

A verified student receives up to 20 academic interactions per UTC day, subject to the shared 100-interaction daily site budget. Clarification about the provider is local. The database issues a reservation before generation. When every model fails, the server refunds that reservation. Model failures still consume provider attempts. Existing answers remain readable after the budget closes.

Ordinary tutoring starts with Gemini 3.5 Flash-Lite. Substantial requests and final-turn consolidation prefer 3.8 Flash. Fallbacks use the permitted Lite or Flash models with the same history and evidence. The production route disables paid models, Search grounding and the optional evidence pass. Cirkles classification and Kritic reserve generation capacity in the same database before contacting a model. Cirkles keeps a deterministic moderation fallback.

## Hydrogen

The verified founder account has an unlimited Kritic request allowance. The database checks the established owner identity and current verified admin profile on every request. Owner requests skip both student counters and never create a final-turn entitlement. They use the same free model capacity as other requests. Disabling the admin role or losing verified status removes the exemption.

The trial defaults off. Only an atomic final reservation, eligible input, available rolling allowance and both server-side approvals can reach Hydrogen. The trial caps are four attempts per rolling minute and fifteen per rolling day. Input is conservatively bounded, media is excluded from the trial, thinking is LOW and there is one Hydrogen attempt. Do not set the approval flags without confirming the deployed key's project, billing status and a controlled rollout. Revert the flag and redeploy to stop the trial.

## Knowledge release

The private pack repository contains original teaching activities. The server reads its compact JSON from the sensitive production setting KRITIC_ACADEMIC_PACKS. Ordinary previews run on test fixtures or general subject guidance. The public repository contains retrieval code and synthetic fixtures. Keep original documents, private submissions and identity-bearing manifests outside both repositories. Current institutional coverage is narrow. Historical UB outlines must never be presented as a current syllabus or official rubric.

## Operations

Run pnpm test, pnpm typecheck, pnpm lint, pnpm build, pnpm run test:db and node tests/kritic-budget.database.mjs. To exercise the route live, use a verified operator account and ordinary synthetic coursework. The optional smoke script uses KRITIC_SMOKE_STUDENT_TOKEN and never logs it. Review provider attempts by model and feature in the admin dashboard. Vercel function logs carry routing outcome and latency without prompt contents. Raw provider counts are distinct from completed student requests.

Rollback by restoring the preceding production deployment and reverting the application release. Keep the additive database migration in place during rollback because the earlier RPCs still work. Do not delete reservation data or reset counters. Restore a previous reviewed private pack version and redeploy to roll back only the teaching content.

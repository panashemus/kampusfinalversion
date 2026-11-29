# Expansion intelligence — implementation record

## Scope and acceptance
Discovery currently embeds the public landing page. Add an expandable invitation there and an accessible standalone form for members. Preserve existing routes and campaigns. Collect volunteered country, city, institution, optional comments and email only with explicit updates consent. No GPS, no promises of a launch. An incomplete institution directory must never block a response.

Add private, append-only submissions with server validation, atomic rate limits and deduplication. Only the confirmed owner account (fixed authenticated UUID plus confirmed email) can read responses through both API and RLS. Ordinary administrators are not expansion administrators. Guests cannot read or directly insert records.

Dashboard acceptance: genuine totals, known versus anonymous respondents, geographic rankings and country map, dates, searchable responses, safe CSV. Country markers represent countries, not invented institution coordinates. Unknown metrics remain unknown.

## Release and rollback
Worktree branch: feature/expansion-intelligence, baseline 5a62880. Additive migration only; no existing data changes. Test locally with isolated PGlite, unit tests, types, lint, build and browser verification. Review PR, apply migration, deploy only passing code, then verify deployed public and authorization paths. Remove only identifiable development test submissions. Rollback frontend via prior deployment; retain private tables and RLS to preserve genuine responses. Disable submissions by revoking service RPC execution if emergency rollback is needed.

## Data coverage
Hipo university-domains-list (MIT) is a useful worldwide catalogue, not a complete registry of every institution. Country selection must cover ISO countries/territories independently of catalogue coverage; custom institutions are supported in every country. Never describe a finite catalogue as exhaustive.

## Feedback video
Downloaded the newest publicly shared Drive file, 1795912933.mp4 (59.67 seconds). Contact-sheet inspection shows app edge-case testing and privacy/accessibility checklists, not footage of actual Kampus bugs. Each item must be checked against real code before claiming a defect or fix. No legal-compliance guarantee can be inferred from those videos.

## Implementation
Discovery invitation opens the existing Radix accessible dialog without weakening the landing iframe sandbox. The fallback Discovery view uses the same expandable component. Members have a header link; /expansion is available to guests and members. AdminDashboard contains Expansion Intelligence; /expansion/admin offers the same server-protected view.

Server APIs validate and bound inputs, verify optional bearer sessions, reject foreign origins, check a signed minimum-age challenge and honeypot, and enforce atomic hourly limits (8 per browser, 120 per Vercel-provided IP fingerprint). Raw IPs are not stored. Duplicate response keys use an HMAC and normalized location/institution uniqueness. No email is sent by this feature. Supplied email is not verified.

Signed HttpOnly response receipts allow withdrawal/deletion from the submitting browser (50 most recent); signed-in respondents can manage account-associated responses too. Clearing guest cookies loses those receipts. The admin email is used exclusively for access verification, not published as a support address. A separate public support contact remains awaiting owner preference.

Admin queries are paged in 500-row batches, protected by the user's verified JWT and RLS. UI provides date filters, self-reported location rankings, country-centre map drilldowns, daily trends, search and formula-safe CSV. Known identities are explicitly distinguished from anonymous browser estimates. There is no claim of unique verified humans or precise geolocation.

## Verification so far
- 208 unit tests passed, including privacy receipt tests.
- Final type checking, lint and production build passed with the complete feature. Two pre-existing hook warnings in KampusKritic and ProfileReviews.
- 21 full local database regression checks passed after restoring missing historical fixture prerequisites and updating obsolete expected behaviour. Tests still enforce privacy and moderation, not a relaxed policy.
- Dedicated PGlite expansion checks pass: persistence, guest/member write denial, exclusive confirmed owner reads, changed-email/unconfirmed-owner denial, consent consistency, duplicate constraint, service-only atomic quotas/reset.
- Actual loopback browser + Next API + PGlite pipeline verified guest and authenticated submissions, owner dashboard retrieval, map drilldown, CSV, consent timestamp, repeat-submit deduplication, foreign-origin/honeypot/invalid-country rejection, and guest/nonowner admin denial.
- Screenshots inspected at 360/390px and desktop. Production-mode dialog inspected through to the submit button. No horizontal page overflow. Map rendered actual Natural Earth geometry; markers are country-level only. Corrected map background to match brand.
- New privacy endpoint tests verify signed receipt targeting, invalid receipt refusal, consent removal, deletion and cross-origin rejection. No real account credentials or production user records used for local tests.
- Production additive migration applied successfully. Production RLS verified with a temporary test transaction: confirmed owner sees test response, nonowner cannot; no public direct inserts or private rate-RPC access. Transaction rolled back completely.

## Operator commands
Run pnpm test, pnpm typecheck, pnpm lint, pnpm build, pnpm test:db and pnpm test:expansion:db.
For optional browser replay: run tests/expansion-local-server.mjs on loopback 54329, configure a local Next development process with only synthetic fixture credentials, and run tests/expansion-browser.mjs using the existing Studio playwright-core module via KAMPUS_PLAYWRIGHT_MODULE. Never point this synthetic adapter at a real database. Browser artifacts go to ignored test-results/expansion.

## Operations and recovery
Review interest data annually for continuing purpose and erase unneeded records using authenticated operational access. Browser/IP abuse counters older than two days are removed on subsequent submissions. Keep exported CSV private. If owner identity changes, update both server verification and SQL policy deliberately; never broaden access to all administrators. Service-secret rotation changes HMAC fingerprints and invalidates old browser receipts; plan support handling before rotation. Scaling beyond modest traffic should move dashboard aggregation into owner-only SQL RPCs, rather than loading all filtered rows into a browser.

## Release status
Database deployed; frontend release and final live smoke checks in progress. Previous production rollback candidate: dpl_3kC6aCdETvxeGwTAx8f3QXgMzmDN, commit 5a628800d1883bf70cb6b0f6e998eef684977795. No existing Studio assets changed.

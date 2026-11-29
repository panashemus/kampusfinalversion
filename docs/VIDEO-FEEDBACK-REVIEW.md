# Drive feedback review — 29 November 2026

Source: https://drive.google.com/file/d/11AA5P4GaeKGlHJJRaRJNodOD-qRek_30/view (1795912933.mp4, newest upload found; requested shorthand was 175912933.mp4). Downloaded through its existing public sharing permission. Duration 59.67s. Inspected extracted visual frames and readable on-screen checklists; no claim of having transcribed the full spoken audio.

The clips describe general adversarial app testing and privacy/accessibility tasks. They do not demonstrate defects in Kampus. Their statements about avoiding lawsuits are not a legal guarantee.

## Implemented in this change

- New expansion flow handles bounded text, optional email consent, guest/member identities, duplicate submissions, server errors, accessible labels, keyboard focus, small screens and private exports.
- Registration rejects whitespace-only passwords in the browser and guards repeated submission while pending. Supabase remains the authentication authority; this client check does not establish a server-wide password policy.
- Public Discovery now links to privacy, terms and support. Signup links those disclosures before registration. Existing legal content remains available.
- Optional analytics no longer load merely because an environment flag is enabled: an explicit browser choice is required. Essential authentication/security storage remains available. A public preference-reset action is provided.
- Removed an unsupported statement that donated benchmark papers are de-identified before indexing and replaced it with accurate disclosure of Kritic AI processing and Cirkles account associations. Removed the absolute security claim.
- Added direct signed-receipt controls for expansion consent withdrawal and deletion; clarified no current Kampus fees or new payment collection. A general public support address remains awaiting owner preference; the admin email is not repurposed publicly. No paid checkout or refund promise was introduced.
- New third-party catalogue/map sources retain licenses and provenance. The derived ODbL country dataset and license are served under /expansion/ for reuse.
- Repaired stale local database fixtures (pre-existing notifications table, scheduler stub, current comment visibility, server-only moderation writes and the current 20-request quota). No historical migration or existing production records changed for those fixture repairs.

## Existing controls verified in code / automated tests

Payments are paused. Cirkles email alerts use explicit preferences and include unsubscribe links. Radar tracking is opt-in, clears sensors when hidden and handles denied permission; existing tests cover it. Public landing demo content is labelled fictional. Global focus and reduced-motion styles exist. Real usernames/content are not stripped of emoji. Kritic file/body limits and private upload cleanup have dedicated tests.

## Limits / follow-up requiring separate evidence

No claim of a complete legal audit, universal accessibility conformance, every asset's historical license, every user's consent history, real two-phone physical-device testing, or all offline upload paths. No company address, registration number or age policy was invented. Age-specific legal obligations and business identity details need the owner's verified business facts and appropriate jurisdictional review. Existing accounts were not recreated/deleted to test onboarding. Existing stories, reviews and student data were not modified. The clips' generic recommendations were not treated as proof that every suggested feature is necessary.

Country/institution metadata is not a claim of accredited status or exhaustive institutional coverage. People can submit any unlisted institution without being excluded.

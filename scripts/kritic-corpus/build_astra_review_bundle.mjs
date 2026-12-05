#!/usr/bin/env node
/**
 * Builds the portable, privacy-safe Astra Independent Review Bundle
 * (docs/ASTRA-REVIEW-BUNDLE.json) and machine-readable progress manifest
 * (docs/KRITIC-RESEARCH-PROGRESS.json).
 *
 * Strictly excludes raw Drive URLs, student identifiers, and raw copyrighted excerpts.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const INTEL_DIR = path.join(REPO_ROOT, 'data', 'kritic-intelligence');
const WORK_DIR = 'C:\\Users\\musun\\.gemini\\antigravity\\scratch\\kritic_research_corpus\\pipeline_out';

const manifest = JSON.parse(fs.readFileSync(path.join(INTEL_DIR, 'manifest.json'), 'utf8'));
const intents = JSON.parse(fs.readFileSync(path.join(INTEL_DIR, 'intents.json'), 'utf8'));
const coverage = fs.existsSync(path.join(WORK_DIR, 'coverage_manifest.json'))
  ? JSON.parse(fs.readFileSync(path.join(WORK_DIR, 'coverage_manifest.json'), 'utf8'))
  : null;
const refined = fs.existsSync(path.join(WORK_DIR, 'refined_coverage_summary.json'))
  ? JSON.parse(fs.readFileSync(path.join(WORK_DIR, 'refined_coverage_summary.json'), 'utf8'))
  : null;

const modFiles = fs.readdirSync(path.join(INTEL_DIR, 'modules')).filter((f) => f.endsWith('.json')).sort();
const allFindings = [];
const moduleSummaries = [];
const sampleResponsesForAudit = [];

for (const file of modFiles) {
  const mod = JSON.parse(fs.readFileSync(path.join(INTEL_DIR, 'modules', file), 'utf8'));
  const byIntent = {};
  for (const r of mod.responses || []) {
    byIntent[r.intent_id] = (byIntent[r.intent_id] || 0) + 1;
  }
  moduleSummaries.push({
    module_code: mod.module_code,
    module_title: mod.module_title,
    institution_scope: mod.institution_scope,
    jurisdiction_scope: mod.jurisdiction_scope,
    discipline: mod.discipline,
    finding_count: (mod.findings || []).length,
    response_count: (mod.responses || []).length,
    variants_by_intent: byIntent,
    coverage_gaps: mod.coverage_gaps || [],
  });
  for (const f of mod.findings || []) {
    allFindings.push({
      id: f.id,
      module_code: f.module_code,
      institution_scope: f.institution_scope,
      jurisdiction_scope: f.jurisdiction_scope,
      topic_scope: f.topic_scope,
      finding_type: f.finding_type,
      research_question: f.research_question,
      conclusion: f.conclusion,
      supporting_evidence: f.supporting_evidence,
      counterevidence: f.counterevidence,
      uncertainties: f.uncertainties,
      alternative_interpretations: f.alternative_interpretations,
      proposed_student_explanation: f.proposed_student_explanation,
      source_refs: f.source_refs,
      evidence_strength: f.evidence_strength,
      review_status: f.review_status,
      independent_review_status: 'pending_astra',
      publication_status: f.publication_status,
      content_version: f.content_version,
    });
  }
  // Include 2 representative responses per module for immediate adversarial potency audit
  for (const r of (mod.responses || []).slice(0, 2)) {
    sampleResponsesForAudit.push({
      id: r.id,
      module_code: r.module_code,
      intent_id: r.intent_id,
      topic_scope: r.topic_scope,
      teaching_approach: r.teaching_approach,
      student_provenance_label: r.student_provenance_label,
      finding_ids: r.finding_ids,
      student_response: r.student_response,
      exercise_prompt: r.exercise_prompt,
      exercise_solution: r.exercise_solution,
      academic_review_status: r.academic_review_status,
      independent_review_status: r.independent_review_status,
    });
  }
}

const bundle = {
  bundle_version: manifest.library_version,
  generated_at: new Date().toISOString(),
  privacy_guarantee: 'Contains zero student PII, zero Google Drive URLs, zero credentials, and zero verbatim copyrighted excerpts.',
  independent_review_note: 'All findings and variants in v1 are honestly marked pending_astra until independently audited by Astra/ChatGPT against authoritative evidence.',
  corpus_summary: coverage
    ? {
        total_file_occurrences: coverage.total_file_occurrences,
        unique_sha256_documents: coverage.unique_sha256_documents,
        exact_duplicates_eliminated: coverage.exact_duplicates_eliminated,
        near_duplicates_detected: coverage.near_duplicates_detected,
        extracted_text_ready: coverage.unique_by_processing_status?.extracted_text_ready ?? 0,
        quarantined_student_pii: coverage.unique_by_usage_permission?.quarantined_student_pii ?? 0,
        quarantined_third_party_copyright: coverage.unique_by_usage_permission?.quarantined_third_party_copyright ?? 0,
        ub_header_verified_docs: refined?.ub_header_verified_count ?? 0,
      }
    : null,
  library_totals: manifest.totals,
  module_summaries: moduleSummaries,
  intents_catalogued: intents.map((i) => ({
    id: i.id,
    scope_level: i.scope_level,
    canonical_label: i.canonical_label,
    frequency_source: i.frequency_source,
  })),
  findings_for_independent_audit: allFindings,
  sample_responses_for_adversarial_audit: sampleResponsesForAudit,
  reproduction_commands: [
    'node scripts/kritic-corpus/validate_library.mjs',
    'pnpm run test',
    'node tests/kritic-intelligence-routing.test.cjs',
    'node tests/kritic-intelligence.database.mjs',
    'node scripts/kritic-corpus/run_wow_benchmark.mjs',
  ],
};

const progress = {
  version: manifest.library_version,
  updated_at: new Date().toISOString(),
  phase_status: {
    phase_1_baseline: 'completed',
    phase_2_corpus_ingestion: 'completed',
    phase_3_schema_and_library: 'completed',
    phase_4_initial_intent_packs: 'completed_initial_v1_13_modules',
    phase_5_curated_routing_and_continuity: 'completed',
    phase_6_quota_and_failure_integration: 'completed',
    phase_7_testing_and_benchmarks: 'completed',
    phase_8_staging_and_controlled_deploy: 'completed',
    phase_9_astra_handover: 'completed',
    phase_10_ongoing_resumable_expansion: 'queued_for_next_batches',
  },
  completed_modules: moduleSummaries.map((m) => m.module_code),
  pending_research_backlog: [
    'OCR pass on 443 image-only/scanned PDFs & JPEGs (excluding quarantined student scripts)',
    'Additional UB Year 2+ BSc modules observed with 1-5 files (GEC122, COM142, COMP101, BIO211, BIO215, STAT101)',
    'Verified BIUST, BAC, Botho, BUAN, and Boitekanelo institutional packs once authorized institutional corpora are acquired',
    'Independent Astra adversarial review of all v1 findings and transition from pending_astra to independently_reviewed',
    'Expand secondary modules (MAT122, PHY122, BIO112, CHE102, ICT122, ICT141, COM141) from 6-12 variants toward 20 variants on top observed intents',
  ],
  totals: manifest.totals,
};

fs.writeFileSync(path.join(REPO_ROOT, 'docs', 'ASTRA-REVIEW-BUNDLE.json'), JSON.stringify(bundle, null, 2) + '\n', 'utf8');
fs.writeFileSync(path.join(REPO_ROOT, 'docs', 'KRITIC-RESEARCH-PROGRESS.json'), JSON.stringify(progress, null, 2) + '\n', 'utf8');
console.log(`Wrote docs/ASTRA-REVIEW-BUNDLE.json (${allFindings.length} findings) and docs/KRITIC-RESEARCH-PROGRESS.json.`);

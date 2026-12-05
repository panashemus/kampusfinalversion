#!/usr/bin/env node
/**
 * Deterministic validator & manifest builder for data/kritic-intelligence/.
 * Verifies:
 *  - Every module JSON matches the required Section 11 & Section 17 schema
 *  - Every finding_id referenced by a response exists in the module's findings
 *  - Zero private Google Drive URLs, emails, phone numbers, or student IDs leak into student_response or student_provenance_label
 *  - Zero forbidden filler phrases or grade guarantees
 *  - Distinctness across response variants for the same (module_code, intent_id, topic_scope)
 *  - Rebuilds data/kritic-intelligence/manifest.json cleanly
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const INTEL_DIR = path.join(REPO_ROOT, 'data', 'kritic-intelligence');
const MODULES_DIR = path.join(INTEL_DIR, 'modules');
const INTENTS_PATH = path.join(INTEL_DIR, 'intents.json');
const MANIFEST_PATH = path.join(INTEL_DIR, 'manifest.json');

const ALLOWED_APPROACHES = new Set([
  'historical_assessment_insight', 'misconception_correction', 'practical_scenario',
  'step_by_step_explanation', 'weak_vs_strong_answer', 'diagnostic_question',
  'exam_technique', 'revision_roadmap', 'worked_example', 'foundational_principle',
  'real_world_application', 'concept_comparison', 'original_analogy',
  'problem_decomposition', 'marking_mistake', 'argument_construction',
  'active_recall', 'misunderstanding_diagnosis', 'alternative_technique',
  'actionable_study_strategy',
]);

const ALLOWED_FINDING_TYPES = new Set([
  'course_structure', 'assessment_insight', 'misconception', 'worked_example',
  'diagnostic_exercise', 'teaching_strategy', 'marking_mistake',
  'concept_relationship', 'unresolved_uncertainty',
]);

const ALLOWED_REVIEW = new Set([
  'evidence_verified', 'single_model_reviewed', 'independently_reviewed', 'disputed', 'rejected',
]);

const ALLOWED_PUB = new Set(['draft', 'published', 'held', 'rolled_back']);

const LEAK_PATTERNS = [
  /drive\.google\.com/i,
  /docs\.google\.com/i,
  /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/,
  /(?:\+267[\s-]?)?\b7[1-8]\s?\d{3}\s?\d{3}\b/,
  /\b20(?:1\d|2[0-6])\d{5}\b/,
  /guaranteed\s+(?:pass|to\s+pass|grade|A\b)/i,
  /will\s+definitely\s+(?:appear|come\s+out)\s+in\s+the\s+exam/i,
];

const FILLER_PATTERNS = [
  /^(?:great\s+question|awesome\s+question|of\s+course!|certainly!|don't\s+worry,\s+you\s+got\s+this)/i,
];

function jaccard(a, b) {
  const tok = (s) => new Set((s.toLowerCase().match(/[a-z0-9]{3,}/g) || []));
  const sa = tok(a);
  const sb = tok(b);
  if (!sa.size || !sb.size) return 0;
  let inter = 0;
  for (const x of sa) if (sb.has(x)) inter++;
  return inter / (sa.size + sb.size - inter);
}

const intents = JSON.parse(fs.readFileSync(INTENTS_PATH, 'utf8'));
const intentIds = new Set(intents.map((i) => i.id));

if (!fs.existsSync(MODULES_DIR)) {
  console.error('Missing modules directory:', MODULES_DIR);
  process.exit(1);
}

const files = fs.readdirSync(MODULES_DIR).filter((f) => f.endsWith('.json')).sort();
const errors = [];
const warnings = [];
const manifestModules = {};
const seenFindingIds = new Set();
const seenResponseIds = new Set();

let totalFindings = 0;
let totalResponses = 0;
let totalPublished = 0;
let singleModelReviewed = 0;
let evidenceVerified = 0;
let independentlyReviewed = 0;
let disputed = 0;
let rejected = 0;

for (const file of files) {
  const full = path.join(MODULES_DIR, file);
  let mod;
  try {
    mod = JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (e) {
    errors.push(`${file}: invalid JSON (${e.message})`);
    continue;
  }

  for (const reqField of ['module_code', 'module_title', 'institution_scope', 'jurisdiction_scope', 'programme_scope', 'discipline', 'content_version', 'aliases', 'topic_keywords', 'findings', 'responses', 'coverage_gaps']) {
    if (mod[reqField] === undefined) errors.push(`${file}: missing top-level field ${reqField}`);
  }

  const localFindingIds = new Set();
  for (const f of mod.findings || []) {
    totalFindings++;
    if (!f.id || seenFindingIds.has(f.id)) errors.push(`${file}: duplicate/missing finding id ${f.id}`);
    seenFindingIds.add(f.id);
    localFindingIds.add(f.id);
    if (!ALLOWED_FINDING_TYPES.has(f.finding_type)) errors.push(`${file}/${f.id}: invalid finding_type ${f.finding_type}`);
    if (!ALLOWED_REVIEW.has(f.review_status)) errors.push(`${file}/${f.id}: invalid review_status ${f.review_status}`);
    if (!ALLOWED_PUB.has(f.publication_status)) errors.push(`${file}/${f.id}: invalid publication_status ${f.publication_status}`);
    if (!Array.isArray(f.source_refs)) errors.push(`${file}/${f.id}: source_refs must be array`);
    if (f.review_status === 'independently_reviewed') independentlyReviewed++;
    else if (f.review_status === 'evidence_verified') evidenceVerified++;
    else if (f.review_status === 'single_model_reviewed') singleModelReviewed++;
    else if (f.review_status === 'disputed') disputed++;
    else if (f.review_status === 'rejected') rejected++;
    for (const pat of LEAK_PATTERNS) {
      if (pat.test(f.proposed_student_explanation || '') || pat.test(f.conclusion || '')) {
        errors.push(`${file}/${f.id}: leak/policy violation matching ${pat}`);
      }
    }
  }

  const byGroup = new Map();
  let publishedCount = 0;
  for (const r of mod.responses || []) {
    totalResponses++;
    if (!r.id || seenResponseIds.has(r.id)) errors.push(`${file}: duplicate/missing response id ${r.id}`);
    seenResponseIds.add(r.id);
    if (!intentIds.has(r.intent_id)) errors.push(`${file}/${r.id}: unknown intent_id ${r.intent_id}`);
    if (!ALLOWED_APPROACHES.has(r.teaching_approach)) errors.push(`${file}/${r.id}: invalid teaching_approach ${r.teaching_approach}`);
    if (!ALLOWED_REVIEW.has(r.academic_review_status)) errors.push(`${file}/${r.id}: invalid academic_review_status ${r.academic_review_status}`);
    if (!ALLOWED_PUB.has(r.publication_status)) errors.push(`${file}/${r.id}: invalid publication_status ${r.publication_status}`);
    if (!Array.isArray(r.finding_ids) || r.finding_ids.length === 0) errors.push(`${file}/${r.id}: must cite >=1 finding_id`);
    for (const fid of r.finding_ids || []) {
      if (!localFindingIds.has(fid)) errors.push(`${file}/${r.id}: dangling finding_id ${fid}`);
    }
    if (!r.student_response || typeof r.student_response !== 'string') {
      errors.push(`${file}/${r.id}: missing student_response`);
    } else {
      const words = r.student_response.trim().split(/\s+/).length;
      if (words < 35) errors.push(`${file}/${r.id}: student_response too short (${words}w)`);
      if (words > 260) warnings.push(`${file}/${r.id}: student_response verbose (${words}w)`);
      for (const pat of LEAK_PATTERNS) {
        if (pat.test(r.student_response) || pat.test(r.student_provenance_label || '')) {
          errors.push(`${file}/${r.id}: privacy/policy leak matching ${pat}`);
        }
      }
      for (const fp of FILLER_PATTERNS) {
        if (fp.test(r.student_response.trim())) warnings.push(`${file}/${r.id}: generic opener detected`);
      }
    }
    if (!Array.isArray(r.supported_phrases) || r.supported_phrases.length === 0) {
      errors.push(`${file}/${r.id}: supported_phrases must be non-empty`);
    }
    if (!r.expires_at || !Number.isFinite(Date.parse(r.expires_at))) {
      errors.push(`${file}/${r.id}: invalid expires_at`);
    }
    if (r.publication_status === 'published') {
      publishedCount++;
      totalPublished++;
    }

    const groupKey = `${r.intent_id}::${r.topic_scope}`;
    if (!byGroup.has(groupKey)) byGroup.set(groupKey, []);
    byGroup.get(groupKey).push(r);
  }

  // Check pairwise similarity inside each (intent_id, topic_scope) group to prevent superficial paraphrases
  for (const [gk, list] of byGroup.entries()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const sim = jaccard(list[i].student_response, list[j].student_response);
        if (sim > 0.62) {
          errors.push(`${file}/${gk}: variants ${list[i].id} and ${list[j].id} too similar (Jaccard=${sim.toFixed(2)})`);
        }
      }
    }
  }

  manifestModules[mod.module_code] = {
    file: `modules/${file}`,
    module_title: mod.module_title,
    institution_scope: mod.institution_scope,
    discipline: mod.discipline,
    aliases: mod.aliases,
    finding_count: (mod.findings || []).length,
    response_count: (mod.responses || []).length,
    published_response_count: publishedCount,
  };
}

if (errors.length) {
  console.error(`VALIDATION FAILED (${errors.length} errors, ${warnings.length} warnings):`);
  for (const e of errors.slice(0, 40)) console.error('  ERROR:', e);
  process.exit(1);
}

const manifest = {
  library_version: '2026-12-05.1',
  generated_at: new Date().toISOString(),
  totals: {
    modules: Object.keys(manifestModules).length,
    intents: intents.length,
    findings: totalFindings,
    responses: totalResponses,
    published_responses: totalPublished,
    review_breakdown: {
      evidence_verified: evidenceVerified,
      single_model_reviewed: singleModelReviewed,
      independently_reviewed: independentlyReviewed,
      disputed,
      rejected,
    },
  },
  modules: manifestModules,
};

fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`VALIDATION PASSED: ${manifest.totals.modules} modules, ${totalFindings} findings, ${totalResponses} responses (${totalPublished} published), ${warnings.length} warnings.`);
if (warnings.length) {
  for (const w of warnings.slice(0, 15)) console.warn('  WARN:', w);
}

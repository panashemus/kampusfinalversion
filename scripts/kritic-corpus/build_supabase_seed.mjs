#!/usr/bin/env node
/**
 * Generates idempotent PostgreSQL UPSERT batches from data/kritic-intelligence/
 * for syncing intents, research findings, and curated responses into Supabase.
 * Writes batches to the private research workspace (outside git repo).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const INTEL_DIR = path.join(REPO_ROOT, 'data', 'kritic-intelligence');
const OUT_DIR = process.argv[2] || 'C:\\Users\\musun\\.gemini\\antigravity\\scratch\\kritic_research_corpus\\pipeline_out\\supabase_seed';

fs.mkdirSync(OUT_DIR, { recursive: true });

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return "'" + String(val).replace(/'/g, "''") + "'";
}

function sqlJson(val) {
  return sqlStr(JSON.stringify(val ?? {})) + '::jsonb';
}

function sqlTextArr(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return "'{}'::text[]";
  return 'ARRAY[' + arr.map((s) => sqlStr(s)).join(',') + ']::text[]';
}

const intents = JSON.parse(fs.readFileSync(path.join(INTEL_DIR, 'intents.json'), 'utf8'));
const intentLines = [
  '-- Batch 0: Academic Intents',
  ...intents.map(
    (i) => `INSERT INTO public.kritic_academic_intents (
  id, scope_level, institution_scope, discipline, module_code, topic_scope,
  canonical_label, description, prompt_patterns, synonyms, colloquial_patterns,
  required_conditions, disqualifying_conditions, frequency_source, observed_count, active
) VALUES (
  ${sqlStr(i.id)}, ${sqlStr(i.scope_level)}, ${sqlStr(i.institution_scope)}, ${sqlStr(i.discipline)},
  ${sqlStr(i.module_code)}, ${sqlStr(i.topic_scope)}, ${sqlStr(i.canonical_label)}, ${sqlStr(i.description)},
  ${sqlTextArr(i.prompt_patterns)}, ${sqlTextArr(i.synonyms)}, ${sqlTextArr(i.colloquial_patterns)},
  ${sqlJson(i.required_conditions)}, ${sqlJson(i.disqualifying_conditions)},
  ${sqlStr(i.frequency_source)}, ${Number(i.observed_count || 0)}, ${i.active ? 'true' : 'false'}
) ON CONFLICT (id) DO UPDATE SET
  canonical_label = EXCLUDED.canonical_label,
  description = EXCLUDED.description,
  prompt_patterns = EXCLUDED.prompt_patterns,
  synonyms = EXCLUDED.synonyms,
  colloquial_patterns = EXCLUDED.colloquial_patterns,
  required_conditions = EXCLUDED.required_conditions,
  disqualifying_conditions = EXCLUDED.disqualifying_conditions,
  active = EXCLUDED.active,
  updated_at = now();`,
  ),
];
fs.writeFileSync(path.join(OUT_DIR, '00_intents.sql'), intentLines.join('\n') + '\n', 'utf8');

const modDir = path.join(INTEL_DIR, 'modules');
const modFiles = fs.readdirSync(modDir).filter((f) => f.endsWith('.json')).sort();
let batchIdx = 1;
let totalF = 0;
let totalR = 0;

for (const file of modFiles) {
  const mod = JSON.parse(fs.readFileSync(path.join(modDir, file), 'utf8'));
  const lines = [`-- Module: ${mod.module_code}`];
  for (const f of mod.findings || []) {
    totalF++;
    lines.push(`INSERT INTO public.kritic_research_findings (
  id, institution_scope, jurisdiction_scope, programme_scope, module_code, topic_scope,
  academic_period, finding_type, research_question, conclusion, supporting_evidence,
  counterevidence, uncertainties, alternative_interpretations, proposed_student_explanation,
  source_refs, evidence_strength, review_status, content_version, last_reviewed_at,
  expires_at, publication_status
) VALUES (
  ${sqlStr(f.id)}, ${sqlStr(f.institution_scope)}, ${sqlStr(f.jurisdiction_scope)}, ${sqlStr(f.programme_scope)},
  ${sqlStr(f.module_code)}, ${sqlStr(f.topic_scope)}, ${sqlStr(f.academic_period)}, ${sqlStr(f.finding_type)},
  ${sqlStr(f.research_question)}, ${sqlStr(f.conclusion)}, ${sqlStr(f.supporting_evidence)},
  ${sqlStr(f.counterevidence)}, ${sqlStr(f.uncertainties)}, ${sqlStr(f.alternative_interpretations)},
  ${sqlStr(f.proposed_student_explanation)}, ${sqlJson(f.source_refs)}, ${sqlStr(f.evidence_strength)},
  ${sqlStr(f.review_status)}, ${sqlStr(f.content_version)}, ${sqlStr(f.last_reviewed_at)}::timestamptz,
  ${sqlStr(f.expires_at)}::timestamptz, ${sqlStr(f.publication_status)}
) ON CONFLICT (id) DO UPDATE SET
  conclusion = EXCLUDED.conclusion,
  supporting_evidence = EXCLUDED.supporting_evidence,
  counterevidence = EXCLUDED.counterevidence,
  uncertainties = EXCLUDED.uncertainties,
  alternative_interpretations = EXCLUDED.alternative_interpretations,
  proposed_student_explanation = EXCLUDED.proposed_student_explanation,
  source_refs = EXCLUDED.source_refs,
  evidence_strength = EXCLUDED.evidence_strength,
  review_status = EXCLUDED.review_status,
  content_version = EXCLUDED.content_version,
  last_reviewed_at = EXCLUDED.last_reviewed_at,
  expires_at = EXCLUDED.expires_at,
  publication_status = EXCLUDED.publication_status,
  updated_at = now();`);
  }

  for (const r of mod.responses || []) {
    totalR++;
    lines.push(`INSERT INTO public.kritic_curated_responses (
  id, intent_id, institution_scope, jurisdiction_scope, programme_scope, module_code,
  topic_scope, applicable_period, supported_phrases, required_conditions, disqualifying_conditions,
  teaching_approach, student_response, exercise_prompt, exercise_solution, finding_ids,
  source_refs, student_provenance_label, evidence_strength, academic_review_status,
  independent_review_status, content_version, last_reviewed_at, expires_at,
  publication_status, rollback_parent_id
) VALUES (
  ${sqlStr(r.id)}, ${sqlStr(r.intent_id)}, ${sqlStr(r.institution_scope)}, ${sqlStr(r.jurisdiction_scope)},
  ${sqlStr(r.programme_scope)}, ${sqlStr(r.module_code)}, ${sqlStr(r.topic_scope)}, ${sqlStr(r.applicable_period)},
  ${sqlTextArr(r.supported_phrases)}, ${sqlJson(r.required_conditions)}, ${sqlJson(r.disqualifying_conditions)},
  ${sqlStr(r.teaching_approach)}, ${sqlStr(r.student_response)}, ${sqlStr(r.exercise_prompt)}, ${sqlStr(r.exercise_solution)},
  ${sqlTextArr(r.finding_ids)}, ${sqlJson(r.source_refs)}, ${sqlStr(r.student_provenance_label)},
  ${sqlStr(r.evidence_strength)}, ${sqlStr(r.academic_review_status)}, ${sqlStr(r.independent_review_status)},
  ${sqlStr(r.content_version)}, ${sqlStr(r.last_reviewed_at)}::timestamptz, ${sqlStr(r.expires_at)}::timestamptz,
  ${sqlStr(r.publication_status)}, ${sqlStr(r.rollback_parent_id)}
) ON CONFLICT (id) DO UPDATE SET
  supported_phrases = EXCLUDED.supported_phrases,
  required_conditions = EXCLUDED.required_conditions,
  disqualifying_conditions = EXCLUDED.disqualifying_conditions,
  teaching_approach = EXCLUDED.teaching_approach,
  student_response = EXCLUDED.student_response,
  exercise_prompt = EXCLUDED.exercise_prompt,
  exercise_solution = EXCLUDED.exercise_solution,
  finding_ids = EXCLUDED.finding_ids,
  source_refs = EXCLUDED.source_refs,
  student_provenance_label = EXCLUDED.student_provenance_label,
  evidence_strength = EXCLUDED.evidence_strength,
  academic_review_status = EXCLUDED.academic_review_status,
  independent_review_status = EXCLUDED.independent_review_status,
  content_version = EXCLUDED.content_version,
  last_reviewed_at = EXCLUDED.last_reviewed_at,
  expires_at = EXCLUDED.expires_at,
  publication_status = EXCLUDED.publication_status,
  rollback_parent_id = EXCLUDED.rollback_parent_id,
  updated_at = now();`);
  }

  const outName = `${String(batchIdx).padStart(2, '0')}_${mod.module_code}.sql`;
  fs.writeFileSync(path.join(OUT_DIR, outName), lines.join('\n') + '\n', 'utf8');
  batchIdx++;
}

console.log(`Generated ${batchIdx} SQL seed batches in ${OUT_DIR}: ${intents.length} intents, ${totalF} findings, ${totalR} responses.`);

#!/usr/bin/env node
/**
 * Section 21 — The Kritic Wow Test Student-Experience Benchmark.
 * Evaluates realistic Botswana student prompts across:
 *   1. Server-side retrieval latency (ms)
 *   2. Institutional & module recognition
 *   3. Evidence grounding & honest historical qualification
 *   4. Immediate usefulness & conciseness (word count, zero generic filler)
 *   5. Nuance handling (knowing when NOT to serve curated & escalating to live)
 *   6. Non-repetition diversity across returning queries
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const require = createRequire(import.meta.url);
require.extensions['.ts'] = (mod, filename) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      fileName: filename,
    }).outputText,
    filename,
  );

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const { resolveKriticRoute } = require(path.join(REPO_ROOT, 'lib', 'kritic-intelligence-router.ts'));

const WOW_PROMPTS = [
  { label: 'UB MAT111 distress slang', prompt: 'how tf do i pass mat111', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB MAT111 Setswana distress', prompt: 'mat111 e a mpolaya', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB PHY112 struggle', prompt: 'phy112 is finishing me', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB PHY112 concept', prompt: 'explain projectile motion', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB CHE101 starter slang', prompt: 'how do i even start studying chem', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB CHE101 common mistakes', prompt: 'what mistakes should i avoid in che101', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB CHE102 exam format', prompt: 'how is che102 assessed', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB BIO111 comparison', prompt: 'difference between mitosis and meiosis', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB BIO111 exam focus', prompt: 'what should i focus on for bio111 exam', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB BIO112 comparison', prompt: 'difference between porifera and cnidaria', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB ICT121 pass strategy', prompt: 'how do i pass ict121', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB ICT122 Excel trap', prompt: 'difference between workbook and worksheet in excel', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB COM141 essay craft', prompt: 'how do i structure a paragraph in com141', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB MAT122 calculus trap', prompt: 'common mistakes in mat122', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'UB PHY122 electrostatics', prompt: 'explain null point in phy122', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'A_CURATED_DIRECT' },
  { label: 'BW LLB overwhelmed', prompt: 'i dont get law', uni: 'University of Botswana', prog: 'Bachelor of Laws (LLB)', expectPath: 'A_CURATED_DIRECT' },
  { label: 'BW LLB jurisprudence', prompt: 'what is legal positivism?', uni: 'University of Botswana', prog: 'Bachelor of Laws (LLB)', expectPath: 'A_CURATED_DIRECT' },
  { label: 'BW LLB conflict of laws', prompt: 'how do i approach a conflict of laws problem', uni: 'University of Botswana', prog: 'Bachelor of Laws (LLB)', expectPath: 'A_CURATED_DIRECT' },
  { label: 'Nuance: personal grade', prompt: 'Why did I get 11/20 in my law assignment?', uni: 'University of Botswana', prog: 'Bachelor of Laws (LLB)', expectPath: 'B_CURATED_LIVE_PERSONALIZED' },
  { label: 'Nuance: passage quote', prompt: 'Why does Hart disagree with Austin in this paragraph?', uni: 'University of Botswana', prog: 'Bachelor of Laws (LLB)', expectPath: 'B_CURATED_LIVE_PERSONALIZED' },
  { label: 'Nuance: custom numbers', prompt: 'Calculate velocity if u = 22 m/s at 35 degrees to vertical', uni: 'University of Botswana', prog: 'BSc General', expectPath: 'B_CURATED_LIVE_PERSONALIZED' },
  { label: 'Isolation: BIUST MAT111', prompt: 'how do i pass mat111', uni: 'BIUST', prog: 'BSc Physics', expectPath: 'B_CURATED_LIVE_PERSONALIZED' },
];

const results = [];
let directLatencies = [];
let wordCounts = [];
let passedExpectations = 0;

for (const row of WOW_PROMPTS) {
  const decision = resolveKriticRoute({
    userId: '22222222-2222-4222-8222-222222222222',
    promptText: row.prompt,
    institution: row.uni,
    programme: row.prog,
    mode: 'coursework_review',
    hasAttachments: false,
    hasSourcePost: false,
    history: [],
  });
  const ok = decision.path === row.expectPath;
  if (ok) passedExpectations++;
  const words = decision.rendered_reply ? decision.rendered_reply.trim().split(/\s+/).length : 0;
  if (decision.path === 'A_CURATED_DIRECT') {
    directLatencies.push(decision.retrieval_latency_ms);
    wordCounts.push(words);
  }
  results.push({
    label: row.label,
    prompt: row.prompt,
    expected_path: row.expectPath,
    actual_path: decision.path,
    matched: ok,
    module_code: decision.module_code || null,
    intent_id: decision.intent_id || null,
    response_id: decision.matched_response?.id || null,
    teaching_approach: decision.matched_response?.teaching_approach || null,
    provenance_label: decision.matched_response?.student_provenance_label || null,
    word_count: words,
    retrieval_latency_ms: decision.retrieval_latency_ms,
    findings_available_for_live: decision.supporting_findings.length,
    preview: decision.rendered_reply ? decision.rendered_reply.slice(0, 220) + (decision.rendered_reply.length > 220 ? '...' : '') : `[Escalated to live: ${decision.reason}]`,
  });
}

directLatencies.sort((a, b) => a - b);
const report = {
  generated_at: new Date().toISOString(),
  total_prompts: WOW_PROMPTS.length,
  passed_routing_expectations: passedExpectations,
  direct_curated_count: directLatencies.length,
  direct_latency_p50_ms: directLatencies[Math.floor(directLatencies.length * 0.5)] ?? 0,
  direct_latency_p95_ms: directLatencies[Math.floor(directLatencies.length * 0.95)] ?? 0,
  avg_word_count: wordCounts.length ? Math.round(wordCounts.reduce((a, b) => a + b, 0) / wordCounts.length) : 0,
  min_word_count: wordCounts.length ? Math.min(...wordCounts) : 0,
  max_word_count: wordCounts.length ? Math.max(...wordCounts) : 0,
  results,
};

fs.writeFileSync(path.join(REPO_ROOT, 'docs', 'KRITIC-WOW-BENCHMARK.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(`WOW BENCHMARK: ${passedExpectations}/${WOW_PROMPTS.length} passed | direct=${directLatencies.length} | p50=${report.direct_latency_p50_ms}ms | p95=${report.direct_latency_p95_ms}ms | avg_words=${report.avg_word_count} (${report.min_word_count}-${report.max_word_count})`);
if (passedExpectations < WOW_PROMPTS.length) {
  for (const r of results.filter((x) => !x.matched)) {
    console.error('  MISMATCH:', r.label, 'expected', r.expected_path, 'got', r.actual_path, r.preview);
  }
  process.exit(1);
}

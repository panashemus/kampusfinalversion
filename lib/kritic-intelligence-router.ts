/**
 * Kampus Kritic — Zero-Inference Conservative Routing & Variant Selection Engine.
 *
 * Implements the 3-path routing decision BEFORE external Gemini generation or
 * provider quota reservation:
 *   PATH A — Direct Curated Intelligence (0 external inference/embedding calls)
 *   PATH B — Curated Research Findings + Live Flash-Lite Personalisation
 *   PATH C — Substantial Live Reasoning (Flash / Exam Rescue / Attachments / Hydrogen)
 *
 * Core safety principle:
 *   A false curated match is worse than spending a live model call.
 *   When uncertain, fall through to live reasoning.
 */

import * as crypto from 'node:crypto';
import {
  getPublishedModuleFindings,
  getPublishedModuleResponses,
  loadKriticIntents,
  loadKriticManifest,
  loadKriticModulePartition,
} from './kritic-intelligence-store';
import type {
  KriticAcademicIntent,
  KriticCuratedResponse,
  KriticResearchFinding,
  KriticRoutingDecision,
  KriticSeenVariant,
} from './kritic-intelligence-types';

export type KriticRouteRequest = {
  userId: string;
  promptText: string;
  institution: string;
  programme: string;
  mode: 'coursework_review' | 'exam_rescue';
  examTopic?: string;
  hasAttachments: boolean;
  hasSourcePost: boolean;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  seenVariants?: KriticSeenVariant[];
  nowMs?: number;
};

const MODULE_CODE_RE =
  /\b(CHEM|MATH|PHYS|BIOL|COMP|STAT|ECON|ACCT|LAW|LLB|MAT|PHY|CHE|BIO|ICT|CSI|COM|STA|ECO|ACC|FIN|BIS|GEC|ENG)[\s\-_]?(\d{3})\b/gi;

const MODULE_ALIASES: Record<string, string> = {
  CHEM101: 'CHE101',
  CHEM102: 'CHE102',
  MATH111: 'MAT111',
  MATH122: 'MAT122',
  PHYS112: 'PHY112',
  PHYS122: 'PHY122',
  BIOL111: 'BIO111',
  BIOL112: 'BIO112',
};

const OTHER_UNIVERSITIES: Array<[RegExp, string]> = [
  [/\bbiust\b|botswana\s+international\s+university/i, 'BIUST'],
  [/\bbac\b|botswana\s+accountancy\s+college|\bbsbs\b/i, 'BAC'],
  [/\bbotho\b/i, 'BOTHO'],
  [/\bbuan\b|botswana\s+university\s+of\s+agriculture/i, 'BUAN'],
  [/\bboitekanelo\b/i, 'BOITEKANELO'],
  [/\b(?:uct|wits|unisa|university\s+of\s+pretoria|nust|ukzn|stellenbosch)\b/i, 'NON_BW_UNI'],
];

const FOREIGN_JURISDICTION_RE =
  /\b(?:south\s+african?\s+law|uk\s+law|english\s+law|us\s+law|american\s+law|nigerian\s+law|kenyan\s+law|zimbabwean\s+law|namibian\s+law|under\s+(?:south\s+africa|uk|us|english|kenya|nigeria))\b/i;

const PERSONAL_GRADE_OR_WORK_RE =
  /\b(?:\d{1,3}\s*\/\s*\d{1,3}|\d{1,3}\s*%|(?:i\s+)?got\s+\d{1,3}|scored\s+\d{1,3}|my\s+(?:mark|marks|grade|score|assignment|essay(?!\s+structure\b)|draft|test\s+paper|script|lab\s+report|answer|solution|calculation|work|paper|submission|paragraph|code|gpa)|why\s+did\s+i\s+(?:get|lose|score|fail\s+that)|mark\s+(?:this|my)|grade\s+(?:this|my)|review\s+(?:this|my)|check\s+(?:this|my)|evaluate\s+(?:this|my)|fix\s+my|rewrite\s+my|write\s+my\s+(?:assignment|essay|report|paper))\b/i;

const PASSAGE_OR_ITEM_REF_RE =
  /\b(?:in\s+this\s+(?:paragraph|passage|excerpt|quote|text|case|problem|question|slide|pdf|table|diagram|equation|code)|question\s*(?:\d+|one|two|three|four|five|six)|q\d+[a-z]?\b|slide\s*\d+|page\s*\d+|line\s*\d+|above\s+(?:paragraph|text|question|equation|table)|the\s+following\s+(?:paragraph|equation|reaction|problem|passage|data|code|extract)|this\s+paragraph|this\s+passage|this\s+extract|here\s+is\s+my)\b/i;

const FOLLOWUP_DEICTIC_RE =
  /\b(?:what\s+about|and\s+what\s+if|in\s+your\s+(?:example|last|previous|answer)|the\s+(?:first|second|third|next|last)\s+step|step\s+\d+|why\s+did\s+you|elaborate\s+on\s+that|expand\s+on\s+that|explain\s+(?:that|this)\s+(?:part|step|more)|more\s+about\s+that|can\s+you\s+explain\s+that)\b/i;

const BARE_FOLLOWUP_RE =
  /^(?:why|how\s+so|what\s+do\s+you\s+mean|continue|go\s+on|next|and\s+then|elaborate|explain\s+(?:that|this|more)|give\s+(?:me\s+)?an?\s+example|can\s+you\s+simplify\s+that|idk|i\s+don.?t\s+know|hint|give\s+me\s+a\s+hint)[?!.\s]*$/i;

const CHALLENGE_OR_STILL_CONFUSED_RE =
  /\b(?:still\s+(?:don.?t|do\s+not)\s+(?:understand|get)|still\s+confused|i\s+(?:don.?t|do\s+not)\s+agree|that.?s\s+(?:wrong|incorrect|not\s+right|false)|(?:is|was)\s+wrong\b|you.?re\s+wrong|no,?\s+i\s+meant|different\s+explanation|explain\s+(?:it\s+)?differently|another\s+way\s+to\s+explain|try\s+another\s+way|didn.?t\s+help|did\s+not\s+help|not\s+what\s+i\s+(?:asked|meant)|you\s+missed|actually\s+that.?s)\b/i;

const NEGATION_EXCLUDE_RE =
  /\b(?:don.?t\s+(?:explain|give|tell|want|use|show|include)|do\s+not\s+(?:explain|give|tell|want|use|show|include)|not\s+(?:asking\s+about|looking\s+for|talking\s+about|about\s+[a-z]+)|without\s+using|except\s+for|instead\s+of)\b/i;

const CURRENT_LIVE_INFO_RE =
  /\b(?:today|tomorrow|next\s+week|this\s+friday|this\s+monday|this\s+semester.?s\s+(?:date|venue|room|timetable|lecturer|deadline|syllabus)|when\s+is\s+(?:the\s+|my\s+)?(?:exam|test|quiz|submission)|what\s+(?:room|venue|hall|time)|which\s+(?:venue|room|block)|who\s+(?:is|are)\s+(?:the\s+|my\s+)?lecturer|moodle\s+deadline|exam\s+timetable|tomorrow.?s\s+(?:test|exam|quiz))\b/i;

const CALCULATION_OR_SOLVE_RE =
  /(?:=|\b(?:calculate|compute|find\s+the\s+(?:value|velocity|speed|force|acceleration|mass|moles|ph|concentration|voltage|current|resistance|derivative|integral|limit|roots|height|range|time|angle|focal\s+length|energy|impulse|distance)|solve\s+(?:for\s+)?[a-z]|simplify\s+[\d(]|factor(?:ise|ize)?\s+[\dx(]|differentiate\s+[\dx(]|integrate\s+[\dx(]|evaluate\s+[\d(]|balance\s+(?:this|the\s+following)\s+(?:equation|reaction))\b)/i;

const QUANTITY_WITH_UNIT_RE =
  /\b\d+(?:\.\d+)?\s*(?:m\/s|m\s*s-?1|m\/s2|kg|g\b|mg|mol|dm3|cm|mm|nm|km|s\b|sec|hrs?|mins?|n\b|kn|j\b|kj|v\b|mv|a\b|ma|atm|pa|kpa|°|deg|degrees|rad|l\b|ml|m\b|µc|uc|nc|c\b|hz|ω|ohm)\b/i;

const SUBSTANTIAL_LIVE_CUE_RE =
  /\b(?:prove|derive\s+from\s+first\s+principles|full\s+essay|critique|audit|compare\s+methods|debug\s+my|write\s+a\s+program|step[\s-]by[\s-]step\s+solution\s+to\s+this)\b/i;

export function normalizeInstitution(institution: string): string {
  const s = (institution || '').trim();
  if (!s) return 'UNKNOWN';
  if (/^(?:UB|University of Botswana|UB\s*\(University of Botswana\)|University of Botswana\s*\(UB\))$/i.test(s)) {
    return 'UB';
  }
  for (const [re, code] of OTHER_UNIVERSITIES) {
    if (re.test(s)) return code;
  }
  return 'OTHER';
}

export function normalizePromptText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/['"]/g, '')
    .replace(/[−–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractModuleCodes(text: string): string[] {
  const expanded = text
    .replace(/\bphysics[\s\-]?(\d{3})\b/gi, 'PHY$1')
    .replace(/\bbiology[\s\-]?(\d{3})\b/gi, 'BIO$1')
    .replace(/\bchemistry[\s\-]?(\d{3})\b/gi, 'CHE$1')
    .replace(/\bmath(?:ematics|s)?[\s\-]?(\d{3})\b/gi, 'MAT$1');
  const found = new Set<string>();
  for (const m of Array.from(expanded.matchAll(MODULE_CODE_RE))) {
    const raw = (m[1] + m[2]).toUpperCase();
    const mapped = MODULE_ALIASES[raw] ?? raw;
    found.add(mapped);
  }
  return Array.from(found);
}

function stripKnownModuleNumbers(text: string): string {
  return text
    .replace(MODULE_CODE_RE, ' MODULE_CODE ')
    .replace(/\b(?:twelve|12)\s+tables\b/gi, ' TWELVE_TABLES ')
    .replace(/\b(?:1st|2nd|3rd|first|second|third)\s+(?:year|semester|order|law|derivative)\b/gi, ' ORDINAL ')
    .replace(/\b(?:test|quiz|section|part|chapter|table|unit|week|clo|experiment|exp)\s*[1-9]\b/gi, ' LABEL ');
}

function hasSpecificNumericValues(prompt: string): boolean {
  if (QUANTITY_WITH_UNIT_RE.test(prompt)) return true;
  const stripped = stripKnownModuleNumbers(prompt);
  // Any equation sign or arithmetic expression with numbers or standalone numeric parameter
  if (/[=<>]|[\d]\s*[+\-*/^]\s*[\dx]|\b\d+(?:\.\d+)?\b/.test(stripped)) {
    // Allow harmless year mentions like "2024 past papers" only if NOT accompanied by calc cue
    const withoutYears = stripped.replace(/\b20(?:0[5-9]|1\d|2[0-6])\b/g, ' ');
    if (/[=<>]|[\d]\s*[+\-*/^]\s*[\dx]|\b\d+(?:\.\d+)?\b/.test(withoutYears)) {
      return true;
    }
  }
  if (CALCULATION_OR_SOLVE_RE.test(prompt) && /\b(?:using|given|with|when|if|where|find\s+the\s+value)\b/i.test(prompt)) {
    return true;
  }
  return false;
}

function detectPromptUniversityMention(prompt: string): string | null {
  for (const [re, code] of OTHER_UNIVERSITIES) {
    if (re.test(prompt)) return code;
  }
  if (/\b(?:ub|university\s+of\s+botswana)\b/i.test(prompt)) return 'UB';
  return null;
}

function isMultiQuestionPrompt(prompt: string): boolean {
  const qMarks = (prompt.match(/\?/g) || []).length;
  if (qMarks >= 2) return true;
  // Compound distinct tasks joined by "and also" / "plus explain" / ";"
  if (/\b(?:and\s+also|also\s+(?:explain|solve|give|compare|tell)|plus\s+(?:explain|solve|give))\b/i.test(prompt)) {
    return true;
  }
  if (prompt.includes(';') && prompt.split(';').filter((p) => p.trim().length > 10).length >= 2) {
    return true;
  }
  return false;
}

function resolveCandidateModule(
  normPrompt: string,
  explicitCodes: string[],
  profileInstitution: string,
  profileProgramme: string,
): { moduleCode?: string; ambiguous: boolean; reason: string } {
  const manifest = loadKriticManifest();
  if (!manifest) return { ambiguous: false, reason: 'manifest_unavailable' };

  if (explicitCodes.length > 1) {
    return { ambiguous: true, reason: 'multiple_modules_mentioned' };
  }
  if (explicitCodes.length === 1) {
    const code = explicitCodes[0];
    if (manifest.modules[code]) return { moduleCode: code, ambiguous: false, reason: 'explicit_module_code' };
    // Explicit law module code (e.g., LAW101/LAW131) -> LAW_FOUNDATIONS ONLY if not asking for specific course syllabus
    if (/^LAW\d{3}$/.test(code) && manifest.modules['LAW_FOUNDATIONS']) {
      return { moduleCode: 'LAW_FOUNDATIONS', ambiguous: false, reason: 'law_module_alias' };
    }
    return { ambiguous: false, reason: 'uncovered_explicit_module' };
  }

  // No explicit module code — check strong unambiguous discipline / topic matches
  const lawSignal =
    /\b(?:law|llb|jurisprudence|legal\s+positivism|natural\s+law|separation\s+thesis|h\.?l\.?a\.?\s*hart|john\s+austin|aquinas|lon\s+fuller|twelve\s+tables|12\s+tables|roman\s+law|roman[\s-]dutch|conflict\s+of\s+laws|private\s+international\s+law|lex\s+situs|lex\s+domicilii|domicile|botswana\s+legal\s+system|customary\s+law)\b/i.test(
      normPrompt,
    );
  if (lawSignal && manifest.modules['LAW_FOUNDATIONS']) {
    return { moduleCode: 'LAW_FOUNDATIONS', ambiguous: false, reason: 'discipline_law_signal' };
  }

  // Check unique topic keyword matches across partitions (strictly unambiguous!)
  const topicHits: string[] = [];
  const topicKeywordMap: Array<[RegExp, string]> = [
    [/\b(?:projectile\s+motion|inclined\s+(?:plane\s+)?mirrors?|banked\s+curves?|elastic\s+(?:and|vs|versus)\s+inelastic\s+collisions?|thin\s+converging\s+lens|geometrical\s+optics)\b/i, 'PHY112'],
    [/\b(?:null\s+point|coulomb.?s\s+law|wheatstone\s+bridge|photoelectric\s+effect|capacitors?\s+in\s+series)\b/i, 'PHY122'],
    [/\b(?:limiting\s+(?:reagent|reactant)|redox\s+half[\s-]?reactions?|half[\s-]?reaction\s+method|quantum\s+numbers?|ideal\s+gas\s+law|empirical\s+(?:and|vs|versus)\s+molecular\s+formula)\b/i, 'CHE101'],
    [/\b(?:ice\s+table|le\s+chatelier|molarity\s+(?:and|vs|versus)\s+molality|hess.?s\s+law|colligative\s+properties|first[\s-]order\s+half[\s-]?life)\b/i, 'CHE102'],
    [/\b(?:osmosis\s+(?:and|vs|versus)\s+diffusion|mitosis\s+(?:and|vs|versus)\s+meiosis|facilitated\s+diffusion|active\s+transport|protein\s+(?:primary|secondary|tertiary)\s+structure|starch\s+(?:and|vs|versus)\s+glycogen|cellular\s+respiration)\b/i, 'BIO111'],
    [/\b(?:alternation\s+of\s+generations|bryophytes?|liverworts?|porifera\s+(?:and|vs|versus)\s+cnidaria|choanocytes?|nematocysts?|charophytes?)\b/i, 'BIO112'],
    [/\b(?:rational\s+inequalities|remainder\s+theorem|factor\s+theorem|slant\s+asymptotes?|logarithmic\s+equations?|complex\s+conjugates?|argand\s+diagram)\b/i, 'MAT111'],
    [/\b(?:parametric\s+differentiation|second\s+derivative\s+of\s+parametric|points?\s+of\s+inflection|concavity|co[\s-]?terminal\s+angles?)\b/i, 'MAT122'],
    [/\b(?:mail\s+merge|computing\s+skills\s+fundamentals\s+i\b)\b/i, 'ICT121'],
    [/\b(?:workbook\s+(?:and|vs|versus)\s+worksheet|excel\s+cell\s+range|absolute\s+cell\s+reference|microsoft\s+access\s+database)\b/i, 'ICT122'],
    [/\b(?:apa\s+referencing|development\s+paragraph|paragraph\s+structure|essay\s+structure|communication\s+barriers|academic\s+literacy|signposting\s+in\s+essays|patchwriting)\b/i, 'COM141'],
  ];

  for (const [re, mod] of topicKeywordMap) {
    if (re.test(normPrompt) && manifest.modules[mod] && !topicHits.includes(mod)) {
      topicHits.push(mod);
    }
  }
  if (topicHits.length === 1) {
    return { moduleCode: topicHits[0], ambiguous: false, reason: 'unambiguous_topic_signal' };
  }
  if (topicHits.length > 1) {
    return { ambiguous: true, reason: 'multiple_topics_across_modules' };
  }

  // Broad first-year discipline starter cues for UB BSc students (e.g. "how do i even start studying chem")
  if (profileInstitution === 'UB' && /\b(bsc|science|engineering|pharmacy|medicine|computing|math|physics|chem|bio)\b/i.test(profileProgramme)) {
    if (/\b(?:chem|chemistry)\b/i.test(normPrompt) && !/\b(?:organic|kinetics|equilibrium|thermochem|102)\b/i.test(normPrompt) && manifest.modules['CHE101']) {
      return { moduleCode: 'CHE101', ambiguous: false, reason: 'ub_bsc_intro_chemistry_starter' };
    }
    if (/\b(?:physics|mechanics)\b/i.test(normPrompt) && !/\b(?:electro|magnet|modern|122)\b/i.test(normPrompt) && manifest.modules['PHY112']) {
      return { moduleCode: 'PHY112', ambiguous: false, reason: 'ub_bsc_intro_physics_starter' };
    }
    if (/\b(?:biology|bio)\b/i.test(normPrompt) && !/\b(?:diversity|plant|animal|porifera|cnidaria|112)\b/i.test(normPrompt) && manifest.modules['BIO111']) {
      return { moduleCode: 'BIO111', ambiguous: false, reason: 'ub_bsc_intro_biology_starter' };
    }
    if (/\b(?:calculus)\b/i.test(normPrompt) && manifest.modules['MAT122']) {
      return { moduleCode: 'MAT122', ambiguous: false, reason: 'ub_bsc_calculus_starter' };
    }
  }

  return { ambiguous: false, reason: 'no_module_matched' };
}

function classifyIntent(
  normPrompt: string,
  intents: KriticAcademicIntent[],
): { intent?: KriticAcademicIntent; score: number } {
  let best: { intent?: KriticAcademicIntent; score: number } = { score: 0 };

  // Priority ordering: more specific intents (compare, problem-approach, explain, mistakes, practice, answer-technique, exam-focus, revision, where-start, pass)
  const priorityBoost: Record<string, number> = {
    'INT-TOPIC-COMPARE-CONCEPTS': 0.14,
    'INT-TOPIC-PROBLEM-APPROACH': 0.11,
    'INT-TOPIC-EXPLAIN-CONCEPT': 0.10,
    'INT-MOD-COMMON-MISTAKES': 0.08,
    'INT-MOD-PRACTICE-DIAGNOSTIC': 0.08,
    'INT-MOD-ANSWER-TECHNIQUE': 0.07,
    'INT-MOD-EXAM-FOCUS': 0.06,
    'INT-MOD-REVISION-PLAN': 0.05,
    'INT-MOD-WHERE-START': 0.04,
    'INT-MOD-PASS-STRATEGY': 0.03,
  };

  for (const intent of intents) {
    const allPatterns = [
      ...intent.prompt_patterns,
      ...intent.synonyms,
      ...intent.colloquial_patterns,
    ];
    let matchedLen = 0;
    let exactMatch = false;
    for (const rawPat of allPatterns) {
      const pat = normalizePromptText(rawPat);
      if (!pat) continue;
      if (normPrompt === pat) {
        exactMatch = true;
        matchedLen = Math.max(matchedLen, pat.length);
      } else if (normPrompt.includes(pat)) {
        matchedLen = Math.max(matchedLen, pat.length);
      }
    }
    if (matchedLen > 0) {
      const base = exactMatch ? 0.92 : matchedLen >= 14 ? 0.84 : matchedLen >= 8 ? 0.78 : 0.73;
      const score = Math.min(1.0, base + (priorityBoost[intent.id] ?? 0));
      if (score > best.score) {
        best = { intent, score };
      }
    }
  }
  return best;
}

function tokenize(text: string): Set<string> {
  const stop = new Set([
    'the', 'and', 'for', 'with', 'how', 'what', 'can', 'you', 'this', 'that', 'from',
    'are', 'does', 'about', 'into', 'your', 'please', 'help', 'should', 'would', 'could',
  ]);
  const tokens = (text.toLowerCase().match(/[a-z0-9]{2,}/g) || []).filter((t) => !stop.has(t));
  return new Set(tokens);
}

function checkInstitutionCompatibility(
  responseScope: string,
  profileInstitution: string,
  promptInstitution: string | null,
): { ok: boolean; reason?: string } {
  if (responseScope === 'ANY_BW' && ['OTHER', 'UNKNOWN', 'NON_BW_UNI'].includes(profileInstitution)) {
    return { ok: false, reason: 'DISQ_INSTITUTION_CONFLICT' };
  }
  if (responseScope === 'ANY' || responseScope === 'ANY_BW') {
    if (promptInstitution === 'NON_BW_UNI') {
      return { ok: false, reason: 'DISQ_INSTITUTION_CONFLICT' };
    }
    return { ok: true };
  }
  // Institution-specific response (e.g., 'UB') requires exact institutional match!
  if (promptInstitution && promptInstitution !== responseScope) {
    return { ok: false, reason: 'DISQ_INSTITUTION_CONFLICT' };
  }
  if (profileInstitution !== responseScope) {
    return { ok: false, reason: 'DISQ_INSTITUTION_CONFLICT' };
  }
  return { ok: true };
}

function scoreResponseEligibility(
  response: KriticCuratedResponse,
  normPrompt: string,
  promptTokens: Set<string>,
  modulePartition: ReturnType<typeof loadKriticModulePartition>,
  profileInstitution: string,
  promptInstitution: string | null,
): { eligible: boolean; score: number; reason?: string } {
  const inst = checkInstitutionCompatibility(response.institution_scope, profileInstitution, promptInstitution);
  if (!inst.ok) return { eligible: false, score: 0, reason: inst.reason };

  // Check explicit disqualifying forbidden keywords
  const forbidden = response.disqualifying_conditions?.forbidden_keywords || [];
  for (const kw of forbidden) {
    if (kw && normPrompt.includes(kw.toLowerCase())) {
      return { eligible: false, score: 0, reason: 'DISQ_FORBIDDEN_KEYWORD' };
    }
  }

  // Topic-scoped responses MUST match their topic keywords!
  const reqTopicKws = response.required_conditions?.requires_topic_keywords || [];
  if (response.topic_scope !== 'GENERAL') {
    const topicAliasList = [
      ...reqTopicKws,
      ...(modulePartition?.topic_keywords?.[response.topic_scope] || []),
      response.topic_scope.replace(/_/g, ' '),
    ].map((k) => normalizePromptText(k)).filter(Boolean);

    const hasTopicHit = topicAliasList.some((kw) => {
      if (kw.includes(' ')) return normPrompt.includes(kw);
      return new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(normPrompt);
    });
    if (!hasTopicHit) {
      return { eligible: false, score: 0, reason: 'topic_keyword_miss' };
    }
  } else {
    // For GENERAL module responses, guard against narrow uncovered sub-topics being falsely caught
    // (e.g., "how do i pass eigenvalues in mat111" or "explain Fourier series in mat111")
    const outOfScopeMathBioChem =
      /\b(?:eigenvalues?|eigenvectors?|laplace\s+transform|fourier|tensor|lagrangian|hamiltonian|schrodinger|relativity|maxwell.?s\s+equations|organic\s+synthesis\s+mechanism|nmr\s+spectroscopy|mass\s+spectrometry|crispr|epigenetics|krebs\s+cycle\s+enzymes\s+list|kubernetes|docker|neural\s+network|blockchain|tax\s+law|company\s+law|maritime\s+law|intellectual\s+property)\b/i;
    if (outOfScopeMathBioChem.test(normPrompt)) {
      return { eligible: false, score: 0, reason: 'DISQ_UNCOVERED_SUBTOPIC' };
    }
  }

  // Phrase & lexical overlap scoring
  let bestPhraseScore = 0;
  for (const rawPhrase of response.supported_phrases) {
    const phrase = normalizePromptText(rawPhrase);
    if (!phrase) continue;
    if (normPrompt === phrase) {
      bestPhraseScore = 1.0;
      break;
    }
    if (normPrompt.includes(phrase) || phrase.includes(normPrompt)) {
      bestPhraseScore = Math.max(bestPhraseScore, 0.86);
      continue;
    }
    const pToks = tokenize(phrase);
    if (pToks.size > 0) {
      let overlap = 0;
      Array.from(pToks).forEach((t) => {
        if (promptTokens.has(t)) overlap++;
      });
      const ratio = overlap / Math.max(1, Math.min(pToks.size, promptTokens.size));
      bestPhraseScore = Math.max(bestPhraseScore, ratio * 0.85);
    }
  }

  const threshold = response.topic_scope === 'GENERAL' ? 0.55 : 0.60;
  if (bestPhraseScore < threshold && response.topic_scope !== 'GENERAL') {
    // Topic hit + intent hit is still strong when phrase tokens match
    if (bestPhraseScore < 0.35) {
      return { eligible: false, score: bestPhraseScore, reason: 'low_lexical_alignment' };
    }
  }

  return { eligible: true, score: Math.max(0.72, bestPhraseScore) };
}

function selectBestVariant(
  candidates: Array<{ response: KriticCuratedResponse; score: number }>,
  normPrompt: string,
  userId: string,
  seenVariants: KriticSeenVariant[],
): { chosen: KriticCuratedResponse; repeated: boolean } {
  const seenIds = new Set(seenVariants.map((s) => s.response_id));
  const recentApproaches = new Set(seenVariants.slice(0, 4).map((s) => s.teaching_approach));

  // Preferred teaching approach affinities based on student phrasing
  const preferredApproaches = new Set<string>();
  if (/\b(?:failing|cooked|finishing|killing|mpolaya|feila|palelwa)\b/i.test(normPrompt)) {
    preferredApproaches.add('misunderstanding_diagnosis');
    preferredApproaches.add('actionable_study_strategy');
    preferredApproaches.add('revision_roadmap');
    preferredApproaches.add('historical_assessment_insight');
  } else if (/\b(?:example|worked)\b/i.test(normPrompt)) {
    preferredApproaches.add('worked_example');
    preferredApproaches.add('practical_scenario');
  } else if (/\b(?:mistake|trap|error|lose\s+marks)\b/i.test(normPrompt)) {
    preferredApproaches.add('marking_mistake');
    preferredApproaches.add('misconception_correction');
  } else if (/\b(?:exam|test|assessed|focus)\b/i.test(normPrompt)) {
    preferredApproaches.add('historical_assessment_insight');
    preferredApproaches.add('exam_technique');
  } else if (/\b(?:quiz|practice|question|potso)\b/i.test(normPrompt)) {
    preferredApproaches.add('diagnostic_question');
    preferredApproaches.add('active_recall');
  }

  const unseen = candidates.filter((c) => !seenIds.has(c.response.id));
  const pool = unseen.length > 0 ? unseen : candidates;
  const repeated = unseen.length === 0;

  const ranked = pool
    .map((c) => {
      let rankScore = c.score;
      if (!recentApproaches.has(c.response.teaching_approach)) rankScore += 0.12;
      if (preferredApproaches.has(c.response.teaching_approach)) rankScore += 0.08;
      if (c.response.evidence_strength === 'high') rankScore += 0.03;
      return { ...c, rankScore };
    })
    .sort((a, b) => b.rankScore - a.rankScore);

  // Deterministic rotation across top similarly-scored unseen variants so students
  // get authentic variety rather than every user seeing variant #01 first.
  const topScore = ranked[0].rankScore;
  const topTier = ranked.filter((r) => topScore - r.rankScore <= 0.06);
  const seed = crypto
    .createHash('sha256')
    .update(`${userId}:${seenVariants.length}:${topTier[0].response.module_code}:${topTier[0].response.intent_id}`)
    .digest();
  const idx = seed.readUInt32BE(0) % topTier.length;

  return { chosen: topTier[idx].response, repeated };
}

export function selectSupportingFindings(
  moduleCode: string,
  normPrompt: string,
  institutionNormalized: string,
  currentMs?: number,
  maxFindings = 3,
): KriticResearchFinding[] {
  const findings = getPublishedModuleFindings(moduleCode, currentMs);
  if (!findings.length) return [];

  // Filter institution compatibility strictly
  const compatible = findings.filter((f) =>
    checkInstitutionCompatibility(f.institution_scope, institutionNormalized, null).ok,
  );
  if (!compatible.length) return [];

  const promptTokens = tokenize(normPrompt);
  const promptTokenList = Array.from(promptTokens);
  const scored = compatible.map((f) => {
    const fTokens = tokenize(`${f.topic_scope.replace(/_/g, ' ')} ${f.research_question} ${f.conclusion}`);
    let overlap = 0;
    for (const t of promptTokenList) if (fTokens.has(t)) overlap++;
    const boost = f.evidence_strength === 'high' ? 1.5 : f.evidence_strength === 'medium' ? 1.0 : 0.5;
    return { f, score: overlap * 2 + boost };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxFindings).map((s) => s.f);
}

/**
 * Formats compact, student-safe research findings for Path B live Flash-Lite
 * injection. Strips private provenance hashes/Drive links and reminds the model
 * to qualify historical evidence honestly.
 */
export function formatFindingsForLiveContext(
  findings: KriticResearchFinding[],
  previousUnsuccessfulApproach?: string,
): string {
  if (!findings.length && !previousUnsuccessfulApproach) return '';
  const lines: string[] = [];
  if (findings.length) {
    lines.push('VALIDATED ACADEMIC INTELLIGENCE (internal research notes — qualify historical UB evidence honestly; never claim guaranteed exam topics or leak private sources):');
    for (const f of findings.slice(0, 3)) {
      lines.push(
        `- [${f.module_code} · ${f.topic_scope} · ${f.finding_type} · evidence=${f.evidence_strength}]: ${f.conclusion}` +
          (f.uncertainties ? ` (Caveat: ${f.uncertainties})` : ''),
      );
    }
  }
  if (previousUnsuccessfulApproach) {
    lines.push(
      `TEACHING ADAPTATION: The student indicated they still need clarity after a "${previousUnsuccessfulApproach}" explanation. Do NOT repeat the previous explanation verbatim — switch to a different teaching angle and address their exact sticking point.`,
    );
  }
  return lines.join('\n');
}

/**
 * Main zero-inference routing decision entry point.
 * Guaranteed O(1) manifest lookup + at most 1 lazy-loaded module partition.
 */
export function resolveKriticRoute(req: KriticRouteRequest): KriticRoutingDecision {
  const started = performance.now();
  const disqualifiers: string[] = [];
  const institutionNormalized = normalizeInstitution(req.institution);
  const normPrompt = normalizePromptText(req.promptText);
  const explicitCodes = extractModuleCodes(req.promptText);
  const promptInstitution = detectPromptUniversityMention(req.promptText);

  // Also resolve module from history ONLY for Path B enrichment (never for Path A!)
  const historyCodes = req.history
    .filter((m) => m.role === 'user')
    .slice()
    .reverse()
    .flatMap((m) => extractModuleCodes(m.content));

  const modResolution = resolveCandidateModule(
    normPrompt,
    explicitCodes,
    institutionNormalized,
    req.programme,
  );
  const enrichmentModule =
    modResolution.moduleCode ??
    (!explicitCodes.length && historyCodes.length > 0 && loadKriticManifest()?.modules[historyCodes[0]] ? historyCodes[0] : undefined);

  const scope = enrichmentModule && loadKriticModulePartition(enrichmentModule)?.institution_scope;
  const canEnrich = scope && checkInstitutionCompatibility(scope, institutionNormalized, promptInstitution).ok
    && !FOREIGN_JURISDICTION_RE.test(req.promptText) && !modResolution.ambiguous
    && !req.hasAttachments && !req.hasSourcePost && req.mode !== 'exam_rescue'
    && !SUBSTANTIAL_LIVE_CUE_RE.test(req.promptText) && req.promptText.length <= 260;
  const supportingFindings = enrichmentModule && canEnrich
    ? selectSupportingFindings(enrichmentModule, normPrompt, institutionNormalized, req.nowMs, 3)
    : [];

  const finalize = (
    path: KriticRoutingDecision['path'],
    reason: string,
    extra: Partial<KriticRoutingDecision> = {},
  ): KriticRoutingDecision => ({
    path,
    reason,
    institution_normalized: institutionNormalized,
    module_code: modResolution.moduleCode ?? enrichmentModule,
    supporting_findings: supportingFindings,
    disqualifiers_triggered: disqualifiers,
    retrieval_latency_ms: Math.max(0, Math.round((performance.now() - started) * 100) / 100),
    ...extra,
  });

  // --- PATH C HARD ROUTING (attachments, Exam Rescue, source post, substantial proofs) ---
  if (req.hasAttachments) {
    disqualifiers.push('DISQ_ATTACHMENT');
    return finalize('C_LIVE_SUBSTANTIAL', 'attachment_requires_live_reasoning');
  }
  if (req.mode === 'exam_rescue') {
    disqualifiers.push('DISQ_EXAM_RESCUE_MODE');
    return finalize('C_LIVE_SUBSTANTIAL', 'exam_rescue_uses_live_reasoning');
  }
  if (req.hasSourcePost) {
    disqualifiers.push('DISQ_SOURCE_POST');
    return finalize('C_LIVE_SUBSTANTIAL', 'discussion_source_requires_live_reasoning');
  }
  if (SUBSTANTIAL_LIVE_CUE_RE.test(req.promptText) || req.promptText.length > 260) {
    disqualifiers.push('DISQ_SUBSTANTIAL_COMPLEX_REQUEST');
    return finalize('C_LIVE_SUBSTANTIAL', 'complex_or_long_prompt_requires_live_reasoning');
  }

  // --- SECTION 13 CONSERVATIVE DISQUALIFIERS (fall back to Path B Live Personalisation) ---
  if (PERSONAL_GRADE_OR_WORK_RE.test(req.promptText)) disqualifiers.push('DISQ_PERSONAL_GRADE_OR_WORK');
  if (PASSAGE_OR_ITEM_REF_RE.test(req.promptText)) disqualifiers.push('DISQ_PASSAGE_OR_TEXT_REFERENCE');
  if (CHALLENGE_OR_STILL_CONFUSED_RE.test(req.promptText)) disqualifiers.push('DISQ_CHALLENGE_OR_STILL_CONFUSED');
  if (NEGATION_EXCLUDE_RE.test(req.promptText)) disqualifiers.push('DISQ_NEGATION');
  if (CURRENT_LIVE_INFO_RE.test(req.promptText)) disqualifiers.push('DISQ_CURRENT_OR_LIVE_INFO');
  if (FOREIGN_JURISDICTION_RE.test(req.promptText)) disqualifiers.push('DISQ_JURISDICTION_CONFLICT');
  if (isMultiQuestionPrompt(req.promptText)) disqualifiers.push('DISQ_MULTI_QUESTION');
  if (hasSpecificNumericValues(req.promptText)) disqualifiers.push('DISQ_SPECIFIC_NUMBERS_OR_CALC');
  if (req.history.length > 0 && (FOLLOWUP_DEICTIC_RE.test(normPrompt) || BARE_FOLLOWUP_RE.test(normPrompt))) {
    disqualifiers.push('DISQ_FOLLOWUP_REFERENCE');
  }
  if (modResolution.ambiguous) disqualifiers.push('DISQ_AMBIGUOUS_MULTIPLE_MODULES');

  if (disqualifiers.length > 0) {
    return finalize('B_CURATED_LIVE_PERSONALIZED', `disqualified:${disqualifiers[0]}`);
  }

  // Must have a resolved, covered module partition
  if (!modResolution.moduleCode) {
    return finalize('B_CURATED_LIVE_PERSONALIZED', `no_curated_module:${modResolution.reason}`);
  }

  // Check institution conflict at prompt level immediately
  const partition = loadKriticModulePartition(modResolution.moduleCode);
  if (!partition) {
    return finalize('B_CURATED_LIVE_PERSONALIZED', 'partition_unavailable_or_corrupt');
  }

  const instCheck = checkInstitutionCompatibility(
    partition.institution_scope,
    institutionNormalized,
    promptInstitution,
  );
  if (!instCheck.ok) {
    disqualifiers.push(instCheck.reason || 'DISQ_INSTITUTION_CONFLICT');
    return finalize('B_CURATED_LIVE_PERSONALIZED', 'institution_scope_mismatch');
  }

  // Classify intent deterministically
  const intents = loadKriticIntents();
  const { intent, score: intentScore } = classifyIntent(normPrompt, intents);
  if (!intent || intentScore < 0.72) {
    return finalize('B_CURATED_LIVE_PERSONALIZED', 'intent_below_threshold');
  }

  // Fetch ONLY published, non-expired, non-disputed responses for this single module partition
  const publishedResponses = getPublishedModuleResponses(modResolution.moduleCode, req.nowMs);
  const intentMatches = publishedResponses.filter((r) => r.intent_id === intent.id);
  if (!intentMatches.length) {
    return finalize('B_CURATED_LIVE_PERSONALIZED', `no_published_variants_for_${intent.id}`, {
      intent_id: intent.id,
    });
  }

  // Check if a specific topic matches inside this module so topic-specific prompts
  // never fall back to a generic module response when a topic variant exists
  const promptTokens = tokenize(normPrompt);
  const eligible: Array<{ response: KriticCuratedResponse; score: number }> = [];
  const rejectedReasons: string[] = [];

  for (const r of intentMatches) {
    const res = scoreResponseEligibility(
      r,
      normPrompt,
      promptTokens,
      partition,
      institutionNormalized,
      promptInstitution,
    );
    if (res.eligible) {
      eligible.push({ response: r, score: res.score });
    } else if (res.reason) {
      rejectedReasons.push(res.reason);
    }
  }

  if (!eligible.length) {
    if (rejectedReasons.some((r) => r.startsWith('DISQ_'))) {
      disqualifiers.push(rejectedReasons.find((r) => r.startsWith('DISQ_'))!);
    }
    return finalize('B_CURATED_LIVE_PERSONALIZED', `no_eligible_variant:${rejectedReasons[0] || 'mismatch'}`, {
      intent_id: intent.id,
    });
  }

  // Prefer topic-specific matches over GENERAL if both qualified
  const topicSpecific = eligible.filter((e) => e.response.topic_scope !== 'GENERAL');
  const candidatePool = topicSpecific.length > 0 ? topicSpecific : eligible;

  // Select best unseen variant with non-repetition & approach diversity
  const moduleIntentSeen = (req.seenVariants || []).filter(
    (s) => s.module_code === modResolution.moduleCode && s.intent_id === intent.id,
  );
  const { chosen, repeated } = selectBestVariant(
    candidatePool,
    normPrompt,
    req.userId,
    moduleIntentSeen,
  );

  // If the exact student has already exhausted all variants for this exact intent
  // inside this active conversation, hand off to live Flash-Lite instead of looping!
  if (repeated && req.history.some((m) => m.role === 'assistant' && m.content.trim() === chosen.student_response.trim())) {
    return finalize('B_CURATED_LIVE_PERSONALIZED', 'variants_exhausted_in_active_session', {
      intent_id: intent.id,
      topic_scope: chosen.topic_scope,
    });
  }

  // Retrieve the exact findings cited by this response (safe server-side record)
  const citedFindings = getPublishedModuleFindings(modResolution.moduleCode, req.nowMs).filter((f) =>
    chosen.finding_ids.includes(f.id),
  );

  return finalize('A_CURATED_DIRECT', 'curated_match_verified', {
    module_code: chosen.module_code,
    intent_id: chosen.intent_id,
    topic_scope: chosen.topic_scope,
    matched_response: chosen,
    rendered_reply: chosen.student_response,
    variant_repeated: repeated,
    supporting_findings: citedFindings.length ? citedFindings : supportingFindings,
  });
}

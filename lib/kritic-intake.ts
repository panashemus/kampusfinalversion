/** Shared client/server validation: reject empty or token-wasting Kritic prompts. */
export type KriticMode = 'exam_rescue' | 'coursework_review';
export type KriticFileKind = 'graded_work' | 'lecture_material' | 'other';
export const KRITIC_MIN_CHARS = 18;
export const KRITIC_MAX_FILES = 4;
export const KRITIC_MAX_TOTAL_BYTES = 25 * 1024 * 1024;
export const KRITIC_QUICK_INTENTS = [
  'evaluate', 'evaluate my work', 'check my work', 'review my work',
  'assess my work', 'analyse my work', 'analyze my work', 'check this',
  'review this', 'check my assignment', 'review my test',
  'help me pass', 'help me revise', 'help me study',
  'exam rescue', 'revise', 'revision plan', 'make a revision plan',
  'quiz me', 'test me', 'mock exam', 'practice questions',
  'explain this', 'explain my mistakes', 'find my mistakes',
] as const;
const intents = new Set<string>(KRITIC_QUICK_INTENTS);
const needsEvidence = new Set<string>([
  'evaluate','evaluate my work','check my work','review my work',
  'assess my work','analyse my work','analyze my work','check this',
  'review this','check my assignment','review my test','explain this',
  'explain my mistakes','find my mistakes',
]);
const greetings = /^(?:hi|hey|hello|yo|sup|dumela(?:ng)?|ey(?:\s+monna)?|sharp|howzit|o\s+kae)[!.?,\s]*$/i;
const placeholders = /^(?:unknown|none|other|not sure|not specified|select|course|student|tbd|n\/a|na|general|undecided|university)$/i;
const shortAcademicPrompt =
  /^(?:(?:i\s+)?don.?t\s+(?:get|understand)\s+[a-z0-9\s]{2,20}|(?:explain|define|revise|pass|quiz\s+me(?:\s+on)?|test\s+me(?:\s+on)?|tlhalosa|mphe\s+potso)\s+[a-z0-9\s]{3,24}|(?:[a-z]{2,5}[ -]?\d{3})\s+[a-z0-9\s]{2,20}|(?:ke\s+(?:a\s+feila|palelwa\s+ke)|ga\s+ke\s+tlhaloganye|nthusa\s+go\s+pasa)[a-z0-9\s]{0,20})$/i;
export function isValidKriticCourse(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length >= 3 &&
    value.trim().length <= 120 && !/[<>\x00-\x1f]/.test(value) &&
    !placeholders.test(value.trim()) && new Set((value.match(/[a-z]/gi) || []).map(c => c.toLowerCase())).size >= 2;
}
export function validateKriticPrompt(prompt: string, hasEvidence: boolean, hasTopic = false, continuation = false): string | null {
  const t = prompt.trim();
  if (!t) return hasEvidence ? null : 'Add your question or attach previous work or lecture material.';
  if (greetings.test(t)) return 'Kritic is for academic help. Try “help me pass”, “quiz me”, or attach your work and say “evaluate”.';
  const normalized = t.toLowerCase().replace(/[!?.:,;]+$/g, '').replace(/\s+/g,' ').trim();
  if (/^[a-z]{2,5}[ -]?\d{3}$/i.test(t) || /^(?:i.m cooked|i keep failing|i got \d{1,3}%|my exam is tomorrow|idk where to start|i don.t get this|why|again|idk|i don.t know|make it harder|make it easier|explain again|give me another one|another one)$/i.test(normalized)) return null;
  if (/^(?:thanks?|thank you|ok(?:ay)?|cool|lol)[.! ]*$/i.test(t)) return 'Send your next academic question when you are ready.';
  if (/^(?:mark my assignment|write my assignment|what should i revise|explain question (?:two|\d+))$/i.test(normalized)) return null;
  if (continuation && t.length <= 120 && /[\p{L}\p{N}]/u.test(t) && !/^(thanks?|thank you|ok(?:ay)?|cool|lol|(.)\2+)$/i.test(normalized)) return null;
  if (intents.has(normalized)) {
    if (needsEvidence.has(normalized) && !hasEvidence) return 'Attach the work you want evaluated, or describe your academic problem in more detail.';
    if (['quiz me','test me','mock exam','practice questions'].includes(normalized) && !hasEvidence && !hasTopic)
      return 'Add a module or topic, or upload notes, so your practice questions have a subject.';
    return null;
  }
  if (t.length >= 10 && shortAcademicPrompt.test(normalized)) return null;
  if (t.length < KRITIC_MIN_CHARS)
    return 'Write at least ' + KRITIC_MIN_CHARS + ' characters, or choose a supported quick action such as “help me pass”.';
  if (!/[a-zA-Z]{2}/.test(t) || new Set((t.match(/[a-z]/gi) || []).map(c=>c.toLowerCase())).size < 3)
    return 'Please describe a real academic question instead of placeholder text.';
  return null;
}

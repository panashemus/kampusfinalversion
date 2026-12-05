/**
 * Kampus Kritic Precomputed Academic Intelligence System — Core Schema & Types.
 * Server-side provenance (source_refs, internal review notes) must never be
 * returned directly to student clients.
 */

export const KRITIC_TEACHING_APPROACHES = [
  'historical_assessment_insight',
  'misconception_correction',
  'practical_scenario',
  'step_by_step_explanation',
  'weak_vs_strong_answer',
  'diagnostic_question',
  'exam_technique',
  'revision_roadmap',
  'worked_example',
  'foundational_principle',
  'real_world_application',
  'concept_comparison',
  'original_analogy',
  'problem_decomposition',
  'marking_mistake',
  'argument_construction',
  'active_recall',
  'misunderstanding_diagnosis',
  'alternative_technique',
  'actionable_study_strategy',
] as const;

export type KriticTeachingApproach = (typeof KRITIC_TEACHING_APPROACHES)[number];

export type KriticEvidenceStrength = 'high' | 'medium' | 'low';

export type KriticReviewStatus =
  | 'evidence_verified'
  | 'single_model_reviewed'
  | 'independently_reviewed'
  | 'disputed'
  | 'rejected';

export type KriticIndependentReviewStatus =
  | 'pending_astra'
  | 'independently_reviewed'
  | 'disputed'
  | 'rejected';

export type KriticPublicationStatus = 'draft' | 'published' | 'held' | 'rolled_back';

export type KriticFindingType =
  | 'course_structure'
  | 'assessment_insight'
  | 'misconception'
  | 'worked_example'
  | 'diagnostic_exercise'
  | 'teaching_strategy'
  | 'marking_mistake'
  | 'concept_relationship'
  | 'unresolved_uncertainty';

export type KriticSourceRef = {
  source_hash: string;
  material_type: string;
  authority: string;
  academic_year: string;
  locator?: string;
};

export type KriticResearchFinding = {
  id: string;
  institution_scope: string;
  jurisdiction_scope: string;
  programme_scope: string;
  module_code: string;
  topic_scope: string;
  academic_period: string;
  finding_type: KriticFindingType;
  research_question: string;
  conclusion: string;
  supporting_evidence: string;
  counterevidence: string;
  uncertainties: string;
  alternative_interpretations: string;
  proposed_student_explanation: string;
  source_refs: KriticSourceRef[];
  evidence_strength: KriticEvidenceStrength;
  review_status: KriticReviewStatus;
  independent_review_status?: KriticIndependentReviewStatus;
  content_version: string;
  last_reviewed_at: string;
  expires_at: string;
  publication_status: KriticPublicationStatus;
};

export type KriticAcademicIntent = {
  id: string;
  scope_level: 'institution' | 'discipline' | 'programme' | 'module' | 'topic';
  institution_scope: string;
  discipline: string;
  module_code: string | null;
  topic_scope: string | null;
  canonical_label: string;
  description: string;
  prompt_patterns: string[];
  synonyms: string[];
  colloquial_patterns: string[];
  required_conditions: Record<string, unknown>;
  disqualifying_conditions: Record<string, unknown>;
  frequency_source: 'predicted_common' | 'observed_anonymized';
  observed_count: number;
  active: boolean;
};

export type KriticRequiredConditions = {
  requires_module_match?: boolean;
  requires_institution?: string[];
  requires_topic_keywords?: string[];
  min_token_overlap?: number;
};

export type KriticDisqualifyingConditions = {
  reject_if_attachment?: boolean;
  reject_if_numbers?: boolean;
  reject_if_personal_grade?: boolean;
  reject_if_followup_reference?: boolean;
  reject_if_other_institution?: boolean;
  forbidden_keywords?: string[];
};

export type KriticCuratedResponse = {
  id: string;
  intent_id: string;
  institution_scope: string;
  jurisdiction_scope: string;
  programme_scope: string;
  module_code: string;
  topic_scope: string;
  applicable_period: string;
  supported_phrases: string[];
  required_conditions: KriticRequiredConditions;
  disqualifying_conditions: KriticDisqualifyingConditions;
  teaching_approach: KriticTeachingApproach;
  student_response: string;
  exercise_prompt: string | null;
  exercise_solution: string | null;
  finding_ids: string[];
  source_refs: KriticSourceRef[];
  student_provenance_label: string;
  evidence_strength: KriticEvidenceStrength;
  academic_review_status: KriticReviewStatus;
  independent_review_status: KriticIndependentReviewStatus;
  content_version: string;
  last_reviewed_at: string;
  expires_at: string;
  publication_status: KriticPublicationStatus;
  rollback_parent_id: string | null;
};

export type KriticModulePartition = {
  module_code: string;
  module_title: string;
  institution_scope: string;
  jurisdiction_scope: string;
  programme_scope: string;
  discipline: string;
  content_version: string;
  aliases: string[];
  topic_keywords: Record<string, string[]>;
  findings: KriticResearchFinding[];
  responses: KriticCuratedResponse[];
  coverage_gaps: string[];
};

export type KriticLibraryManifest = {
  library_version: string;
  generated_at: string;
  modules: Record<
    string,
    {
      file: string;
      module_title: string;
      institution_scope: string;
      discipline: string;
      aliases: string[];
      finding_count: number;
      response_count: number;
      published_response_count: number;
    }
  >;
};

export type KriticCuratedRuntimeMode = 'off' | 'allowlist' | 'shadow' | 'on';

export type KriticRoutingPath =
  | 'curated_direct'
  | 'curated_shadow_hit'
  | 'curated_live_personalized'
  | 'live_substantial'
  | 'live_fallback'
  | 'outage_curated_rescue'
  | 'system_status';

export type KriticSeenVariant = {
  response_id: string;
  intent_id: string;
  module_code: string;
  teaching_approach: string;
  delivered_at?: string;
};

export type KriticRoutingDecision = {
  path: 'A_CURATED_DIRECT' | 'B_CURATED_LIVE_PERSONALIZED' | 'C_LIVE_SUBSTANTIAL';
  reason: string;
  institution_normalized: string;
  module_code?: string;
  intent_id?: string;
  topic_scope?: string;
  matched_response?: KriticCuratedResponse;
  rendered_reply?: string;
  variant_repeated?: boolean;
  supporting_findings: KriticResearchFinding[];
  disqualifiers_triggered: string[];
  retrieval_latency_ms: number;
};

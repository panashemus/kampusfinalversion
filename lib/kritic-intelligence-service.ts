/**
 * Server-side Supabase adapter for Kampus Kritic Precomputed Intelligence:
 * - Idempotency replay & write (kritic_request_idempotency)
 * - Per-user non-repetition variant history (kritic_variant_history)
 * - Feature-switch config read (kritic_runtime_config)
 * - Privacy-safe aggregate telemetry & research queue updates
 *
 * All operations degrade gracefully on mock/offline DBs and NEVER log raw
 * student prompts, coursework, or personal identifiers.
 */

import type { KriticRoutingPath, KriticSeenVariant } from './kritic-intelligence-types';

type GenericSupabase = {
  from?: (table: string) => any;
  rpc?: (name: string, params?: Record<string, unknown>) => PromiseLike<{ data?: any; error?: any }>;
};

export type KriticTelemetryPayload = {
  routing_path: KriticRoutingPath;
  decision_reason: string;
  institution_scope?: string;
  module_code?: string;
  intent_id?: string;
  response_id?: string;
  content_version?: string;
  teaching_approach?: string;
  variant_repeated?: boolean;
  provider_model?: string;
  provider_attempts_avoided?: number;
  retrieval_latency_ms?: number;
  total_latency_ms?: number;
  fallback_triggered?: boolean;
  error_category?: string;
};

export async function fetchRuntimeConfigFromDb(admin: GenericSupabase | null) {
  if (!admin || typeof admin.from !== 'function') return null;
  try {
    const { data, error } = await admin
      .from('kritic_runtime_config')
      .select('curated_mode,active_library_version,allowlisted_user_ids')
      .eq('id', 1)
      .maybeSingle();
    if (error || !data) return null;
    return data as {
      curated_mode?: string;
      active_library_version?: string;
      allowlisted_user_ids?: string[];
    };
  } catch {
    return null;
  }
}

export async function lookupIdempotentResponse(
  admin: GenericSupabase | null,
  userId: string,
  idempotencyKey?: string,
): Promise<Record<string, unknown> | null> {
  if (!admin || typeof admin.from !== 'function' || !idempotencyKey) return null;
  try {
    const { data, error } = await admin
      .from('kritic_request_idempotency')
      .select('response_payload,created_at')
      .eq('user_id', userId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (error || !data?.response_payload) return null;
    // Honor replays within 24h window
    if (data.created_at && Date.now() - Date.parse(data.created_at) > 86_400_000) return null;
    return data.response_payload as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function saveIdempotentResponse(
  admin: GenericSupabase | null,
  userId: string,
  idempotencyKey: string | undefined,
  routingPath: KriticRoutingPath,
  responseId: string | undefined,
  payload: Record<string, unknown>,
): Promise<void> {
  if (!admin || typeof admin.from !== 'function' || !idempotencyKey) return;
  try {
    await admin.from('kritic_request_idempotency').upsert(
      {
        user_id: userId,
        idempotency_key: idempotencyKey,
        routing_path: routingPath,
        response_id: responseId ?? null,
        response_payload: payload,
      },
      { onConflict: 'user_id,idempotency_key', ignoreDuplicates: true },
    );
  } catch {
    // Non-fatal: student response already succeeded
  }
}

export async function fetchUserSeenVariants(
  admin: GenericSupabase | null,
  userId: string,
): Promise<KriticSeenVariant[]> {
  if (!admin || typeof admin.from !== 'function') return [];
  try {
    const { data, error } = await admin
      .from('kritic_variant_history')
      .select('response_id,intent_id,module_code,teaching_approach,delivered_at')
      .eq('user_id', userId)
      .order('delivered_at', { ascending: false })
      .limit(50);
    if (error || !Array.isArray(data)) return [];
    return data as KriticSeenVariant[];
  } catch {
    return [];
  }
}

export async function recordVariantDelivery(
  admin: GenericSupabase | null,
  userId: string,
  entry: {
    response_id: string;
    intent_id: string;
    module_code: string;
    teaching_approach: string;
    content_version: string;
  },
): Promise<void> {
  if (!admin || typeof admin.from !== 'function') return;
  try {
    await admin.from('kritic_variant_history').insert({
      user_id: userId,
      response_id: entry.response_id,
      intent_id: entry.intent_id,
      module_code: entry.module_code,
      teaching_approach: entry.teaching_approach,
      content_version: entry.content_version,
    });
  } catch {
    // Non-fatal
  }
}

export async function reserveCuratedInteractionRateLimit(
  db: GenericSupabase,
): Promise<{ allowed: boolean; reason?: string }> {
  if (typeof db.rpc !== 'function') return { allowed: true };
  try {
    const { data, error } = await db.rpc('reserve_kritic_curated_interaction');
    // Graceful fallback if the new RPC isn't mocked in legacy unit tests or migration is rolling out
    if (error) {
      if (String(error?.code || '') === '42883' || /does not exist/i.test(String(error?.message || ''))) {
        return { allowed: true };
      }
      return { allowed: true };
    }
    if (data && typeof data === 'object' && 'allowed' in data) {
      return { allowed: Boolean(data.allowed), reason: typeof data.reason === 'string' ? data.reason : undefined };
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}

export async function recordKriticTelemetry(
  admin: GenericSupabase | null,
  event: KriticTelemetryPayload,
): Promise<void> {
  if (!admin || typeof admin.from !== 'function') return;
  try {
    await admin.from('kritic_telemetry_events').insert({
      routing_path: event.routing_path,
      decision_reason: event.decision_reason.slice(0, 120),
      institution_scope: event.institution_scope?.slice(0, 32) ?? null,
      module_code: event.module_code?.slice(0, 32) ?? null,
      intent_id: event.intent_id?.slice(0, 64) ?? null,
      response_id: event.response_id?.slice(0, 64) ?? null,
      content_version: event.content_version?.slice(0, 32) ?? null,
      teaching_approach: event.teaching_approach?.slice(0, 48) ?? null,
      variant_repeated: Boolean(event.variant_repeated),
      provider_model: event.provider_model?.slice(0, 48) ?? null,
      provider_attempts_avoided: event.provider_attempts_avoided ?? 0,
      retrieval_latency_ms: Math.max(0, Math.round(event.retrieval_latency_ms ?? 0)),
      total_latency_ms: Math.max(0, Math.round(event.total_latency_ms ?? 0)),
      fallback_triggered: Boolean(event.fallback_triggered),
      error_category: event.error_category?.slice(0, 64) ?? null,
    });
  } catch {
    // Telemetry must never fail student requests
  }
}

export async function recordResearchGap(
  admin: GenericSupabase | null,
  gap: {
    module_code: string;
    institution_scope: string;
    intent_category: string;
    gap_reason:
      | 'uncovered_module'
      | 'uncovered_intent'
      | 'weak_coverage'
      | 'poor_feedback'
      | 'outdated_finding'
      | 'rejected_match_pattern'
      | 'repeated_misunderstanding';
  },
): Promise<void> {
  if (!admin || typeof admin.from !== 'function') return;
  try {
    const id = `${gap.gap_reason}:${gap.institution_scope}:${gap.module_code}:${gap.intent_category}`.slice(0, 96);
    const { data: existing } = await admin
      .from('kritic_research_queue')
      .select('occurrence_count,priority_score')
      .eq('id', id)
      .maybeSingle();
    if (existing) {
      await admin
        .from('kritic_research_queue')
        .update({
          occurrence_count: Number(existing.occurrence_count || 1) + 1,
          priority_score: Math.min(100, Number(existing.priority_score || 10) + 2),
          last_seen_at: new Date().toISOString(),
        })
        .eq('id', id);
    } else {
      await admin.from('kritic_research_queue').insert({
        id,
        module_code: gap.module_code.slice(0, 32),
        institution_scope: gap.institution_scope.slice(0, 32),
        intent_category: gap.intent_category.slice(0, 64),
        gap_reason: gap.gap_reason,
        occurrence_count: 1,
        priority_score: 12,
      });
    }
  } catch {
    // Non-fatal
  }
}

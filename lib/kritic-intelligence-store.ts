/**
 * Server-only partitioned loader and bounded LRU cache for the Kritic
 * Precomputed Academic Intelligence Library.
 *
 * Design invariants:
 * - Never loads the entire library on every request; only the tiny manifest
 *   and intent catalogue load upfront, while module partitions lazy-load on demand.
 * - Never queries Google Drive at runtime and never transfers raw library packs
 *   to student clients.
 * - Strictly enforces publication_status, review status, and expires_at.
 * - Fails closed (returns null) if files are missing, corrupted, or invalid,
 *   allowing live reasoning fallback without crashing student requests.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  KriticAcademicIntent,
  KriticCuratedResponse,
  KriticCuratedRuntimeMode,
  KriticLibraryManifest,
  KriticModulePartition,
  KriticResearchFinding,
} from './kritic-intelligence-types';

const MAX_CACHED_PARTITIONS = 24;
const RUNTIME_CONFIG_TTL_MS = 30_000;
const OWNER_USER_ID = 'd6d538f3-2623-483a-a8bd-c4fa25a01797';

export type KriticRuntimeSwitchState = {
  mode: KriticCuratedRuntimeMode;
  activeLibraryVersion: string;
  allowlistedUserIds: Set<string>;
  source: 'env_kill_switch' | 'database' | 'env_default';
};

type StoreOverride = {
  baseDir?: string;
  simulateMissing?: boolean;
  simulateCorrupt?: boolean;
  nowMs?: () => number;
};

let overrideState: StoreOverride = {};
let cachedManifest: KriticLibraryManifest | null = null;
let cachedIntents: KriticAcademicIntent[] | null = null;
const partitionLru = new Map<string, KriticModulePartition>();
let runtimeConfigCache: { state: KriticRuntimeSwitchState; expiresAt: number } | null = null;

function resolveBaseDir(): string {
  if (overrideState.baseDir) return overrideState.baseDir;
  return path.join(process.cwd(), 'data', 'kritic-intelligence');
}

function nowMs(): number {
  return overrideState.nowMs ? overrideState.nowMs() : Date.now();
}

export function configureKriticStoreForTest(opts: StoreOverride): void {
  overrideState = opts;
  cachedManifest = null;
  cachedIntents = null;
  partitionLru.clear();
  runtimeConfigCache = null;
}

export function resetKriticStoreCache(): void {
  cachedManifest = null;
  cachedIntents = null;
  partitionLru.clear();
  runtimeConfigCache = null;
}

export function isRecordPublishable(
  record: {
    publication_status?: string;
    academic_review_status?: string;
    review_status?: string;
    independent_review_status?: string;
    expires_at?: string | null;
  },
  currentMs = nowMs(),
): boolean {
  if (record.publication_status !== 'published') return false;
  const rev = record.academic_review_status ?? record.review_status;
  if (rev === 'disputed' || rev === 'rejected') return false;
  if (record.independent_review_status === 'disputed' || record.independent_review_status === 'rejected') {
    return false;
  }
  if (record.expires_at) {
    const exp = Date.parse(record.expires_at);
    if (!Number.isFinite(exp) || exp <= currentMs) return false;
  }
  return true;
}

export function loadKriticManifest(): KriticLibraryManifest | null {
  if (overrideState.simulateMissing) return null;
  if (overrideState.simulateCorrupt) return null;
  if (cachedManifest) return cachedManifest;
  try {
    const manifestPath = path.join(resolveBaseDir(), 'manifest.json');
    if (!fs.existsSync(manifestPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as KriticLibraryManifest;
    if (!parsed || typeof parsed.library_version !== 'string' || !parsed.modules || typeof parsed.modules !== 'object') {
      return null;
    }
    cachedManifest = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function loadKriticIntents(): KriticAcademicIntent[] {
  if (overrideState.simulateMissing || overrideState.simulateCorrupt) return [];
  if (cachedIntents) return cachedIntents;
  try {
    const intentsPath = path.join(resolveBaseDir(), 'intents.json');
    if (!fs.existsSync(intentsPath)) return [];
    const parsed = JSON.parse(fs.readFileSync(intentsPath, 'utf8')) as KriticAcademicIntent[];
    if (!Array.isArray(parsed)) return [];
    cachedIntents = parsed.filter((i) => i && i.active === true && typeof i.id === 'string');
    return cachedIntents;
  } catch {
    return [];
  }
}

export function loadKriticModulePartition(moduleCode: string): KriticModulePartition | null {
  if (overrideState.simulateMissing || overrideState.simulateCorrupt) return null;
  const key = moduleCode.toUpperCase().trim();
  if (!/^[A-Z0-9_]{2,32}$/.test(key)) return null;

  const existing = partitionLru.get(key);
  if (existing) {
    // Refresh LRU position
    partitionLru.delete(key);
    partitionLru.set(key, existing);
    return existing;
  }

  const manifest = loadKriticManifest();
  const entry = manifest?.modules[key];
  if (!entry || typeof entry.file !== 'string' || entry.file.includes('..')) return null;

  try {
    const fullPath = path.join(resolveBaseDir(), entry.file);
    if (!fs.existsSync(fullPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as KriticModulePartition;
    if (
      !parsed ||
      parsed.module_code !== key ||
      !Array.isArray(parsed.findings) ||
      !Array.isArray(parsed.responses)
    ) {
      return null;
    }

    if (partitionLru.size >= MAX_CACHED_PARTITIONS) {
      const oldestKey = partitionLru.keys().next().value;
      if (oldestKey) partitionLru.delete(oldestKey);
    }
    partitionLru.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function getPublishedModuleResponses(
  moduleCode: string,
  currentMs = nowMs(),
): KriticCuratedResponse[] {
  const part = loadKriticModulePartition(moduleCode);
  if (!part) return [];
  const eligibleFindings = new Set(
    part.findings.filter((finding) => isRecordPublishable(finding, currentMs)).map((finding) => finding.id),
  );
  return part.responses.filter((response) =>
    isRecordPublishable(response, currentMs) &&
    response.finding_ids?.length > 0 &&
    response.finding_ids.every((id) => eligibleFindings.has(id)),
  );
}

export function getPublishedModuleFindings(
  moduleCode: string,
  currentMs = nowMs(),
): KriticResearchFinding[] {
  const part = loadKriticModulePartition(moduleCode);
  if (!part) return [];
  return part.findings.filter((f) => isRecordPublishable(f, currentMs));
}

export function getKriticCacheStats() {
  return {
    manifestLoaded: Boolean(cachedManifest),
    libraryVersion: cachedManifest?.library_version ?? null,
    intentsLoaded: cachedIntents?.length ?? 0,
    cachedPartitions: Array.from(partitionLru.keys()),
  };
}

function parseMode(value: string | undefined | null): KriticCuratedRuntimeMode | null {
  if (value === 'off' || value === 'allowlist' || value === 'shadow' || value === 'on') {
    return value;
  }
  return null;
}

function parseAllowlistEnv(): Set<string> {
  const ids = new Set<string>([OWNER_USER_ID]);
  const raw = process.env.KRITIC_CURATED_ALLOWLIST_IDS || '';
  for (const part of raw.split(',')) {
    const trimmed = part.trim().toLowerCase();
    if (/^[0-9a-f-]{36}$/.test(trimmed)) ids.add(trimmed);
  }
  return ids;
}

/**
 * Resolves the server-side feature switch.
 * Priority:
 *  1. Env var hard kill-switch: KRITIC_CURATED_MODE=off disables immediately without DB.
 *  2. Env var explicit mode override when DB loader isn't supplied (e.g. unit tests / preview).
 *  3. Cached Supabase kritic_runtime_config row (30s TTL) for zero-redeploy rollout/rollback.
 *  4. Safe default: 'allowlist' (only verified owner / test allowlist).
 */
export async function resolveKriticRuntimeSwitch(
  fetchDbConfig?: () => Promise<{
    curated_mode?: string;
    active_library_version?: string;
    allowlisted_user_ids?: string[];
  } | null>,
): Promise<KriticRuntimeSwitchState> {
  const envMode = parseMode(process.env.KRITIC_CURATED_MODE);
  const envAllowlist = parseAllowlistEnv();

  // Immediate zero-dependency rollback kill switch
  if (envMode === 'off') {
    return {
      mode: 'off',
      activeLibraryVersion: loadKriticManifest()?.library_version ?? '2026-12-05.1',
      allowlistedUserIds: envAllowlist,
      source: 'env_kill_switch',
    };
  }

  const current = nowMs();
  if (runtimeConfigCache && runtimeConfigCache.expiresAt > current) {
    return runtimeConfigCache.state;
  }

  if (fetchDbConfig) {
    try {
      const dbCfg = await fetchDbConfig();
      const dbMode = parseMode(dbCfg?.curated_mode);
      if (dbMode) {
        const mergedAllowlist = new Set<string>(envAllowlist);
        for (const id of dbCfg?.allowlisted_user_ids || []) {
          if (typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)) {
            mergedAllowlist.add(id.toLowerCase());
          }
        }
        // Env explicit mode ('shadow' or 'allowlist' or 'on') only overrides if DB isn't 'off'
        const effectiveMode = dbMode === 'off' ? 'off' : envMode ?? dbMode;
        const state: KriticRuntimeSwitchState = {
          mode: effectiveMode,
          activeLibraryVersion: dbCfg?.active_library_version || loadKriticManifest()?.library_version || '2026-12-05.1',
          allowlistedUserIds: mergedAllowlist,
          source: 'database',
        };
        runtimeConfigCache = { state, expiresAt: current + RUNTIME_CONFIG_TTL_MS };
        return state;
      }
    } catch {
      // Fall through cleanly to safe env default
    }
  }

  return {
    mode: envMode ?? 'allowlist',
    activeLibraryVersion: loadKriticManifest()?.library_version ?? '2026-12-05.1',
    allowlistedUserIds: envAllowlist,
    source: 'env_default',
  };
}

export function isUserEligibleForCuratedMode(
  switchState: KriticRuntimeSwitchState,
  userId: string,
): { deliverDirect: boolean; shadowOnly: boolean; reason: string } {
  if (switchState.mode === 'off') {
    return { deliverDirect: false, shadowOnly: false, reason: 'feature_switch_off' };
  }
  if (switchState.mode === 'shadow') {
    return { deliverDirect: false, shadowOnly: true, reason: 'feature_switch_shadow' };
  }
  if (switchState.mode === 'allowlist') {
    const allowed = switchState.allowlistedUserIds.has(userId.toLowerCase());
    return {
      deliverDirect: allowed,
      shadowOnly: !allowed,
      reason: allowed ? 'allowlist_approved' : 'not_in_allowlist',
    };
  }
  return { deliverDirect: true, shadowOnly: false, reason: 'production_enabled' };
}

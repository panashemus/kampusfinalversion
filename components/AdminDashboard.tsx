'use client';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';
import PublicReviewQueue from './PublicReviewQueue';
import CirklesAdminPanel from './CirklesAdminPanel';
import ExpansionAdmin from './ExpansionAdmin';
import BrandMark from './BrandMark';

type KriticTelemetrySummary = {
  config?: {
    curated_mode: 'off' | 'allowlist' | 'shadow' | 'on';
    active_library_version: string;
    allowlist_count: number;
    updated_at: string;
  };
  last_24h_paths?: Array<{
    routing_path: string;
    events: number;
    provider_attempts_avoided: number;
    fallbacks: number;
  }>;
  last_7d_modules?: Array<{
    module_code: string;
    events: number;
    curated_hits: number;
  }>;
  curated_retrieval_p95_ms?: number;
  provider_attempts_avoided_24h?: number;
  variant_repeat_rate_7d?: number;
  research_queue?: Array<{
    id: string;
    module_code: string;
    intent_category: string;
    gap_reason: string;
    occurrence_count: number;
    priority_score: number;
  }>;
};

export default function AdminDashboard({ onClose, adminProfile }: { onClose: () => void; adminProfile: Profile | null }) {
  const [pending, setPending] = useState<{ id: string; status: string; created_at: string }[]>([]);
  const [usage,setUsage] = useState<{model_name:string;source_feature:string;attempts:number}[] | null>(null);
  const [intelSummary, setIntelSummary] = useState<KriticTelemetrySummary | null>(null);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!adminProfile?.is_admin) return;
    let active = true;
    void supabase.rpc('academic_attempt_summary').then(({data,error})=>{
      if(active) setUsage(error ? null : data);
    });
    void supabase.rpc('kritic_intelligence_telemetry_summary').then(({ data, error }) => {
      if (active) setIntelSummary(error ? null : (data as KriticTelemetrySummary));
    });
    (async () => {
      const { data, error } = await supabase.from('escrow_transactions').select('id,status,created_at').order('created_at', { ascending: false }).limit(100);
      if (!active) return;
      if (error) setNotice('Historical escrow records could not be loaded. Review them securely in Supabase.');
      else setPending((data || []) as { id: string; status: string; created_at: string }[]);
    })();
    return () => { active = false; };
  }, [adminProfile?.is_admin]);

  const handleSetCuratedMode = async (nextMode: 'off' | 'allowlist' | 'shadow' | 'on') => {
    setSwitchingMode(true);
    try {
      const { data, error } = await supabase.rpc('kritic_set_runtime_mode', { p_mode: nextMode });
      if (!error && data === true) {
        const refreshed = await supabase.rpc('kritic_intelligence_telemetry_summary');
        if (!refreshed.error && refreshed.data) {
          setIntelSummary(refreshed.data as KriticTelemetrySummary);
        }
      }
    } finally {
      setSwitchingMode(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[8000] bg-black/80 grid place-items-center p-4">
      <section className="w-full max-w-5xl bg-surface border border-gray-800 rounded-2xl p-6 max-h-[85vh] overflow-y-auto text-white">
        <div className="flex items-center justify-between gap-4"><h2 className="font-bold flex flex-wrap items-center gap-2"><BrandMark size="sm"/> <span className="text-sage text-sm">Administration</span></h2><button aria-label="Close" onClick={onClose}><X/></button></div>
        {!adminProfile?.is_admin ? <p className="text-pine mt-5">Access denied.</p> : <>
          <CirklesAdminPanel/>
          <ExpansionAdmin/>
          <details className="mt-5"><summary className="cursor-pointer font-bold">Academic AI usage &amp; Precomputed Intelligence</summary>
            <p className="text-xs text-sage mt-2">Generation attempts in the last 24 hours, including retries.</p>
            {usage?.map(row=><p key={row.model_name+row.source_feature} className="text-sm">{row.source_feature} · {row.model_name} · {row.attempts}</p>)}
            {!usage?.length && <p className="text-sm text-sage">{usage?'No attempts recorded.':'Usage unavailable.'}</p>}
            {intelSummary?.config && (
              <div className="mt-4 pt-3 border-t border-gray-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-pine">
                      Kritic Intelligence Mode: {intelSummary.config.curated_mode.toUpperCase()} · v{intelSummary.config.active_library_version}
                    </p>
                    <p className="text-xs text-sage">
                      24h provider calls avoided: {intelSummary.provider_attempts_avoided_24h ?? 0} · 7d p95 retrieval: {intelSummary.curated_retrieval_p95_ms ?? 0} ms · Repeat rate: {Math.round((intelSummary.variant_repeat_rate_7d ?? 0) * 100)}%
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['off', 'allowlist', 'shadow', 'on'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={switchingMode || intelSummary.config?.curated_mode === m}
                        onClick={() => handleSetCuratedMode(m)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                          intelSummary.config?.curated_mode === m
                            ? 'bg-pine text-black border-pine'
                            : 'bg-ink text-sage border-gray-700 hover:text-white'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                {!!intelSummary.last_24h_paths?.length && (
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-white">24h Routing Paths (aggregate, privacy-safe)</p>
                    {intelSummary.last_24h_paths.map((p) => (
                      <p key={p.routing_path} className="text-sage">
                        {p.routing_path}: {p.events} events · {p.provider_attempts_avoided} avoided · {p.fallbacks} fallbacks
                      </p>
                    ))}
                  </div>
                )}
                {!!intelSummary.last_7d_modules?.length && (
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-white">7d Module Coverage</p>
                    <p className="text-sage">
                      {intelSummary.last_7d_modules.map((m) => `${m.module_code} (${m.curated_hits}/${m.events})`).join(' · ')}
                    </p>
                  </div>
                )}
                {!!intelSummary.research_queue?.length && (
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-white">Research Priority Queue</p>
                    {intelSummary.research_queue.map((q) => (
                      <p key={q.id} className="text-sage">
                        [{q.priority_score}] {q.module_code} · {q.gap_reason} ({q.occurrence_count}x)
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </details>
          <p className="text-sage text-sm mt-4">Kampus is free. New charges, escrow checkouts, paid entitlements, and manual payment approval controls are disabled.</p>
          <PublicReviewQueue />
          <h3 className="font-semibold mt-6">Historical escrow records (read only)</h3>
          <p className="text-sage text-xs mt-2">Do not assume a payment was received based on its stored status. Reconcile outstanding obligations with actual financial records outside this interface.</p>
          {notice && <p className="text-pine text-sm mt-3">{notice}</p>}
          <div className="mt-4 space-y-2">{pending.map(t => <div key={t.id} className="border border-gray-700 rounded-xl p-3 text-xs"><span className="text-sage">Reference {t.id.slice(0,8)}</span><span className="float-right">{t.status}</span></div>)}</div>
          {!pending.length && !notice && <p className="text-sage text-sm mt-3">No records returned.</p>}
        </>}
      </section>
    </div>
  );
}

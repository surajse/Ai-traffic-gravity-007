'use client';

import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AI_BOT_REGISTRY } from '@/lib/bot-registry';
import { useGravity } from '@/lib/store';
import type { BotAction, PolicyPresetId } from '@/lib/types';

export interface LoadedDomainPolicy {
  hostname: string;
  preset: PolicyPresetId;
  bots: Record<string, BotAction>;
}

interface PolicySyncPanelProps {
  policyPreset: PolicyPresetId;
  botOverrides: Record<string, BotAction>;
  onPolicyLoaded?: (payload: LoadedDomainPolicy) => void;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_PRESETS = new Set<string>(['visibility', 'protect_training', 'monetize_402']);
const VALID_ACTIONS = new Set<string>(['allow', 'markdown', 'rate_limit', 'charge_402', 'block']);
const KNOWN_BOT_IDS = new Set<string>(AI_BOT_REGISTRY.map((bot) => bot.id));

function isPolicyPresetId(value: unknown): value is PolicyPresetId {
  return typeof value === 'string' && VALID_PRESETS.has(value);
}

function isBotAction(value: unknown): value is BotAction {
  return typeof value === 'string' && VALID_ACTIONS.has(value);
}

function extractValidatedBots(rawBots: unknown): Record<string, BotAction> {
  const result: Record<string, BotAction> = {};
  if (!rawBots || typeof rawBots !== 'object' || Array.isArray(rawBots)) {
    return result;
  }
  for (const [botId, action] of Object.entries(rawBots)) {
    if (KNOWN_BOT_IDS.has(botId) && isBotAction(action)) {
      result[botId] = action;
    }
  }
  return result;
}

export function PolicySyncPanel({
  policyPreset,
  botOverrides,
  onPolicyLoaded,
}: PolicySyncPanelProps) {
  const { liveSession, setLiveSession } = useGravity();
  const orgId = liveSession.orgId;
  const domainId = liveSession.domainId;
  const bearerToken = liveSession.bearerToken;
  const setOrgId = (next: string) => setLiveSession({ orgId: next });
  const setDomainId = (next: string) => setLiveSession({ domainId: next });
  const setBearerToken = (next: string) => setLiveSession({ bearerToken: next });
  const [saving, setSaving] = useState(false);
  const [loadingPolicy, setLoadingPolicy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const overrideCount = Object.keys(botOverrides).length;
  const busy = saving || loadingPolicy;

  const validateInputs = (actionLabel: string) => {
    const cleanOrgId = orgId.trim();
    const cleanDomainId = domainId.trim();
    const cleanToken = bearerToken.trim();

    if (!UUID_REGEX.test(cleanOrgId)) {
      setError(`Enter a valid organization UUID before ${actionLabel}.`);
      return null;
    }
    if (!UUID_REGEX.test(cleanDomainId)) {
      setError(`Enter a valid domain UUID before ${actionLabel}.`);
      return null;
    }
    if (!cleanToken) {
      setError('Enter a Bearer token (kept in memory only) to authenticate this request.');
      return null;
    }
    return { cleanOrgId, cleanDomainId, cleanToken };
  };

  const handleLoad = async () => {
    setError(null);
    setStatusMessage(null);

    const validated = validateInputs('loading policy');
    if (!validated) return;

    setLoadingPolicy(true);
    try {
      const params = new URLSearchParams({ orgId: validated.cleanOrgId });
      const response = await fetch(`/api/domains?${params.toString()}`, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${validated.cleanToken}`,
        },
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        domains?: Array<{
          id?: unknown;
          hostname?: unknown;
          policy?: { preset?: unknown; bots?: unknown } | null;
        }>;
      };

      if (!response.ok) {
        setError(data.error ?? `Policy load failed with HTTP ${response.status}.`);
        return;
      }

      if (!Array.isArray(data.domains)) {
        setError('Domain list response was missing required domains array.');
        return;
      }

      const match = data.domains.find(
        (item) =>
          typeof item.id === 'string' &&
          item.id.toLowerCase() === validated.cleanDomainId.toLowerCase()
      );
      if (!match) {
        setError('Domain UUID was not found in this organization.');
        return;
      }

      const loadedPreset = match.policy?.preset;
      if (!isPolicyPresetId(loadedPreset)) {
        setError('Loaded domain policy is missing a valid preset value.');
        return;
      }

      const loadedBots = extractValidatedBots(match.policy?.bots);
      const hostname = typeof match.hostname === 'string' ? match.hostname : validated.cleanDomainId;

      onPolicyLoaded?.({
        hostname,
        preset: loadedPreset,
        bots: loadedBots,
      });

      const loadedCount = Object.keys(loadedBots).length;
      setStatusMessage(
        `Loaded policy for ${hostname} (${loadedPreset}) with ${loadedCount} bot ${
          loadedCount === 1 ? 'override' : 'overrides'
        }.`
      );
    } catch {
      setError('Network error while contacting /api/domains.');
    } finally {
      setLoadingPolicy(false);
    }
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setStatusMessage(null);

    const validated = validateInputs('syncing policy');
    if (!validated) return;

    setSaving(true);
    try {
      const response = await fetch(`/api/domains/${encodeURIComponent(validated.cleanDomainId)}`, {
        method: 'PATCH',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${validated.cleanToken}`,
        },
        body: JSON.stringify({
          orgId: validated.cleanOrgId,
          policyPreset,
          botOverrides,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        domain?: {
          hostname?: string;
          policy?: { preset?: string; bots?: Record<string, unknown> };
        };
      };

      if (!response.ok) {
        setError(data.error ?? `Policy sync failed with HTTP ${response.status}.`);
        return;
      }

      const savedHostname = data.domain?.hostname ?? validated.cleanDomainId;
      const savedPreset = data.domain?.policy?.preset ?? policyPreset;
      const savedBotCount =
        data.domain?.policy?.bots && typeof data.domain.policy.bots === 'object'
          ? Object.keys(data.domain.policy.bots).length
          : overrideCount;

      setStatusMessage(
        `Saved policy for ${savedHostname} (${savedPreset}) with ${savedBotCount} bot ${
          savedBotCount === 1 ? 'override' : 'overrides'
        }.`
      );
    } catch {
      setError('Network error while contacting /api/domains/[id].');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = () => {
    setBearerToken('');
    setError(null);
    setStatusMessage(null);
  };

  return (
    <section
      aria-label="Live edge policy sync"
      className="min-w-0 rounded-[12px] border border-[#E5E7EB] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <CloudUpload className="h-4 w-4 shrink-0 text-[#2563EB]" strokeWidth={1.5} />
            <h2 className="text-sm font-semibold text-[#0F172A]">Sync policy to live domain</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#475569]">
            Load saved rules via <span className="font-mono text-[#0F172A]">GET /api/domains</span>{' '}
            or push the active preset (<span className="font-mono text-[#0F172A]">{policyPreset}</span>
            ) and{' '}
            <span className="font-mono tabular-nums text-[#0F172A]">{overrideCount}</span> per-bot{' '}
            {overrideCount === 1 ? 'override' : 'overrides'} via{' '}
            <span className="font-mono text-[#0F172A]">PATCH /api/domains/[id]</span>.
          </p>
        </div>
        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-2.5 py-1 text-[11px] font-medium text-[#475569]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
          <span>Token stays in memory</span>
        </span>
      </div>

      <form onSubmit={handleSave} className="mt-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="min-w-0">
            <label
              htmlFor="policy-sync-org-id"
              className="mb-1.5 block text-xs font-medium text-[#0F172A]"
            >
              Organization UUID
            </label>
            <input
              id="policy-sync-org-id"
              type="text"
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              placeholder="00000000-0000-4000-8000-000000000001"
              autoComplete="off"
              spellCheck={false}
              className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor="policy-sync-domain-id"
              className="mb-1.5 block text-xs font-medium text-[#0F172A]"
            >
              Domain UUID
            </label>
            <input
              id="policy-sync-domain-id"
              type="text"
              value={domainId}
              onChange={(e) => setDomainId(e.target.value)}
              placeholder="00000000-0000-4000-8000-000000000002"
              autoComplete="off"
              spellCheck={false}
              className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor="policy-sync-token"
              className="mb-1.5 block text-xs font-medium text-[#0F172A]"
            >
              Bearer token (admin secret or user JWT)
            </label>
            <input
              id="policy-sync-token"
              type="password"
              value={bearerToken}
              onChange={(e) => setBearerToken(e.target.value)}
              placeholder="Kept in transient memory only"
              autoComplete="off"
              spellCheck={false}
              className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleLoad}
            className="inline-flex items-center justify-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFB] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <CloudDownload className="h-3.5 w-3.5 text-[#2563EB]" strokeWidth={1.5} />
            <span>{loadingPolicy ? 'Loading...' : 'Load Live Policy'}</span>
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <CloudUpload className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>{saving ? 'Saving...' : 'Save Policy to Live Domain'}</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center justify-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#475569] transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFB] hover:text-[#0F172A]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Clear</span>
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#B91C1C]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs text-[#065F46]"
        >
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
          <span className="min-w-0 break-words">{statusMessage}</span>
        </div>
      )}
    </section>
  );
}

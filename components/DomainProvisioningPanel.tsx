'use client';

import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Globe,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useGravity } from '@/lib/store';

type PolicyPreset = 'visibility' | 'protect_training' | 'monetize_402';

interface DomainSummary {
  id: string;
  orgId: string;
  hostname: string;
  ingestKeyPrefix: string;
  verifiedAt: string | null;
  latestGravityScore: number | null;
  policy: Record<string, unknown>;
  createdAt: string;
}

interface EdgeSyncStatus {
  status: 'synced' | 'skipped' | 'failed';
  reason?: string;
}

interface OneTimeKeyReveal {
  hostname: string;
  value: string;
  notice: string;
  edgeSync?: EdgeSyncStatus;
  oldKeyRevoked?: EdgeSyncStatus;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PRESET_LABELS: Record<PolicyPreset, string> = {
  visibility: 'Visibility (allow AI search)',
  protect_training: 'Protect training crawlers',
  monetize_402: 'Monetize (HTTP 402)',
};

function readPolicyPreset(policy: Record<string, unknown>): string {
  const preset = policy.preset;
  if (typeof preset === 'string' && preset in PRESET_LABELS) {
    return preset;
  }
  return 'visibility';
}

export function DomainProvisioningPanel() {
  const { liveSession, setLiveSession } = useGravity();
  const orgId = liveSession.orgId;
  const bearerToken = liveSession.bearerToken;
  const setOrgId = (next: string) => setLiveSession({ orgId: next });
  const setBearerToken = (next: string) => setLiveSession({ bearerToken: next });
  const [hostname, setHostname] = useState('');
  const [policyPreset, setPolicyPreset] = useState<PolicyPreset>('visibility');
  const [domains, setDomains] = useState<DomainSummary[]>([]);
  const [hasLoadedList, setHasLoadedList] = useState(false);
  const [oneTimeKey, setOneTimeKey] = useState<OneTimeKeyReveal | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [rotatingDomainId, setRotatingDomainId] = useState<string | null>(null);
  const [confirmDeleteDomainId, setConfirmDeleteDomainId] = useState<string | null>(null);
  const [deletingDomainId, setDeletingDomainId] = useState<string | null>(null);
  const [updatingPolicyDomainId, setUpdatingPolicyDomainId] = useState<string | null>(null);
  const [deletionNotice, setDeletionNotice] = useState<{
    hostname: string;
    edgeKeyRevoked: EdgeSyncStatus;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const validateAuthAndOrg = (): { cleanOrgId: string; cleanToken: string } | null => {
    const cleanOrgId = orgId.trim();
    const cleanToken = bearerToken.trim();

    if (!UUID_REGEX.test(cleanOrgId)) {
      setError('Enter a valid organization UUID before contacting /api/domains.');
      return null;
    }
    if (!cleanToken) {
      setError('Enter a Bearer token (kept in memory only) to authenticate this request.');
      return null;
    }
    return { cleanOrgId, cleanToken };
  };

  const handleLoadDomains = async () => {
    setError(null);
    setStatusMessage(null);
    const validated = validateAuthAndOrg();
    if (!validated) {
      return;
    }

    setLoadingList(true);
    try {
      const response = await fetch(
        `/api/domains?orgId=${encodeURIComponent(validated.cleanOrgId)}`,
        {
          method: 'GET',
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${validated.cleanToken}`,
          },
        }
      );

      const data = (await response.json().catch(() => ({}))) as {
        domains?: DomainSummary[];
        error?: string;
      };

      if (!response.ok) {
        setError(data.error ?? `Request failed with HTTP ${response.status}.`);
        return;
      }

      const rows = Array.isArray(data.domains) ? data.domains : [];
      setDomains(rows);
      setHasLoadedList(true);
      const discovered = rows.map((row) => ({ id: row.id, hostname: row.hostname }));
      const matchesActive = rows.some(
        (row) => row.id.toLowerCase() === liveSession.domainId.trim().toLowerCase()
      );
      setLiveSession({
        discoveredDomains: discovered,
        ...(matchesActive ? {} : { domainId: rows[0]?.id ?? '' }),
      });
      setStatusMessage(
        rows.length === 0
          ? 'No domains registered for this organization yet.'
          : `Loaded ${rows.length} registered ${rows.length === 1 ? 'domain' : 'domains'}.`
      );
    } catch {
      setError('Network error while loading domains from /api/domains.');
    } finally {
      setLoadingList(false);
    }
  };

  const handleRegisterDomain = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setStatusMessage(null);

    const validated = validateAuthAndOrg();
    if (!validated) {
      return;
    }

    const cleanHost = hostname.trim();
    if (!cleanHost) {
      setError('Enter a public domain name (for example, example.com).');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/domains', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${validated.cleanToken}`,
        },
        body: JSON.stringify({
          orgId: validated.cleanOrgId,
          hostname: cleanHost,
          policyPreset,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        domain?: DomainSummary;
        ingestKey?: string;
        notice?: string;
        edgeSync?: EdgeSyncStatus;
        error?: string;
      };

      if (!response.ok) {
        setError(data.error ?? `Domain registration failed with HTTP ${response.status}.`);
        return;
      }

      if (data.domain) {
        const created = data.domain;
        const nextRows = [created, ...domains.filter((item) => item.id !== created.id)];
        setDomains(nextRows);
        setHasLoadedList(true);
        setLiveSession({
          domainId: created.id,
          discoveredDomains: nextRows.map((row) => ({ id: row.id, hostname: row.hostname })),
        });
      }

      if (data.ingestKey && data.domain) {
        setCopiedKey(false);
        setOneTimeKey({
          hostname: data.domain.hostname,
          value: data.ingestKey,
          notice:
            data.notice ??
            'Copy this ingest key now. Only its SHA-256 hash is stored and it cannot be shown again.',
          edgeSync: data.edgeSync,
        });
      }

      setHostname('');
      setStatusMessage(
        data.domain
          ? `Registered ${data.domain.hostname} successfully.`
          : 'Domain registered successfully.'
      );
    } catch {
      setError('Network error while registering domain via /api/domains.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyKey = async () => {
    if (!oneTimeKey) {
      return;
    }
    try {
      await navigator.clipboard.writeText(oneTimeKey.value);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      setCopiedKey(false);
    }
  };

  const handleRotateKey = async (target: DomainSummary) => {
    setError(null);
    setStatusMessage(null);

    const validated = validateAuthAndOrg();
    if (!validated) {
      return;
    }

    setRotatingDomainId(target.id);
    try {
      const response = await fetch(
        `/api/domains/${encodeURIComponent(target.id)}/rotate-key`,
        {
          method: 'POST',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${validated.cleanToken}`,
          },
          body: JSON.stringify({
            orgId: validated.cleanOrgId,
          }),
        }
      );

      const data = (await response.json().catch(() => ({}))) as {
        domain?: DomainSummary;
        ingestKey?: string;
        notice?: string;
        edgeSync?: EdgeSyncStatus;
        oldKeyRevoked?: EdgeSyncStatus;
        error?: string;
      };

      if (!response.ok) {
        setError(data.error ?? `Key rotation failed with HTTP ${response.status}.`);
        return;
      }

      if (data.domain) {
        const updated = data.domain;
        setDomains((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      }

      if (data.ingestKey && data.domain) {
        setCopiedKey(false);
        setOneTimeKey({
          hostname: data.domain.hostname,
          value: data.ingestKey,
          notice:
            data.notice ??
            'Key rotated. Copy this new ingest key now. Only its SHA-256 hash is stored and it cannot be shown again.',
          edgeSync: data.edgeSync,
          oldKeyRevoked: data.oldKeyRevoked,
        });
      }

      setStatusMessage(`Rotated ingest key for ${target.hostname}.`);
    } catch {
      setError('Network error while rotating domain key.');
    } finally {
      setRotatingDomainId(null);
    }
  };

  const handleDeleteDomain = async (target: DomainSummary) => {
    setError(null);
    setStatusMessage(null);
    setDeletionNotice(null);

    const validated = validateAuthAndOrg();
    if (!validated) {
      return;
    }

    setDeletingDomainId(target.id);
    try {
      const response = await fetch(
        `/api/domains/${encodeURIComponent(target.id)}?orgId=${encodeURIComponent(validated.cleanOrgId)}`,
        {
          method: 'DELETE',
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${validated.cleanToken}`,
          },
        }
      );

      const data = (await response.json().catch(() => ({}))) as {
        deleted?: boolean;
        hostname?: string;
        edgeKeyRevoked?: EdgeSyncStatus;
        error?: string;
      };

      if (!response.ok) {
        setError(data.error ?? `Domain deletion failed with HTTP ${response.status}.`);
        return;
      }

      const remaining = domains.filter((item) => item.id !== target.id);
      setDomains(remaining);
      const activeWasRemoved =
        liveSession.domainId.trim().toLowerCase() === target.id.toLowerCase();
      setLiveSession({
        discoveredDomains: remaining.map((row) => ({ id: row.id, hostname: row.hostname })),
        ...(activeWasRemoved ? { domainId: remaining[0]?.id ?? '' } : {}),
      });
      setConfirmDeleteDomainId(null);
      if (oneTimeKey && oneTimeKey.hostname === target.hostname) {
        setCopiedKey(false);
        setOneTimeKey(null);
      }

      const revokedStatus: EdgeSyncStatus = data.edgeKeyRevoked ?? { status: 'skipped' };
      setDeletionNotice({
        hostname: data.hostname ?? target.hostname,
        edgeKeyRevoked: revokedStatus,
      });
      setStatusMessage(`Removed ${data.hostname ?? target.hostname} from this organization.`);
    } catch {
      setError('Network error while deleting domain via /api/domains.');
    } finally {
      setDeletingDomainId(null);
    }
  };

  const handleUpdatePolicy = async (target: DomainSummary, nextPreset: PolicyPreset) => {
    setError(null);
    setStatusMessage(null);

    const previousPreset = readPolicyPreset(target.policy) as PolicyPreset;
    if (previousPreset === nextPreset) {
      return;
    }

    const validated = validateAuthAndOrg();
    if (!validated) {
      return;
    }

    const previousPolicy = target.policy;
    setUpdatingPolicyDomainId(target.id);
    setDomains((prev) =>
      prev.map((item) =>
        item.id === target.id
          ? { ...item, policy: { ...item.policy, preset: nextPreset } }
          : item
      )
    );

    try {
      const response = await fetch(`/api/domains/${encodeURIComponent(target.id)}`, {
        method: 'PATCH',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${validated.cleanToken}`,
        },
        body: JSON.stringify({
          orgId: validated.cleanOrgId,
          policyPreset: nextPreset,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        domain?: DomainSummary;
        error?: string;
      };

      if (!response.ok) {
        setDomains((prev) =>
          prev.map((item) =>
            item.id === target.id ? { ...item, policy: previousPolicy } : item
          )
        );
        setError(data.error ?? `Policy update failed with HTTP ${response.status}.`);
        return;
      }

      if (data.domain) {
        const updated = data.domain;
        setDomains((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      }
      setStatusMessage(`Updated default policy for ${target.hostname} to ${nextPreset}.`);
    } catch {
      setDomains((prev) =>
        prev.map((item) =>
          item.id === target.id ? { ...item, policy: previousPolicy } : item
        )
      );
      setError('Network error while updating domain policy via /api/domains.');
    } finally {
      setUpdatingPolicyDomainId(null);
    }
  };

  const handleDismissKey = () => {
    setCopiedKey(false);
    setOneTimeKey(null);
  };

  return (
    <section
      aria-label="Live domain registration and API key issuance"
      className="min-w-0 rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-[#2563EB]" strokeWidth={1.5} />
            <h2 className="text-sm font-semibold tracking-[-0.015em] text-[#0F172A]">
              Live domain registration
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Connect to <span className="font-mono">/api/domains</span> to register a hostname and
            mint a one-time <span className="font-mono">atg_live_</span> ingest key. Only the
            SHA-256 hash is stored on the server.
          </p>
        </div>

        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-[#F4F5F7] px-2.5 py-1 text-[11px] font-medium text-[#475569]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
          Token stays in memory
        </span>
      </div>

      <form onSubmit={handleRegisterDomain} className="mt-5 grid min-w-0 gap-4 md:grid-cols-2">
        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium text-[#0F172A]">Organization UUID</span>
          <input
            type="text"
            name="orgId"
            value={orgId}
            onChange={(e) => setOrgId(e.target.value)}
            placeholder="11111111-1111-4111-8111-111111111111"
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </label>

        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium text-[#0F172A]">
            Bearer token (admin secret or user JWT)
          </span>
          <input
            type="password"
            name="bearerToken"
            value={bearerToken}
            onChange={(e) => setBearerToken(e.target.value)}
            placeholder="Never saved to browser storage"
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </label>

        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium text-[#0F172A]">Public hostname</span>
          <input
            type="text"
            name="hostname"
            value={hostname}
            onChange={(e) => setHostname(e.target.value)}
            placeholder="example.com"
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </label>

        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium text-[#0F172A]">Default edge policy</span>
          <select
            name="policyPreset"
            value={policyPreset}
            onChange={(e) => setPolicyPreset(e.target.value as PolicyPreset)}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          >
            {(Object.keys(PRESET_LABELS) as PolicyPreset[]).map((preset) => (
              <option key={preset} value={preset}>
                {PRESET_LABELS[preset]}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap items-center gap-2 md:col-span-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-1 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>{submitting ? 'Registering...' : 'Register Domain'}</span>
          </button>

          <button
            type="button"
            onClick={handleLoadDomains}
            disabled={loadingList}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#475569] ${loadingList ? 'animate-spin' : ''}`}
              strokeWidth={1.5}
            />
            <span>{loadingList ? 'Loading...' : 'Load Domains'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" strokeWidth={1.5} />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      {statusMessage && !error && (
        <p className="mt-4 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] px-3.5 py-2 text-xs text-[#475569]">
          {statusMessage}
        </p>
      )}

      {deletionNotice && !error && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-3.5 py-2.5 text-xs ${
            deletionNotice.edgeKeyRevoked.status === 'synced'
              ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
              : deletionNotice.edgeKeyRevoked.status === 'failed'
                ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
                : 'border-[#E5E7EB] bg-[#F4F5F7] text-[#475569]'
          }`}
        >
          <div className="min-w-0 flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold uppercase tracking-wide">
              Edge KV key revocation ({deletionNotice.hostname}):{' '}
              {deletionNotice.edgeKeyRevoked.status}
            </span>
            {deletionNotice.edgeKeyRevoked.reason && (
              <span className="min-w-0 break-words">{deletionNotice.edgeKeyRevoked.reason}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setDeletionNotice(null)}
            aria-label="Dismiss removal notice"
            className="inline-flex shrink-0 items-center rounded-[4px] p-0.5 text-current opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {oneTimeKey && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 min-w-0 rounded-[8px] border border-[#FDE68A] bg-[#FFFBEB] p-4"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#92400E]">
                <KeyRound className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                <span>One-time ingest key for {oneTimeKey.hostname}</span>
              </div>
              <p className="mt-1 text-xs text-[#78350F]">{oneTimeKey.notice}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleCopyKey}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#FCD34D] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#FEF3C7]"
              >
                {copiedKey ? (
                  <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#475569]" strokeWidth={1.5} />
                )}
                <span>{copiedKey ? 'Copied' : 'Copy key'}</span>
              </button>
              <button
                type="button"
                onClick={handleDismissKey}
                className="inline-flex items-center gap-1 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#FAFAFB] hover:text-[#0F172A]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Dismiss</span>
              </button>
            </div>
          </div>

          <code className="mt-3 block w-full max-w-full overflow-x-auto whitespace-nowrap rounded-[6px] border border-[#FDE68A] bg-white px-3 py-2 font-mono text-xs text-[#0F172A]">
            {oneTimeKey.value}
          </code>

          {oneTimeKey.edgeSync && (
            <div
              className={`mt-3 flex flex-wrap items-center gap-2 rounded-[6px] border px-3 py-2 text-xs ${
                oneTimeKey.edgeSync.status === 'synced'
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                  : oneTimeKey.edgeSync.status === 'failed'
                    ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
                    : 'border-[#E5E7EB] bg-[#F4F5F7] text-[#475569]'
              }`}
            >
              <span className="font-mono font-semibold uppercase tracking-wide">
                Edge KV: {oneTimeKey.edgeSync.status}
              </span>
              {oneTimeKey.edgeSync.reason && (
                <span className="min-w-0 break-words">{oneTimeKey.edgeSync.reason}</span>
              )}
            </div>
          )}

          {oneTimeKey.oldKeyRevoked && (
            <div
              className={`mt-2 flex flex-wrap items-center gap-2 rounded-[6px] border px-3 py-2 text-xs ${
                oneTimeKey.oldKeyRevoked.status === 'synced'
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                  : oneTimeKey.oldKeyRevoked.status === 'failed'
                    ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
                    : 'border-[#E5E7EB] bg-[#F4F5F7] text-[#475569]'
              }`}
            >
              <span className="font-mono font-semibold uppercase tracking-wide">
                Old key revocation: {oneTimeKey.oldKeyRevoked.status}
              </span>
              {oneTimeKey.oldKeyRevoked.reason && (
                <span className="min-w-0 break-words">{oneTimeKey.oldKeyRevoked.reason}</span>
              )}
            </div>
          )}
        </div>
      )}

      {hasLoadedList && (
        <div className="mt-5 min-w-0 border-t border-[#E5E7EB] pt-4">
          <h3 className="text-xs font-semibold text-[#0F172A]">
            Registered domains ({domains.length})
          </h3>

          {domains.length === 0 ? (
            <p className="mt-2 text-xs text-[#64748B]">
              No domains found yet. Submit a public hostname above to mint its first ingest key.
            </p>
          ) : (
            <div className="mt-3 w-full max-w-full overflow-x-auto rounded-[8px] border border-[#E5E7EB]">
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <thead className="bg-[#FAFAFB] text-[#475569]">
                  <tr className="border-b border-[#E5E7EB]">
                    <th className="px-3 py-2 font-medium">Hostname</th>
                    <th className="px-3 py-2 font-medium">Key prefix</th>
                    <th className="px-3 py-2 font-medium">Policy</th>
                    <th className="px-3 py-2 text-right font-medium">Gravity Score</th>
                    <th className="px-3 py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] bg-white text-[#0F172A]">
                  {domains.map((item) => {
                    const isSessionActive =
                      liveSession.domainId.trim().toLowerCase() === item.id.toLowerCase();
                    return (
                    <tr key={item.id}>
                      <td className="px-3 py-2 font-mono">{item.hostname}</td>
                      <td className="px-3 py-2 font-mono text-[#475569]">
                        {item.ingestKeyPrefix}
                      </td>
                      <td className="px-3 py-2 text-[#475569]">
                        <select
                          aria-label={`Default edge policy for ${item.hostname}`}
                          value={readPolicyPreset(item.policy)}
                          disabled={
                            updatingPolicyDomainId === item.id || deletingDomainId === item.id
                          }
                          onChange={(e) =>
                            handleUpdatePolicy(item, e.target.value as PolicyPreset)
                          }
                          className="rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-2 py-1 font-mono text-[11px] text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 disabled:opacity-60"
                        >
                          <option value="visibility">visibility</option>
                          <option value="protect_training">protect_training</option>
                          <option value="monetize_402">monetize_402</option>
                        </select>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#475569]">
                        {item.latestGravityScore === null ? '—' : `${item.latestGravityScore}/100`}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setLiveSession({ domainId: item.id })}
                            disabled={isSessionActive}
                            className={`inline-flex whitespace-nowrap items-center gap-1 rounded-[6px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              isSessionActive
                                ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                                : 'border-[#E5E7EB] bg-white text-[#2563EB] hover:border-[#BFDBFE] hover:bg-[#EFF6FF]'
                            }`}
                          >
                            {isSessionActive ? 'Active' : 'Use in session'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRotateKey(item)}
                            disabled={
                              rotatingDomainId === item.id || deletingDomainId === item.id
                            }
                            className="inline-flex whitespace-nowrap items-center gap-1 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFB] disabled:opacity-60"
                          >
                            <RefreshCw
                              className={`h-3 w-3 text-[#475569] ${rotatingDomainId === item.id ? 'animate-spin' : ''}`}
                              strokeWidth={1.5}
                            />
                            <span>
                              {rotatingDomainId === item.id ? 'Rotating...' : 'Rotate key'}
                            </span>
                          </button>

                          {confirmDeleteDomainId === item.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDeleteDomain(item)}
                                disabled={deletingDomainId === item.id}
                                className="inline-flex whitespace-nowrap items-center gap-1 rounded-[6px] bg-[#DC2626] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60"
                              >
                                {deletingDomainId === item.id ? 'Removing...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDomainId(null)}
                                disabled={deletingDomainId === item.id}
                                className="inline-flex whitespace-nowrap items-center rounded-[6px] border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-medium text-[#475569] transition-colors hover:bg-[#FAFAFB] hover:text-[#0F172A] disabled:opacity-60"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDomainId(item.id)}
                              disabled={
                                deletingDomainId === item.id || rotatingDomainId === item.id
                              }
                              className="inline-flex whitespace-nowrap items-center gap-1 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475569] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#DC2626] disabled:opacity-60"
                            >
                              <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

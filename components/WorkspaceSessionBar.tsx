'use client';

import { useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Globe,
  KeyRound,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useGravity, type DiscoveredLiveDomain, type DiscoveredLiveOrg } from '@/lib/store';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isDiscoveredOrganization(value: unknown): value is DiscoveredLiveOrg {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.name === 'string' &&
    typeof obj.slug === 'string' &&
    typeof obj.role === 'string' &&
    typeof obj.plan === 'string' &&
    typeof obj.subscriptionStatus === 'string' &&
    (obj.currentPeriodEnd === null ||
      obj.currentPeriodEnd === undefined ||
      typeof obj.currentPeriodEnd === 'string') &&
    (obj.pastDueEndsAt === null ||
      obj.pastDueEndsAt === undefined ||
      typeof obj.pastDueEndsAt === 'string')
  );
}

function isDiscoveredDomain(value: unknown): value is DiscoveredLiveDomain {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return typeof obj.id === 'string' && typeof obj.hostname === 'string';
}

function formatSubscriptionStatus(status: string): string {
  return status
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function getSubscriptionStatusToneClass(status: string): string {
  switch (status.toLowerCase()) {
    case 'active':
    case 'trialing':
      return 'text-[#059669]';
    case 'past_due':
      return 'text-[#D97706]';
    case 'cancelled':
    case 'on_hold':
      return 'text-[#DC2626]';
    case 'paused':
    case 'inactive':
    default:
      return 'text-[#64748B]';
  }
}

export function WorkspaceSessionBar() {
  const { liveSession, setLiveSession, clearLiveSession } = useGravity();
  const [discoveringOrgs, setDiscoveringOrgs] = useState(false);
  const [loadingDomains, setLoadingDomains] = useState(false);
  const [discoveryMode, setDiscoveryMode] = useState<'idle' | 'user' | 'admin'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const selectedKnownOrg = liveSession.discoveredOrgs.find(
    (org) => org.id.toLowerCase() === liveSession.orgId.trim().toLowerCase()
  );
  const selectedKnownDomain = liveSession.discoveredDomains.find(
    (dom) => dom.id.toLowerCase() === liveSession.domainId.trim().toLowerCase()
  );
  const hasSessionCredentials =
    liveSession.orgId.trim().length > 0 ||
    liveSession.domainId.trim().length > 0 ||
    liveSession.bearerToken.trim().length > 0 ||
    liveSession.discoveredOrgs.length > 0 ||
    liveSession.discoveredDomains.length > 0;
  const busy = discoveringOrgs || loadingDomains;

  const handleDiscoverOrganizations = async () => {
    setError(null);
    setStatusMessage(null);

    const cleanToken = liveSession.bearerToken.trim();
    if (!cleanToken) {
      setError(
        'Enter a Bearer token (Supabase user JWT or admin token) before discovering organizations.'
      );
      return;
    }

    setDiscoveringOrgs(true);
    try {
      const response = await fetch('/api/orgs', {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${cleanToken}`,
        },
      });

      const data = (await response.json().catch(() => ({}))) as {
        mode?: unknown;
        organizations?: unknown;
        error?: string;
      };

      if (!response.ok) {
        setDiscoveryMode('idle');
        setLiveSession({ discoveredOrgs: [] });
        setError(data.error ?? `Organization discovery failed with HTTP ${response.status}.`);
        return;
      }

      if (data.mode === 'admin') {
        setDiscoveryMode('admin');
        setLiveSession({ discoveredOrgs: [] });
        setStatusMessage(
          'Admin token verified. Tenant lists are withheld in admin mode—enter a target Organization UUID manually.'
        );
        return;
      }

      if (data.mode === 'user' && Array.isArray(data.organizations)) {
        const parsed = data.organizations.filter(isDiscoveredOrganization).map((org) => ({
          id: org.id,
          name: org.name,
          slug: org.slug,
          role: org.role,
          plan: org.plan,
          subscriptionStatus: org.subscriptionStatus,
          currentPeriodEnd: org.currentPeriodEnd ?? null,
          pastDueEndsAt: org.pastDueEndsAt ?? null,
        }));
        setDiscoveryMode('user');

        if (parsed.length === 0) {
          setLiveSession({ discoveredOrgs: [], discoveredDomains: [], domainId: '' });
          setStatusMessage('Authenticated user has no organization memberships yet.');
          return;
        }

        const currentOrgMatches = parsed.some(
          (org) => org.id.toLowerCase() === liveSession.orgId.trim().toLowerCase()
        );
        setLiveSession({
          discoveredOrgs: parsed,
          ...(currentOrgMatches
            ? {}
            : { orgId: parsed[0].id, domainId: '', discoveredDomains: [] }),
        });

        setStatusMessage(
          `Connected: discovered ${parsed.length} ${parsed.length === 1 ? 'organization' : 'organizations'} in memory.`
        );
        return;
      }

      setError('Unexpected response payload returned by GET /api/orgs.');
    } catch {
      setError('Network error while contacting GET /api/orgs.');
    } finally {
      setDiscoveringOrgs(false);
    }
  };

  const handleLoadDomains = async () => {
    setError(null);
    setStatusMessage(null);

    const cleanOrgId = liveSession.orgId.trim();
    const cleanToken = liveSession.bearerToken.trim();

    if (!UUID_REGEX.test(cleanOrgId)) {
      setError('Enter or select a valid Organization UUID before loading domains.');
      return;
    }
    if (!cleanToken) {
      setError('Enter a Bearer token (kept in memory only) before loading domains.');
      return;
    }

    setLoadingDomains(true);
    try {
      const response = await fetch(`/api/domains?orgId=${encodeURIComponent(cleanOrgId)}`, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${cleanToken}`,
        },
      });

      const data = (await response.json().catch(() => ({}))) as {
        domains?: unknown;
        error?: string;
      };

      if (!response.ok) {
        setError(data.error ?? `Domain discovery failed with HTTP ${response.status}.`);
        return;
      }

      if (!Array.isArray(data.domains)) {
        setError('Unexpected response payload returned by GET /api/domains.');
        return;
      }

      const parsedDomains = data.domains
        .filter(isDiscoveredDomain)
        .map((dom) => ({ id: dom.id, hostname: dom.hostname }));

      const currentDomainMatches = parsedDomains.some(
        (dom) => dom.id.toLowerCase() === liveSession.domainId.trim().toLowerCase()
      );
      setLiveSession({
        discoveredDomains: parsedDomains,
        ...(currentDomainMatches
          ? {}
          : { domainId: parsedDomains[0]?.id ?? '' }),
      });

      setStatusMessage(
        parsedDomains.length === 0
          ? 'No domains registered for this organization yet.'
          : `Loaded ${parsedDomains.length} ${parsedDomains.length === 1 ? 'domain' : 'domains'} into memory.`
      );
    } catch {
      setError('Network error while contacting GET /api/domains.');
    } finally {
      setLoadingDomains(false);
    }
  };

  const handleDisconnect = () => {
    clearLiveSession();
    setDiscoveryMode('idle');
    setError(null);
    setStatusMessage(null);
  };

  return (
    <section
      aria-label="Live workspace session"
      className="min-w-0 rounded-[12px] border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 shrink-0 text-[#2563EB]" strokeWidth={1.5} />
            <h2 className="text-sm font-semibold tracking-[-0.015em] text-[#0F172A]">
              Live workspace session
            </h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#475569]">
            Authenticate once in React memory across <span className="font-mono">/settings</span>,{' '}
            <span className="font-mono">/policies</span>, <span className="font-mono">/traffic</span>,
            and <span className="font-mono">/dashboard</span>. Calls{' '}
            <span className="font-mono">GET /api/orgs</span> and{' '}
            <span className="font-mono">GET /api/domains</span> without saving credentials to disk.
          </p>
        </div>

        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-[#F4F5F7] px-2.5 py-1 text-[11px] font-medium text-[#475569]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
          <span>Memory-only · No storage</span>
        </span>
      </div>

      <div className="mt-4 grid min-w-0 gap-4 md:grid-cols-3">
        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium text-[#0F172A]">
            Organization UUID{' '}
            {selectedKnownOrg ? (
              <span
                className={`font-mono text-[11px] font-normal ${getSubscriptionStatusToneClass(
                  selectedKnownOrg.subscriptionStatus
                )}`}
              >
                · {selectedKnownOrg.plan} ({formatSubscriptionStatus(selectedKnownOrg.subscriptionStatus)})
              </span>
            ) : UUID_REGEX.test(liveSession.orgId.trim()) ? (
              <span className="font-mono text-[11px] font-normal text-[#2563EB]">· active</span>
            ) : null}
          </span>
          <input
            type="text"
            name="workspaceOrgId"
            value={liveSession.orgId}
            onChange={(e) => setLiveSession({ orgId: e.target.value })}
            placeholder="11111111-1111-4111-8111-111111111111"
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </label>

        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium text-[#0F172A]">
            Domain UUID{' '}
            {selectedKnownDomain ? (
              <span className="font-mono text-[11px] font-normal text-[#059669]">
                · {selectedKnownDomain.hostname}
              </span>
            ) : UUID_REGEX.test(liveSession.domainId.trim()) ? (
              <span className="font-mono text-[11px] font-normal text-[#2563EB]">· active</span>
            ) : null}
          </span>
          <input
            type="text"
            name="workspaceDomainId"
            value={liveSession.domainId}
            onChange={(e) => setLiveSession({ domainId: e.target.value })}
            placeholder="22222222-2222-4222-8222-222222222222"
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </label>

        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium text-[#0F172A]">
            Bearer token (user JWT or admin secret)
          </span>
          <input
            type="password"
            name="workspaceBearerToken"
            value={liveSession.bearerToken}
            onChange={(e) => setLiveSession({ bearerToken: e.target.value })}
            placeholder="Kept in transient memory only"
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2 md:col-span-3">
          <button
            type="button"
            onClick={handleDiscoverOrganizations}
            disabled={busy}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-1 disabled:opacity-60"
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            <span>{discoveringOrgs ? 'Checking...' : 'Discover Organizations'}</span>
          </button>

          <button
            type="button"
            onClick={handleLoadDomains}
            disabled={busy}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:opacity-60"
          >
            <Globe className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" strokeWidth={1.5} />
            <span>{loadingDomains ? 'Loading Domains...' : 'Load Domains'}</span>
          </button>

          <button
            type="button"
            onClick={handleDisconnect}
            disabled={!hasSessionCredentials && discoveryMode === 'idle' && !error && !statusMessage}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#475569] transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFB] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            <span>Disconnect</span>
          </button>
        </div>
      </div>

      {liveSession.discoveredOrgs.length > 0 && (
        <div className="mt-3 min-w-0">
          <label
            htmlFor="workspace-discovered-org"
            className="mb-1 block text-xs font-medium text-[#0F172A]"
          >
            Discovered organizations ({liveSession.discoveredOrgs.length})
          </label>
          <select
            id="workspace-discovered-org"
            value={selectedKnownOrg ? selectedKnownOrg.id : ''}
            onChange={(e) =>
              setLiveSession({ orgId: e.target.value, domainId: '', discoveredDomains: [] })
            }
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          >
            <option value="">Custom Organization UUID...</option>
            {liveSession.discoveredOrgs.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name} ({org.plan} · {formatSubscriptionStatus(org.subscriptionStatus)} ·{' '}
                {org.role}) — {org.id}
              </option>
            ))}
          </select>
        </div>
      )}

      {liveSession.discoveredDomains.length > 0 && (
        <div className="mt-3 min-w-0">
          <label
            htmlFor="workspace-discovered-domain"
            className="mb-1 block text-xs font-medium text-[#0F172A]"
          >
            Discovered domains ({liveSession.discoveredDomains.length})
          </label>
          <select
            id="workspace-discovered-domain"
            value={selectedKnownDomain ? selectedKnownDomain.id : ''}
            onChange={(e) => setLiveSession({ domainId: e.target.value })}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          >
            <option value="">Custom Domain UUID...</option>
            {liveSession.discoveredDomains.map((dom) => (
              <option key={dom.id} value={dom.id}>
                {dom.hostname} — {dom.id}
              </option>
            ))}
          </select>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" strokeWidth={1.5} />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      {statusMessage && !error && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs text-[#065F46]"
        >
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
          <span className="min-w-0 break-words">{statusMessage}</span>
        </div>
      )}
    </section>
  );
}

'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  buildPresetBotMap,
  INITIAL_BILLING_STATE,
  SAMPLE_DOMAINS,
  SAMPLE_INITIAL_AUDIT,
  SAMPLE_TELEMETRY_EVENTS,
} from './sample-data';
import { AI_BOT_REGISTRY, toStatusClass } from './bot-registry';
import type {
  BotAction,
  DomainRecord,
  GravityAuditResult,
  OrgBillingState,
  PolicyPresetId,
  RawTelemetryEvent,
} from './types';

interface StoredState {
  domains: DomainRecord[];
  activeDomainId: string;
  events: RawTelemetryEvent[];
  audits: GravityAuditResult[];
  billing: OrgBillingState;
  sampleDataActive: boolean;
}

const STORAGE_KEY = 'atg_control_plane_v1';

const DEFAULT_STATE: StoredState = {
  domains: SAMPLE_DOMAINS,
  activeDomainId: SAMPLE_DOMAINS[0].id,
  events: SAMPLE_TELEMETRY_EVENTS,
  audits: [SAMPLE_INITIAL_AUDIT],
  billing: INITIAL_BILLING_STATE,
  sampleDataActive: true,
};

export interface DiscoveredLiveOrg {
  id: string;
  name: string;
  slug: string;
  role: string;
  plan: string;
  subscriptionStatus: string;
  currentPeriodEnd: string | null;
  pastDueEndsAt: string | null;
}

export interface DiscoveredLiveDomain {
  id: string;
  hostname: string;
}

export interface LiveConsoleSession {
  orgId: string;
  domainId: string;
  bearerToken: string;
  discoveredOrgs: DiscoveredLiveOrg[];
  discoveredDomains: DiscoveredLiveDomain[];
}

const EMPTY_LIVE_SESSION: LiveConsoleSession = {
  orgId: '',
  domainId: '',
  bearerToken: '',
  discoveredOrgs: [],
  discoveredDomains: [],
};

interface GravityContextValue extends StoredState {
  activeDomain: DomainRecord;
  activeEvents: RawTelemetryEvent[];
  latestAudit: GravityAuditResult | null;
  liveSession: LiveConsoleSession;
  setLiveSession: (next: Partial<LiveConsoleSession>) => void;
  clearLiveSession: () => void;
  setActiveDomainId: (id: string) => void;
  addOrSelectDomainFromAudit: (audit: GravityAuditResult) => void;
  recordAudit: (audit: GravityAuditResult) => void;
  sendTestBotEvent: (domainId?: string) => RawTelemetryEvent;
  clearTelemetryEvents: () => void;
  restoreSampleData: () => void;
  applyPolicyPreset: (domainId: string, preset: PolicyPresetId) => void;
  updateBotAction: (domainId: string, botId: string, action: BotAction) => void;
  hydrateDomainPolicy: (
    domainId: string,
    preset: PolicyPresetId,
    bots: Record<string, BotAction>
  ) => void;
  rotateApiKey: (domainId: string) => void;
  setBillingState: (next: OrgBillingState) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
}

const GravityContext = createContext<GravityContextValue | null>(null);

export function GravityProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StoredState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [liveSession, setLiveSessionState] = useState<LiveConsoleSession>(EMPTY_LIVE_SESSION);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<StoredState>;
          if (Array.isArray(parsed.domains) && parsed.domains.length > 0) {
            setState({
              domains: parsed.domains,
              activeDomainId: parsed.activeDomainId || parsed.domains[0].id,
              events: Array.isArray(parsed.events) ? parsed.events : SAMPLE_TELEMETRY_EVENTS,
              audits: Array.isArray(parsed.audits) ? parsed.audits : [SAMPLE_INITIAL_AUDIT],
              billing: parsed.billing ?? INITIAL_BILLING_STATE,
              sampleDataActive:
                typeof parsed.sampleDataActive === 'boolean' ? parsed.sampleDataActive : true,
            });
          }
        }
      } catch {
        // Ignore corrupt localStorage and retain clean default seed state
      } finally {
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state, hydrated]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const setActiveDomainId = useCallback((id: string) => {
    setState((prev) => ({ ...prev, activeDomainId: id }));
  }, []);

  const recordAudit = useCallback((audit: GravityAuditResult) => {
    setState((prev) => {
      const nextAudits = [audit, ...prev.audits.filter((a) => a.hostname !== audit.hostname)].slice(
        0,
        20
      );
      const nextDomains = prev.domains.map((dom) =>
        dom.hostname.toLowerCase() === audit.hostname.toLowerCase()
          ? { ...dom, latestScore: audit.score }
          : dom
      );
      return { ...prev, audits: nextAudits, domains: nextDomains };
    });
  }, []);

  const addOrSelectDomainFromAudit = useCallback((audit: GravityAuditResult) => {
    setState((prev) => {
      const existing = prev.domains.find(
        (d) => d.hostname.toLowerCase() === audit.hostname.toLowerCase()
      );
      const nextAudits = [audit, ...prev.audits.filter((a) => a.hostname !== audit.hostname)].slice(
        0,
        20
      );

      if (existing) {
        return {
          ...prev,
          activeDomainId: existing.id,
          audits: nextAudits,
          domains: prev.domains.map((d) =>
            d.id === existing.id ? { ...d, latestScore: audit.score } : d
          ),
        };
      }

      const randomSuffix = Math.random().toString(16).slice(2, 6);
      const newDomain: DomainRecord = {
        id: `dom_${audit.hostname.replace(/[^a-z0-9]/gi, '_').slice(0, 14)}_${randomSuffix}`,
        hostname: audit.hostname,
        displayName: audit.hostname,
        ingestKeyPrefix: `atg_live_${randomSuffix}...${Math.random().toString(16).slice(2, 6)}`,
        verifiedAt: new Date().toISOString(),
        latestScore: audit.score,
        monthlyEventsLimit: prev.billing.plan === 'agency' ? 2500000 : prev.billing.plan === 'growth' ? 2500000 : prev.billing.plan === 'starter' ? 500000 : 50000,
        policy: {
          preset: 'visibility',
          bots: buildPresetBotMap('visibility'),
          updatedAt: new Date().toISOString(),
        },
      };

      return {
        ...prev,
        domains: [newDomain, ...prev.domains],
        activeDomainId: newDomain.id,
        audits: nextAudits,
      };
    });
  }, []);

  const sendTestBotEvent = useCallback(
    (domainId?: string) => {
      const targetDomainId = domainId ?? state.activeDomainId;
      const sampleBots = AI_BOT_REGISTRY.slice(0, 8);
      const chosen = sampleBots[Math.floor(Math.random() * sampleBots.length)];
      const samplePaths = ['/', '/pricing', '/docs/quickstart', '/llms.txt', '/blog/ai-indexing'];
      const path = samplePaths[Math.floor(Math.random() * samplePaths.length)];
      const statusPool = [200, 200, 200, 402, 403];
      const statusCode = statusPool[Math.floor(Math.random() * statusPool.length)];
      const isReferral = Math.random() > 0.72;

      const event: RawTelemetryEvent = {
        id: `evt_test_${Date.now()}_${Math.random().toString(16).slice(2, 5)}`,
        domainId: targetDomainId,
        timestamp: new Date().toISOString(),
        actorType: isReferral ? 'human_referral' : 'crawler',
        engine: chosen.engine,
        botName: isReferral ? 'ChatGPT Referral' : chosen.name,
        botVerified: true,
        verificationMethod: isReferral ? 'HTTP Referrer' : chosen.verificationMethod,
        path,
        statusCode,
        statusClass: toStatusClass(statusCode),
        latencyMs: 28 + Math.floor(Math.random() * 140),
        userAgent: chosen.sampleUserAgent,
        referrer: isReferral ? 'https://chatgpt.com/' : null,
      };

      setState((prev) => ({
        ...prev,
        events: [event, ...prev.events].slice(0, 200),
      }));

      return event;
    },
    [state.activeDomainId]
  );

  const clearTelemetryEvents = useCallback(() => {
    setState((prev) => ({ ...prev, events: [], sampleDataActive: false }));
  }, []);

  const restoreSampleData = useCallback(() => {
    setState((prev) => ({
      ...prev,
      events: SAMPLE_TELEMETRY_EVENTS,
      sampleDataActive: true,
    }));
  }, []);

  const applyPolicyPreset = useCallback((domainId: string, preset: PolicyPresetId) => {
    const bots = buildPresetBotMap(preset);
    setState((prev) => ({
      ...prev,
      domains: prev.domains.map((d) =>
        d.id === domainId
          ? {
              ...d,
              policy: {
                preset,
                bots,
                updatedAt: new Date().toISOString(),
              },
            }
          : d
      ),
    }));
  }, []);

  const updateBotAction = useCallback((domainId: string, botId: string, action: BotAction) => {
    setState((prev) => ({
      ...prev,
      domains: prev.domains.map((d) =>
        d.id === domainId
          ? {
              ...d,
              policy: {
                ...d.policy,
                bots: { ...d.policy.bots, [botId]: action },
                updatedAt: new Date().toISOString(),
              },
            }
          : d
      ),
    }));
  }, []);

  const hydrateDomainPolicy = useCallback(
    (domainId: string, preset: PolicyPresetId, bots: Record<string, BotAction>) => {
      const mergedBots: Record<string, BotAction> = {
        ...buildPresetBotMap(preset),
        ...bots,
      };
      setState((prev) => ({
        ...prev,
        domains: prev.domains.map((d) =>
          d.id === domainId
            ? {
                ...d,
                policy: {
                  preset,
                  bots: mergedBots,
                  updatedAt: new Date().toISOString(),
                },
              }
            : d
        ),
      }));
    },
    []
  );

  const rotateApiKey = useCallback((domainId: string) => {
    const p1 = Math.random().toString(16).slice(2, 6);
    const p2 = Math.random().toString(16).slice(2, 6);
    setState((prev) => ({
      ...prev,
      domains: prev.domains.map((d) =>
        d.id === domainId ? { ...d, ingestKeyPrefix: `atg_live_${p1}...${p2}` } : d
      ),
    }));
  }, []);

  const setBillingState = useCallback((next: OrgBillingState) => {
    setState((prev) => ({ ...prev, billing: next }));
  }, []);

  const setLiveSession = useCallback((next: Partial<LiveConsoleSession>) => {
    setLiveSessionState((prev) => ({
      orgId: typeof next.orgId === 'string' ? next.orgId : prev.orgId,
      domainId: typeof next.domainId === 'string' ? next.domainId : prev.domainId,
      bearerToken: typeof next.bearerToken === 'string' ? next.bearerToken : prev.bearerToken,
      discoveredOrgs: Array.isArray(next.discoveredOrgs)
        ? next.discoveredOrgs
        : prev.discoveredOrgs,
      discoveredDomains: Array.isArray(next.discoveredDomains)
        ? next.discoveredDomains
        : prev.discoveredDomains,
    }));
  }, []);

  const clearLiveSession = useCallback(() => {
    setLiveSessionState(EMPTY_LIVE_SESSION);
  }, []);

  const activeDomain = useMemo(
    () => state.domains.find((d) => d.id === state.activeDomainId) ?? state.domains[0],
    [state.domains, state.activeDomainId]
  );

  const activeEvents = useMemo(
    () => state.events.filter((e) => e.domainId === activeDomain.id),
    [state.events, activeDomain.id]
  );

  const latestAudit = useMemo(() => {
    const exact = state.audits.find(
      (a) => a.hostname.toLowerCase() === activeDomain.hostname.toLowerCase()
    );
    return exact ?? state.audits[0] ?? null;
  }, [state.audits, activeDomain.hostname]);

  const value = useMemo<GravityContextValue>(
    () => ({
      ...state,
      activeDomain,
      activeEvents,
      latestAudit,
      liveSession,
      setLiveSession,
      clearLiveSession,
      setActiveDomainId,
      addOrSelectDomainFromAudit,
      recordAudit,
      sendTestBotEvent,
      clearTelemetryEvents,
      restoreSampleData,
      applyPolicyPreset,
      updateBotAction,
      hydrateDomainPolicy,
      rotateApiKey,
      setBillingState,
      commandOpen,
      setCommandOpen,
    }),
    [
      state,
      activeDomain,
      activeEvents,
      latestAudit,
      liveSession,
      setLiveSession,
      clearLiveSession,
      setActiveDomainId,
      addOrSelectDomainFromAudit,
      recordAudit,
      sendTestBotEvent,
      clearTelemetryEvents,
      restoreSampleData,
      applyPolicyPreset,
      updateBotAction,
      hydrateDomainPolicy,
      rotateApiKey,
      setBillingState,
      commandOpen,
    ]
  );

  return <GravityContext.Provider value={value}>{children}</GravityContext.Provider>;
}

export function useGravity(): GravityContextValue {
  const ctx = useContext(GravityContext);
  if (!ctx) {
    throw new Error('useGravity must be used inside GravityProvider');
  }
  return ctx;
}

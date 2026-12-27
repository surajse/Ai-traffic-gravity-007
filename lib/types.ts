export type BotEngine = 'openai' | 'anthropic' | 'perplexity' | 'google_ai' | 'apple' | 'meta' | 'other';

export type BotPurpose = 'search' | 'training' | 'user_fetch' | 'mixed';

export type BotAction = 'allow' | 'markdown' | 'rate_limit' | 'charge_402' | 'block';

export type PolicyPresetId = 'visibility' | 'protect_training' | 'monetize_402';

export type CheckStatus = 'PASS' | 'FAIL' | 'BLOCKED';

export type ActorType = 'crawler' | 'human_referral';

export type StatusClass = '2xx' | '3xx' | '4xx' | '5xx' | '402';

export type PlanTier = 'free' | 'starter' | 'growth' | 'agency' | 'enterprise';

export type SubscriptionStatus =
  | 'inactive'
  | 'active'
  | 'past_due'
  | 'on_hold'
  | 'paused'
  | 'cancelled';

export interface BotDefinition {
  id: string;
  name: string;
  slug: string;
  operator: string;
  engine: BotEngine;
  purpose: BotPurpose;
  userAgentMatch: string;
  sampleUserAgent: string;
  verificationMethod: string;
  officialDocsUrl: string;
  description: string;
  defaultAction: Record<PolicyPresetId, BotAction>;
}

export interface AuditCheckResult {
  id: string;
  title: string;
  category: 'Access' | 'Discovery' | 'Structure' | 'Performance' | 'Safety';
  weight: number;
  status: CheckStatus;
  score: number;
  evidence: string;
  impact: string;
  fix: string;
}

export interface GravityAuditResult {
  id: string;
  url: string;
  hostname: string;
  score: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  ttfbMs: number;
  wordCount: number;
  htmlBytes: number;
  checks: AuditCheckResult[];
  generatedLlmsTxt: string;
  generatedRobotsTxt: string;
  generatedJsonLd: string;
  auditedAt: string;
  cached?: boolean;
  aiEnriched?: boolean;
}

export interface RawTelemetryEvent {
  id: string;
  domainId: string;
  timestamp: string;
  actorType: ActorType;
  engine: BotEngine;
  botName: string;
  botVerified: boolean;
  verificationMethod: string;
  path: string;
  statusCode: number;
  statusClass: StatusClass;
  latencyMs: number;
  userAgent: string;
  referrer: string | null;
}

export interface HourlyRollup {
  domain_id: string;
  hour_bucket: string;
  actor_type: ActorType;
  engine: BotEngine;
  bot_verified: 0 | 1;
  path: string;
  status_class: StatusClass;
  hit_count: number;
  total_latency_ms: number;
}

export interface DomainPolicy {
  preset: PolicyPresetId;
  bots: Record<string, BotAction>;
  updatedAt: string;
}

export interface DomainRecord {
  id: string;
  hostname: string;
  displayName: string;
  ingestKeyPrefix: string;
  verifiedAt: string | null;
  latestScore: number | null;
  monthlyEventsLimit: number;
  policy: DomainPolicy;
}

export interface OrgBillingState {
  orgId: string;
  orgName: string;
  plan: PlanTier;
  status: SubscriptionStatus;
  currentPeriodEnd: string | null;
  pastDueEndsAt: string | null;
  lastWebhookAt: string | null;
  processedWebhookIds: string[];
  dodoCustomerId: string | null;
  flaggedForReview: boolean;
}

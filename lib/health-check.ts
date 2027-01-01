import { loadCloudflareD1Config } from './d1-telemetry';
import { loadSupabaseDomainConfig } from './domain-provisioning';
import { loadCloudflareKvConfig } from './kv-sync';

export interface ControlPlaneHealthChecks {
  supabase: boolean;
  cloudflareKv: boolean;
  cloudflareD1: boolean;
  domainsAdminAuth: boolean;
  gemini: boolean;
  dodoWebhook: boolean;
}

export interface ControlPlaneHealth {
  status: 'ok';
  version: '1.1';
  checks: ControlPlaneHealthChecks;
}

function hasNonEmptyEnv(value: string | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Pure boolean-only readiness summary for operators verifying deployment env vars.
 * Never returns secret values, URLs, resource IDs, tokens, emails, or error details.
 */
export function buildControlPlaneHealth(
  env: Record<string, string | undefined> = process.env
): ControlPlaneHealth {
  return {
    status: 'ok',
    version: '1.1',
    checks: {
      supabase: loadSupabaseDomainConfig(env) !== null,
      cloudflareKv: loadCloudflareKvConfig(env) !== null,
      cloudflareD1: loadCloudflareD1Config(env) !== null,
      domainsAdminAuth: hasNonEmptyEnv(env.DOMAINS_ADMIN_TOKEN),
      gemini: hasNonEmptyEnv(env.GEMINI_API_KEY),
      dodoWebhook: hasNonEmptyEnv(env.DODO_PAYMENTS_WEBHOOK_KEY),
    },
  };
}

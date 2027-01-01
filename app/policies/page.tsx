'use client';

import { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { ConsoleShell } from '@/components/console-shell';
import { PolicySyncPanel, type LoadedDomainPolicy } from '@/components/PolicySyncPanel';
import { WorkspaceSessionBar } from '@/components/WorkspaceSessionBar';
import { AI_BOT_REGISTRY, buildRobotsSnippet } from '@/lib/bot-registry';
import { useGravity } from '@/lib/store';
import type { BotAction, PolicyPresetId } from '@/lib/types';

const PRESETS: Array<{ id: PolicyPresetId; name: string; summary: string }> = [
  {
    id: 'visibility',
    name: 'Maximum AI Visibility',
    summary: 'Allow verified search citation and user-fetch bots freely across public routes.',
  },
  {
    id: 'protect_training',
    name: 'Allow Search, Block Training',
    summary: 'Keep OAI-SearchBot, PerplexityBot, and Claude-SearchBot open; block training scrapers.',
  },
  {
    id: 'monetize_402',
    name: 'Monetize Scrapers (HTTP 402)',
    summary: 'Serve clean Markdown mirrors to search bots and return HTTP 402 to training crawlers.',
  },
];

const ACTION_LABELS: Record<BotAction, string> = {
  allow: 'Allow',
  markdown: 'Serve Markdown',
  rate_limit: 'Rate Limit',
  charge_402: 'Charge HTTP 402',
  block: 'Block (403)',
};

export default function PoliciesPage() {
  const { activeDomain, applyPolicyPreset, updateBotAction, hydrateDomainPolicy } = useGravity();
  const [copiedTarget, setCopiedTarget] = useState<'json' | 'robots' | null>(null);
  const [previewTab, setPreviewTab] = useState<'json' | 'robots'>('json');
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const policyJson = useMemo(() => {
    return JSON.stringify(
      {
        domain: activeDomain.hostname,
        preset: activeDomain.policy.preset,
        updated_at: activeDomain.policy.updatedAt,
        rules: activeDomain.policy.bots,
      },
      null,
      2
    );
  }, [activeDomain]);

  const robotsTxt = useMemo(() => {
    const blocks = AI_BOT_REGISTRY.map((bot) => {
      const action = activeDomain.policy.bots[bot.id] ?? 'allow';
      const allow = action !== 'block' && action !== 'charge_402';
      return buildRobotsSnippet(bot, allow);
    });
    return [
      `# AI Traffic Gravity policy for ${activeDomain.hostname}`,
      `# Preset: ${activeDomain.policy.preset}`,
      '',
      ...blocks.flatMap((block) => [block, '']),
      `Sitemap: https://${activeDomain.hostname}/sitemap.xml`,
    ].join('\n');
  }, [activeDomain]);

  const handlePreset = (presetId: PolicyPresetId) => {
    applyPolicyPreset(activeDomain.id, presetId);
    setSavedNote(`Applied "${PRESETS.find((p) => p.id === presetId)?.name}" preset.`);
    setTimeout(() => setSavedNote(null), 2600);
  };

  const handleCopy = async (target: 'json' | 'robots') => {
    const text = target === 'json' ? policyJson : robotsTxt;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 1800);
    } catch {
      setCopiedTarget(null);
    }
  };

  const handlePolicyLoaded = (payload: LoadedDomainPolicy) => {
    hydrateDomainPolicy(activeDomain.id, payload.preset, payload.bots);
    setSavedNote(
      `Loaded live policy from ${payload.hostname} (${payload.preset}) into editor.`
    );
    setTimeout(() => setSavedNote(null), 3200);
  };

  return (
    <ConsoleShell
      title="Edge Policies"
      breadcrumb={`Domains / ${activeDomain.hostname} / Edge Policies`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCopy('robots')}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#FAFAFB]"
          >
            {copiedTarget === 'robots' ? (
              <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
            )}
            <span>{copiedTarget === 'robots' ? 'robots.txt Copied' : 'Copy robots.txt'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleCopy('json')}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#FAFAFB]"
          >
            {copiedTarget === 'json' ? (
              <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
            )}
            <span>{copiedTarget === 'json' ? 'Policy JSON Copied' : 'Copy Policy JSON'}</span>
          </button>
        </div>
      }
    >
      {savedNote && (
        <div
          role="status"
          className="mb-4 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2 text-xs font-medium text-[#065F46]"
        >
          {savedNote}
        </div>
      )}

      {/* 3 Safe Presets */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {PRESETS.map((preset) => {
          const isActive = activeDomain.policy.preset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handlePreset(preset.id)}
              className={`rounded-[12px] border p-5 text-left transition-colors ${
                isActive
                  ? 'border-[#2563EB] bg-[#EFF6FF]/60'
                  : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
              }`}
            >
              <p className="text-sm font-semibold text-[#0F172A]">{preset.name}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">{preset.summary}</p>
              <p
                className={`mt-3 text-xs font-medium ${
                  isActive ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                }`}
              >
                {isActive ? 'Active preset' : 'Apply preset'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Matrix + Live Config */}
      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="overflow-hidden rounded-[12px] border border-[#E5E7EB] bg-white xl:col-span-2">
          <div className="border-b border-[#E5E7EB] px-6 py-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">Per-bot edge routing rules</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Overrides sync instantly to local state and export as Worker KV JSON.
            </p>
          </div>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] font-medium text-[#64748B]">
                  <th className="px-6 py-2.5">Crawler</th>
                  <th className="px-4 py-2.5">Operator</th>
                  <th className="px-4 py-2.5">Purpose</th>
                  <th className="px-6 py-2.5 text-right">Edge Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {AI_BOT_REGISTRY.map((bot) => {
                  const currentAction = activeDomain.policy.bots[bot.id] ?? 'allow';
                  return (
                    <tr key={bot.id} className="hover:bg-[#FAFAFB]">
                      <td className="px-6 py-2.5 font-mono font-medium text-[#0F172A]">
                        {bot.name}
                      </td>
                      <td className="px-4 py-2.5 text-[#475569]">{bot.operator}</td>
                      <td className="px-4 py-2.5 capitalize text-[#64748B]">
                        {bot.purpose.replace('_', ' ')}
                      </td>
                      <td className="relative px-6 py-2.5 text-right">
                        <label htmlFor={`policy-${bot.id}`} className="sr-only">
                          Action for {bot.name}
                        </label>
                        <select
                          id={`policy-${bot.id}`}
                          value={currentAction}
                          onChange={(e) =>
                            updateBotAction(activeDomain.id, bot.id, e.target.value as BotAction)
                          }
                          className="rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                        >
                          {(Object.keys(ACTION_LABELS) as BotAction[]).map((key) => (
                            <option key={key} value={key}>
                              {ACTION_LABELS[key]}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="min-w-0 rounded-[12px] border border-[#E5E7EB] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#0F172A]">Policy export preview</h2>
            <div
              role="tablist"
              aria-label="Policy preview format"
              className="inline-flex rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'json'}
                onClick={() => setPreviewTab('json')}
                className={`rounded-[5px] px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  previewTab === 'json'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Policy JSON
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={previewTab === 'robots'}
                onClick={() => setPreviewTab('robots')}
                className={`rounded-[5px] px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  previewTab === 'robots'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                robots.txt
              </button>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-[#64748B]">
            {previewTab === 'json' ? (
              <>
                Ready to push to Cloudflare Workers KV under key{' '}
                <span className="font-mono">policy:{activeDomain.id}</span>.
              </>
            ) : (
              <>
                Generated from <span className="font-mono">buildRobotsSnippet</span> (blocks{' '}
                <span className="font-mono">block</span> and{' '}
                <span className="font-mono">charge_402</span>).
              </>
            )}
          </p>
          <pre className="mt-4 max-h-[520px] overflow-auto rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 font-mono text-[11.5px] leading-relaxed text-[#1E293B]">
            <code>{previewTab === 'json' ? policyJson : robotsTxt}</code>
          </pre>
        </div>
      </div>

      <div className="mt-6 min-w-0">
        <WorkspaceSessionBar />
      </div>

      <div className="mt-6 min-w-0">
        <PolicySyncPanel
          policyPreset={activeDomain.policy.preset}
          botOverrides={activeDomain.policy.bots}
          onPolicyLoaded={handlePolicyLoaded}
        />
      </div>
    </ConsoleShell>
  );
}

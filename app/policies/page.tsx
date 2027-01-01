'use client';

import { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { ConsoleShell } from '@/components/console-shell';
import { PolicySyncPanel } from '@/components/PolicySyncPanel';
import { AI_BOT_REGISTRY } from '@/lib/bot-registry';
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
  const { activeDomain, applyPolicyPreset, updateBotAction } = useGravity();
  const [copied, setCopied] = useState(false);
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

  const handlePreset = (presetId: PolicyPresetId) => {
    applyPolicyPreset(activeDomain.id, presetId);
    setSavedNote(`Applied "${PRESETS.find((p) => p.id === presetId)?.name}" preset.`);
    setTimeout(() => setSavedNote(null), 2600);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(policyJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ConsoleShell
      title="Edge Policies"
      breadcrumb={`Domains / ${activeDomain.hostname} / Edge Policies`}
      actions={
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#FAFAFB]"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
          ) : (
            <Copy className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
          )}
          <span>{copied ? 'Policy JSON Copied' : 'Copy Policy JSON'}</span>
        </button>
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

        <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#0F172A]">Worker KV policy preview</h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Ready to push to Cloudflare Workers KV under key{' '}
            <span className="font-mono">policy:{activeDomain.id}</span>.
          </p>
          <pre className="mt-4 max-h-[520px] overflow-auto rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 font-mono text-[11.5px] leading-relaxed text-[#1E293B]">
            <code>{policyJson}</code>
          </pre>
        </div>
      </div>

      <div className="mt-6 min-w-0">
        <PolicySyncPanel
          policyPreset={activeDomain.policy.preset}
          botOverrides={activeDomain.policy.bots}
        />
      </div>
    </ConsoleShell>
  );
}

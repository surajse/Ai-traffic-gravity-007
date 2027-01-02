'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Bot,
  FileSearch,
  Globe,
  LayoutDashboard,
  Search,
  Settings,
  Shield,
  Zap,
} from 'lucide-react';
import { useGravity } from '@/lib/store';

interface PaletteAction {
  id: string;
  label: string;
  group: string;
  hint: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export function CommandPalette() {
  const router = useRouter();
  const {
    commandOpen,
    setCommandOpen,
    domains,
    activeDomain,
    setActiveDomainId,
    sendTestBotEvent,
  } = useGravity();
  const [query, setQuery] = useState('');

  const handleClose = () => {
    setQuery('');
    setCommandOpen(false);
  };

  useEffect(() => {
    if (!commandOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQuery('');
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commandOpen, setCommandOpen]);

  const actions = useMemo<PaletteAction[]>(() => {
    const navItems: PaletteAction[] = [
      {
        id: 'nav-overview',
        label: 'Go to Overview Dashboard',
        group: 'Navigation',
        hint: '/dashboard',
        icon: <LayoutDashboard className="h-4 w-4 text-[#475569]" strokeWidth={1.5} />,
        onSelect: () => router.push('/dashboard'),
      },
      {
        id: 'nav-traffic',
        label: 'Go to Live AI Traffic',
        group: 'Navigation',
        hint: '/traffic',
        icon: <Activity className="h-4 w-4 text-[#475569]" strokeWidth={1.5} />,
        onSelect: () => router.push('/traffic'),
      },
      {
        id: 'nav-audit',
        label: 'Go to Gravity Auditor',
        group: 'Navigation',
        hint: '/audit',
        icon: <FileSearch className="h-4 w-4 text-[#475569]" strokeWidth={1.5} />,
        onSelect: () => router.push('/audit'),
      },
      {
        id: 'nav-policies',
        label: 'Go to Edge Policies & HTTP 402',
        group: 'Navigation',
        hint: '/policies',
        icon: <Shield className="h-4 w-4 text-[#475569]" strokeWidth={1.5} />,
        onSelect: () => router.push('/policies'),
      },
      {
        id: 'nav-settings',
        label: 'Go to SDK Install & Billing',
        group: 'Navigation',
        hint: '/settings',
        icon: <Settings className="h-4 w-4 text-[#475569]" strokeWidth={1.5} />,
        onSelect: () => router.push('/settings'),
      },
      {
        id: 'nav-bots',
        label: 'Browse Verified Bot Directory',
        group: 'Reference',
        hint: '/bots',
        icon: <Bot className="h-4 w-4 text-[#475569]" strokeWidth={1.5} />,
        onSelect: () => router.push('/bots'),
      },
    ];

    const quickItems: PaletteAction[] = [
      {
        id: 'act-test-event',
        label: `Send Test Bot Event to ${activeDomain.hostname}`,
        group: 'Actions',
        hint: 'Simulate hit',
        icon: <Zap className="h-4 w-4 text-[#2563EB]" strokeWidth={1.5} />,
        onSelect: () => sendTestBotEvent(activeDomain.id),
      },
    ];

    const domainItems: PaletteAction[] = domains.map((dom) => ({
      id: `dom-${dom.id}`,
      label: `Switch domain: ${dom.hostname}`,
      group: 'Domains',
      hint: dom.id === activeDomain.id ? 'Active' : `${dom.latestScore ?? '—'}/100`,
      icon: <Globe className="h-4 w-4 text-[#475569]" strokeWidth={1.5} />,
      onSelect: () => setActiveDomainId(dom.id),
    }));

    return [...quickItems, ...navItems, ...domainItems];
  }, [activeDomain.hostname, activeDomain.id, domains, router, sendTestBotEvent, setActiveDomainId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        a.hint.toLowerCase().includes(q)
    );
  }, [actions, query]);

  if (!commandOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#0F172A]/25 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        className="w-full max-w-[540px] overflow-hidden rounded-[12px] border border-[#E5E7EB] bg-white shadow-[0_12px_32px_rgba(15,23,42,0.10)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#E5E7EB] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#94A3B8]" strokeWidth={1.5} />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a screen, switch domain, or send test event..."
            className="w-full bg-transparent text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close command palette"
            className="whitespace-nowrap shrink-0 rounded-[4px] border border-[#E5E7EB] px-1.5 py-0.5 font-mono text-[11px] text-[#64748B] hover:text-[#0F172A]"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-[#64748B]">
              No matching commands for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            filtered.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => {
                  action.onSelect();
                  handleClose();
                }}
                className="flex w-full items-center justify-between gap-3 rounded-[6px] px-3 py-2.5 text-left text-sm text-[#0F172A] transition-colors hover:bg-[#F4F5F7]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  {action.icon}
                  <span className="truncate font-medium">{action.label}</span>
                </span>
                <span className="whitespace-nowrap shrink-0 font-mono text-[11px] text-[#94A3B8]">
                  {action.hint}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  BookOpen,
  Bot,
  FileSearch,
  LayoutDashboard,
  Menu,
  Search,
  Settings,
  Shield,
  X,
} from 'lucide-react';
import { formatUtcDate } from '@/lib/billing-state';
import { useGravity } from '@/lib/store';
import { CommandPalette } from './command-palette';

interface ConsoleShellProps {
  title: string;
  breadcrumb: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/traffic', label: 'AI Traffic', icon: Activity },
  { href: '/audit', label: 'Gravity Audit', icon: FileSearch },
  { href: '/policies', label: 'Edge Policies', icon: Shield },
  { href: '/settings', label: 'Settings & Billing', icon: Settings },
];

const SECONDARY_ITEMS = [
  { href: '/bots', label: 'Bot Directory', icon: Bot },
  { href: '/docs', label: 'Documentation', icon: BookOpen },
];

export function ConsoleShell({ title, breadcrumb, actions, children }: ConsoleShellProps) {
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const {
    domains,
    activeDomain,
    setActiveDomainId,
    activeEvents,
    billing,
    liveSession,
    setCommandOpen,
  } = useGravity();

  const activeLiveOrg =
    liveSession.discoveredOrgs.find(
      (org) => org.id.toLowerCase() === liveSession.orgId.trim().toLowerCase()
    ) ?? null;
  const isLivePastDue = activeLiveOrg?.subscriptionStatus.toLowerCase() === 'past_due';
  const liveGraceEndsAt = isLivePastDue ? formatUtcDate(activeLiveOrg.pastDueEndsAt) : null;

  const estimatedMonthly = 18420 + activeEvents.length * 140;
  const usageRatio = Math.min(100, Math.round((estimatedMonthly / activeDomain.monthlyEventsLimit) * 100));

  const closeMobileDrawerAndRestoreFocus = useCallback(() => {
    setMobileNavOpen(false);
    mobileMenuButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMobileDrawerAndRestoreFocus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeMobileDrawerAndRestoreFocus, mobileNavOpen]);

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-[#E5E7EB] px-4">
        <Link
          href="/"
          className="whitespace-nowrap shrink-0 text-[14px] font-semibold tracking-[-0.02em] text-[#0F172A]"
        >
          AI Traffic Gravity
        </Link>
        <button
          type="button"
          onClick={closeMobileDrawerAndRestoreFocus}
          aria-label="Close navigation menu"
          className="rounded-[6px] p-1 text-[#475569] hover:bg-[#F4F5F7] lg:hidden"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      <div className="p-3">
        <label htmlFor="domain-switcher" className="sr-only">
          Active domain
        </label>
        <select
          id="domain-switcher"
          value={activeDomain.id}
          onChange={(e) => setActiveDomainId(e.target.value)}
          className="w-full rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-2 font-mono text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] focus:border-[#2563EB] focus:outline-none"
        >
          {domains.map((dom) => (
            <option key={dom.id} value={dom.id}>
              {dom.hostname}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            setCommandOpen(true);
          }}
          className="mt-2 flex w-full items-center justify-between rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-[#64748B] transition-colors hover:border-[#D1D5DB] hover:text-[#0F172A]"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Quick jump</span>
          </span>
          <span className="font-mono text-[10px] text-[#94A3B8]">Cmd+K</span>
        </button>
      </div>

      <nav aria-label="Console navigation" className="flex-1 space-y-0.5 px-3 py-2">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileNavOpen(false)}
              className={`flex items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'text-[#475569] hover:bg-[#F4F5F7] hover:text-[#0F172A]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="my-4 border-t border-[#E5E7EB]" />

        {SECONDARY_ITEMS.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileNavOpen(false)}
              className={`flex items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'text-[#475569] hover:bg-[#F4F5F7] hover:text-[#0F172A]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-[#E5E7EB] p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-[#475569]">
          <span className="flex min-w-0 items-center gap-1.5 font-medium capitalize">
            <span className="truncate">{activeLiveOrg ? activeLiveOrg.plan : billing.plan} plan</span>
            {activeLiveOrg && (
              <span className="shrink-0 rounded-[4px] border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 font-mono text-[10px] font-normal normal-case leading-none text-[#059669]">
                Live
              </span>
            )}
          </span>
          <span className="shrink-0 font-mono tabular-nums text-[11px] text-[#94A3B8]">
            {usageRatio}%
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
          <div
            className="h-full rounded-full bg-[#2563EB] transition-all"
            style={{ width: `${usageRatio}%` }}
          />
        </div>
        <p className="mt-1.5 font-mono text-[11px] tabular-nums text-[#64748B]">
          {estimatedMonthly.toLocaleString()} / {activeDomain.monthlyEventsLimit.toLocaleString()} events
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFAFB] lg:flex">
      <CommandPalette />

      <aside className="hidden w-[240px] shrink-0 border-r border-[#E5E7EB] bg-[#FAFAFB] lg:block lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {mobileNavOpen && (
        <div
          id="mobile-console-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Console navigation menu"
          className="fixed inset-0 z-50 flex bg-[#0F172A]/25 lg:hidden"
          onClick={closeMobileDrawerAndRestoreFocus}
        >
          <aside
            className="h-full w-[260px] border-r border-[#E5E7EB] bg-[#FAFAFB]"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white/90 px-4 py-3 backdrop-blur-md sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={mobileMenuButtonRef}
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-console-drawer"
              className="rounded-[6px] border border-[#E5E7EB] p-1.5 text-[#475569] hover:bg-[#F4F5F7] lg:hidden"
            >
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <div className="min-w-0">
              <p className="truncate font-mono text-[11px] text-[#64748B]">{breadcrumb}</p>
              <h1 className="truncate text-[16px] font-semibold tracking-[-0.02em] text-[#0F172A]">
                {title}
              </h1>
            </div>
          </div>

          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>

        {isLivePastDue && activeLiveOrg ? (
          <div
            role="status"
            aria-label="Live organization past due grace period"
            className="break-words border-b border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs text-[#92400E] sm:px-8"
          >
            <span className="font-semibold">{activeLiveOrg.name}</span>: payment past due — paid
            features remain active during the grace period
            {liveGraceEndsAt ? (
              <>
                {' '}
                until <span className="font-mono font-medium tabular-nums">{liveGraceEndsAt}</span>
              </>
            ) : null}
            .{' '}
            <Link href="/settings" className="font-semibold underline">
              Review billing state
            </Link>
          </div>
        ) : billing.status === 'past_due' ? (
          <div
            role="status"
            aria-label="Local simulator past due grace period"
            className="break-words border-b border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs text-[#92400E] sm:px-8"
          >
            Local simulator: payment past due — paid features remain active during the grace period.{' '}
            <Link href="/settings" className="font-semibold underline">
              Review billing state
            </Link>
          </div>
        ) : null}

        <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  );
}

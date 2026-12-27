import Link from 'next/link';

export function MarketingNav() {
  return (
    <header className="sticky top-0 z-40 h-16 border-b border-[#E5E7EB] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-8 px-6">
        <Link
          href="/"
          className="whitespace-nowrap shrink-0 text-[15px] font-semibold tracking-[-0.02em] text-[#0F172A]"
        >
          AI Traffic Gravity
        </Link>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475569]"
        >
          <Link
            href="/#capabilities"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A]"
          >
            Capabilities
          </Link>
          <Link
            href="/bots"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A]"
          >
            Bots
          </Link>
          <Link
            href="/#pricing"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A]"
          >
            Pricing
          </Link>
          <Link
            href="/docs"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0F172A]"
          >
            Docs
          </Link>
        </nav>

        <Link
          href="/dashboard"
          className="whitespace-nowrap shrink-0 rounded-[6px] bg-[#0F172A] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
        >
          Open Console
        </Link>
      </div>
    </header>
  );
}

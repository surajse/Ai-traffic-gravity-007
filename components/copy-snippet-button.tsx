'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopySnippetButtonProps {
  text: string;
  label: string;
  copiedLabel?: string;
}

export function CopySnippetButton({
  text,
  label,
  copiedLabel = 'Copied',
}: CopySnippetButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFB]"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
      ) : (
        <Copy className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
      )}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}

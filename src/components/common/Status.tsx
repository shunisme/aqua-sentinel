import React from 'react';
import type { Tone } from '../../lib/labels';

const DOT: Record<Tone, string> = { wet: 'bg-wet', amber: 'bg-amber', water: 'bg-water', ok: 'bg-ok', none: 'bg-ink-3/40' };

export const Status: React.FC<{ tone: Tone; children: React.ReactNode }> = ({ tone, children }) => (
  <span className="inline-flex items-center gap-2 whitespace-nowrap">
    <span className={`h-2 w-2 flex-shrink-0 rounded-full ${DOT[tone]}`} aria-hidden="true" />
    {children}
  </span>
);

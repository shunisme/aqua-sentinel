import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface DetailPanelProps {
  title: string;
  note?: string;
  onClose: () => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/** Panels on screen. One that replaces another in the same moment does not slide in again. */
let onScreen = 0;

/** Side panel that holds what a list row leaves out. */
export const DetailPanel: React.FC<DetailPanelProps> = ({ title, note, onClose, actions, children }) => {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [still] = useState(() => onScreen > 0);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    onScreen += 1;
    panel.current?.focus();
    const keys = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', keys);
    return () => {
      onScreen -= 1;
      document.removeEventListener('keydown', keys);
      before?.focus?.();
    };
  }, []);

  return createPortal(
    <div className={`${still ? '' : 'animate-appear'} fixed inset-0 z-50 flex justify-end bg-black/50`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`${still ? '' : 'animate-slide-in'} flex h-full w-full max-w-[440px] flex-col bg-surface outline-none`}>
        <div className="flex items-start justify-between gap-4 px-6 pb-4 pt-6">
          <div>
            <h2 className="text-xl leading-7">{title}</h2>
            {note && <p className="mt-1 text-[13px] text-ink-3">{note}</p>}
          </div>
          <button onClick={onClose} data-guide="panel-close" aria-label="Close" className="-mr-2 flex h-9 w-9 flex-shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-2 hover:bg-page hover:text-ink">
            <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto px-6 pb-6 text-sm">{children}</div>
        {actions && <div className="flex flex-wrap gap-2 border-t border-line px-6 py-4">{actions}</div>}
      </div>
    </div>,
    document.body,
  );
};

export const Facts: React.FC<{ rows: Array<[string, React.ReactNode] | null> }> = ({ rows }) => (
  <dl className="border-t border-line">
    {rows.map((row) => row && (
      <div key={row[0]} className="flex items-baseline justify-between gap-6 border-b border-line py-3">
        <dt className="text-ink-3">{row[0]}</dt>
        <dd className="text-right tabular-nums">{row[1]}</dd>
      </div>
    ))}
  </dl>
);

export const Note: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div>
    <h3 className="text-[13px] font-normal text-ink-3">{title}</h3>
    <p className="mt-1 leading-6">{children}</p>
  </div>
);

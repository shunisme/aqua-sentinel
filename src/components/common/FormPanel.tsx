import React, { useId } from 'react';
import { DetailPanel } from './DetailPanel';

export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
  <label className="block">
    <span className="mb-1.5 block text-sm">{label}</span>
    {children}
    {hint && <span className="mt-1.5 block text-[13px] text-ink-3">{hint}</span>}
  </label>
);

/** One choice out of a few, all of them in view. */
export const Choice = <T extends string>({ label, value, options, onChange, columns = 'grid-cols-3' }: {
  label: string;
  value: T;
  options: Array<[T, string]>;
  onChange: (value: T) => void;
  columns?: string;
}) => (
  <fieldset>
    <legend className="mb-1.5 text-sm">{label}</legend>
    <div className={`grid gap-2 ${columns}`}>
      {options.map(([id, name]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`h-10 cursor-pointer rounded-lg border px-2 text-sm ${value === id ? 'border-water bg-water-tint font-medium text-water-deep' : 'border-line bg-surface text-ink-2 hover:bg-page hover:text-ink'}`}
        >
          {name}
        </button>
      ))}
    </div>
  </fieldset>
);

interface FormPanelProps {
  title: string;
  note?: string;
  submit: string;
  /** Name the demo guide finds the submit button by. */
  guide?: string;
  onSubmit: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

/** The side panel as a form, so every pop-up opens in the same place. */
export const FormPanel: React.FC<FormPanelProps> = ({ title, note, submit, guide, onSubmit, onClose, children }) => {
  const id = useId();
  return (
    <DetailPanel
      title={title}
      note={note}
      onClose={onClose}
      actions={
        <>
          <button type="submit" form={id} data-guide={guide} className="btn-primary">{submit}</button>
          <button type="button" className="btn-quiet" onClick={onClose}>Cancel</button>
        </>
      }
    >
      <form
        id={id}
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {children}
      </form>
    </DetailPanel>
  );
};

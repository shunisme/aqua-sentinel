import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { linkTo, navigate } from '../../lib/router';
import { AquaSentinelLogo } from '../common/AquaSentinelLogo';
import { ThemeButton } from '../common/ThemeChoice';
import { useUsbBoard } from '../../services/usbBoard';
import { LeakDemo } from '../preview/LeakDemo';
import { LivePreview } from '../preview/LivePreview';

const REPO = 'https://github.com/shunisme/aqua-sentinel';

const METER_RULES: Array<[string, string]> = [
  ['Sudden spike', 'An hour uses two or three times what that building normally does.'],
  ['Flow all night', 'Water keeps running between 1 and 5 in the morning, when it should stop.'],
  ['Same time every night', 'Small unexplained use comes back several nights in a row.'],
];

export const LandingPage: React.FC = () => {
  const { isAuthenticated, login } = useApp();
  const usb = useUsbBoard();
  // Most visitors have no board, so the demo comes first unless one is plugged in.
  const [part, setPart] = useState<'demo' | 'live'>(usb.status === 'on' ? 'live' : 'demo');

  const openDemo = () => {
    login('admin');
    navigate('/app');
    window.scrollTo(0, 0);
  };

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-8">
        <a {...linkTo('/')} aria-label="Aqua Sentinel, home"><AquaSentinelLogo showText /></a>
        <nav className="flex items-center gap-3 text-sm text-ink-2">
          <a href="#live-preview" onClick={() => setPart('live')} className="mr-3 hidden hover:text-ink sm:block">Live preview</a>
          <ThemeButton />
          {isAuthenticated ? (
            <a {...linkTo('/app')} className="btn-primary">Open dashboard</a>
          ) : (
            <a {...linkTo('/signin')} className="btn-primary">Sign in</a>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-[1280px] items-end gap-x-16 gap-y-6 px-4 pb-10 pt-12 sm:px-8 lg:grid-cols-[1.25fr_1fr] lg:pb-14 lg:pt-20">
          <h1 className="display text-[40px] leading-[1.04] sm:text-[56px] lg:text-[68px]">Small leaks, caught early</h1>
          <div>
            <p className="max-w-[34rem] text-lg leading-7 text-ink-2">
              Aqua Sentinel puts a water sensor and an ESP32 under the sink. When the sensor gets wet, the campus repair team sees which building it is in and how urgent it is.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#live-preview" onClick={() => setPart('demo')} className="btn-primary btn-large">See it work</a>
              <button onClick={() => (isAuthenticated ? navigate('/app') : openDemo())} className="btn-quiet btn-large">Open the dashboard</button>
            </div>
          </div>
        </section>

        <section id="live-preview" className="mx-auto max-w-[1280px] scroll-mt-4 px-2 sm:px-8" aria-labelledby="live-preview-title">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 px-2 sm:px-0">
            <h2 id="live-preview-title" className="display text-2xl sm:text-[28px]">{part === 'demo' ? 'Leak demo' : 'Live preview'}</h2>
            <div className="segmented" role="group" aria-label="What to show">
              <button aria-pressed={part === 'demo'} onClick={() => setPart('demo')}>Leak demo</button>
              <button aria-pressed={part === 'live'} onClick={() => setPart('live')}>Live preview</button>
            </div>
          </div>
          {part === 'demo' ? <LeakDemo /> : <LivePreview />}
        </section>

        <section className="mx-auto grid max-w-[1280px] gap-x-20 gap-y-10 px-4 py-24 sm:px-8 lg:grid-cols-2 lg:py-32">
          <div>
            <h2 className="display max-w-[16ch] text-[32px] leading-[1.1] sm:text-[44px]">It reads water meters too</h2>
            <p className="mt-5 max-w-[46ch] text-base leading-7 text-ink-2">
              A sensor only knows about its own tray. Hourly meter readings catch the leaks inside walls and under the ground, by comparing each building with its own normal use.
            </p>
          </div>
          <dl className="self-start">
            {METER_RULES.map(([title, text]) => (
              <div key={title} className="border-b border-line py-5 first:pt-0">
                <dt className="text-lg font-medium">{title}</dt>
                <dd className="mt-1 text-base leading-6 text-ink-2">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-ink-2 sm:px-8">
          <AquaSentinelLogo size="sm" showText />
          <a href={REPO} target="_blank" rel="noreferrer" className="hover:text-ink">Source on GitHub</a>
        </div>
      </footer>
    </div>
  );
};

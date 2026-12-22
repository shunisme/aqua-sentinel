import React from 'react';
import { useApp } from '../../context/AppContext';
import { linkTo, navigate } from '../../lib/router';
import type { UserRole } from '../../types';
import { AquaSentinelLogo } from '../common/AquaSentinelLogo';
import { LivePreview } from '../preview/LivePreview';

const REPO = 'https://github.com/shunisme/aqua-sentinel';

const ROLES: Array<{ role: UserRole; title: string; text: string; action: string }> = [
  {
    role: 'admin',
    title: 'Facility admin',
    text: 'Sees every sensor and meter on campus. Open leaks are ranked from 1 to 100, so the worst one is always the next job.',
    action: 'Open as admin',
  },
  {
    role: 'technician',
    title: 'Repair worker',
    text: 'Gets the job with the building, the reason and a suggested fix. Records the parts used and marks it solved.',
    action: 'Open as repair worker',
  },
  {
    role: 'resident',
    title: 'Hostel resident',
    text: 'Reports a dripping tap or running toilet from a phone, then follows the repair until it is done.',
    action: 'Open as resident',
  },
];

const WIRING: Array<[string, string, string, string]> = [
  ['VCC', '3V3', 'Power. Use 3.3 V, not 5 V', 'bg-[#C0392B]'],
  ['GND', 'GND', 'Ground', 'bg-ink'],
  ['DO', 'GPIO 27', 'Wet or dry', 'bg-[#E0B21C]'],
  ['AO', 'GPIO 34', 'Water level', 'bg-[#2E8B57]'],
];

const METER_RULES: Array<[string, string]> = [
  ['Sudden spike', 'An hour uses two or three times what that building normally does.'],
  ['Flow all night', 'Water keeps running between 1 and 5 in the morning, when it should stop.'],
  ['Same time every night', 'Small unexplained use comes back several nights in a row.'],
];

export const LandingPage: React.FC = () => {
  const { isAuthenticated, login } = useApp();

  const openDemo = (role: UserRole) => {
    login(role);
    navigate('/app');
    window.scrollTo(0, 0);
  };

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-8">
        <a {...linkTo('/')} aria-label="Aqua Sentinel, home"><AquaSentinelLogo showText /></a>
        <nav className="flex items-center gap-6 text-sm text-ink-2">
          <a href="#live-preview" className="hidden hover:text-ink sm:block">Live preview</a>
          <a href="#dashboard" className="hidden hover:text-ink sm:block">Dashboard</a>
          <a href="#build" className="hidden hover:text-ink sm:block">Build one</a>
          {isAuthenticated ? (
            <a {...linkTo('/app')} className="btn-primary">Open dashboard</a>
          ) : (
            <a {...linkTo('/signin')} className="btn-primary">Sign in</a>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-[1280px] items-end gap-x-16 gap-y-6 px-4 pb-10 pt-12 sm:px-8 lg:grid-cols-[1.25fr_1fr] lg:pb-14 lg:pt-20">
          <h1 className="display text-[40px] leading-[1.04] sm:text-[56px] lg:text-[68px]">Catch the leak while it still fits in a tray</h1>
          <div>
            <p className="max-w-[34rem] text-lg leading-7 text-ink-2">
              Aqua Sentinel puts a water sensor and an ESP32 under the sink. When the sensor gets wet, the campus repair team sees which building it is in and how urgent it is.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#live-preview" className="btn-primary btn-large">See it work</a>
              <button onClick={() => (isAuthenticated ? navigate('/app') : openDemo('admin'))} className="btn-quiet btn-large">Open the dashboard</button>
            </div>
          </div>
        </section>

        <section id="live-preview" className="mx-auto max-w-[1280px] scroll-mt-4 px-2 sm:px-8" aria-labelledby="live-preview-title">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 px-2 sm:px-0">
            <h2 id="live-preview-title" className="display text-2xl sm:text-[28px]">Live preview</h2>
            <p className="text-[15px] text-ink-2">Start the leak, close the valve and watch what the board and the dashboard do</p>
          </div>
          <LivePreview />
        </section>

        <section id="dashboard" className="mx-auto max-w-[1280px] scroll-mt-4 px-4 pt-24 sm:px-8 lg:pt-32">
          <h2 className="display max-w-[18ch] text-[32px] leading-[1.1] sm:text-[44px]">One leak, three people who need to know</h2>
          <div className="mt-10 border-t border-ink">
            {ROLES.map((r) => (
              <div key={r.role} className="grid items-baseline gap-x-10 gap-y-3 border-b border-line py-6 md:grid-cols-[240px_1fr_auto]">
                <h3 className="text-xl">{r.title}</h3>
                <p className="max-w-[60ch] text-base leading-6 text-ink-2">{r.text}</p>
                <button className="btn-quiet justify-self-start" onClick={() => openDemo(r.role)}>{r.action}</button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-ink-3">These open the dashboard with demo data, no account needed</p>
        </section>

        <section id="build" className="mt-24 scroll-mt-4 bg-ink text-white lg:mt-32">
          <div className="mx-auto grid max-w-[1280px] gap-x-20 gap-y-12 px-4 py-20 sm:px-8 lg:grid-cols-2 lg:py-28">
            <div>
              <h2 className="display max-w-[14ch] text-[32px] leading-[1.1] sm:text-[44px]">Four wires and you have one</h2>
              <p className="mt-5 max-w-[46ch] text-base leading-7 text-white/75">
                You need an ESP32 board, a water or rain sensor with an LM393 module, jumper wires and a USB cable. The sketch is in the repository. Add your Wi-Fi name and Supabase key, then upload it from the Arduino IDE.
              </p>
              <a href={`${REPO}/tree/main/firmware`} target="_blank" rel="noreferrer" className="btn mt-7 bg-white text-ink hover:bg-raised">
                Firmware and setup steps
              </a>
            </div>
            <table className="w-full self-start text-left">
              <caption className="sr-only">Wiring between the sensor module and the ESP32</caption>
              <thead>
                <tr className="border-b border-white/40 text-sm text-white/75">
                  <th className="py-3 font-normal">Sensor</th>
                  <th className="py-3 font-normal">ESP32</th>
                  <th className="hidden py-3 font-normal sm:table-cell">What it carries</th>
                </tr>
              </thead>
              <tbody>
                {WIRING.map(([from, to, what, color]) => (
                  <tr key={from} className="border-b border-white/15">
                    <td className="py-4 font-mono text-[15px]">
                      <span className="flex items-center gap-3">
                        <span className={`h-1 w-8 rounded-full ${color} ${from === 'GND' ? 'ring-1 ring-white/50' : ''}`} aria-hidden="true" />
                        {from}
                      </span>
                    </td>
                    <td className="py-4 font-mono text-[15px]">{to}</td>
                    <td className="hidden py-4 text-[15px] text-white/75 sm:table-cell">{what}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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

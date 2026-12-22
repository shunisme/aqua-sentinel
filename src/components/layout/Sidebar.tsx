import React from 'react';
import { AlertTriangle, Box, Building2, ClipboardList, Droplets, LineChart, Play, Radio, Settings, User, Wrench, X, type LucideIcon } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { linkTo } from '../../lib/router';
import type { NavigationPage } from '../../types';
import { AquaSentinelLogo } from '../common/AquaSentinelLogo';

interface SidebarProps {
  /** Below the lg breakpoint the sidebar is a drawer. */
  open: boolean;
  onClose: () => void;
  onOpenDemo: () => void;
}

interface Item {
  id: NavigationPage;
  label: string;
  icon: LucideIcon;
  count?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({ open, onClose, onOpenDemo }) => {
  const { currentPage, setCurrentPage, alerts, inspections, currentUser, residentReports } = useApp();
  const { role } = currentUser;
  const home = currentUser.assignedBuildingId || 'BLD-102';
  const mine = <T extends { buildingId: string }>(list: T[]) => (role === 'resident' ? list.filter((x) => x.buildingId === home) : list);

  const openAlerts = mine(alerts).filter((a) => a.status !== 'Resolved' && a.status !== 'False Positive').length;
  const openJobs = mine(inspections).filter((i) => !['Verified', 'False Positive', 'Closed Without Repair'].includes(i.status)).length;
  const reports = residentReports.filter((r) => r.buildingId === home).length;

  const preview: Item = { id: 'preview', label: 'Live preview', icon: Box };
  const groups: Array<{ title: string; items: Item[] }> =
    role === 'resident'
      ? [
          { title: 'My building', items: [
            { id: 'resident_portal', label: 'Report a leak', icon: User, count: reports },
            { id: 'monitoring', label: 'Water use', icon: LineChart, count: openAlerts },
            { id: 'maintenance', label: 'Repairs', icon: Wrench, count: openJobs },
          ] },
          { title: 'How it works', items: [preview] },
        ]
      : role === 'technician'
      ? [
          { title: 'Repairs', items: [
            { id: 'technician_view', label: 'Work orders', icon: Wrench, count: openJobs },
            { id: 'maintenance', label: 'History', icon: ClipboardList },
          ] },
          { title: 'Leaks', items: [{ id: 'sensors', label: 'Sensors', icon: Radio }, preview] },
          { title: 'Water', items: [
            { id: 'monitoring', label: 'Meter readings', icon: LineChart },
            { id: 'buildings', label: 'Buildings', icon: Building2 },
          ] },
        ]
      : [
          { title: 'Leaks', items: [
            { id: 'sensors', label: 'Sensors', icon: Radio },
            { id: 'alerts', label: 'Leak alerts', icon: AlertTriangle, count: openAlerts },
            preview,
          ] },
          { title: 'Repairs', items: [
            { id: 'queue', label: 'Inspection queue', icon: ClipboardList, count: openJobs },
            { id: 'maintenance', label: 'Work orders', icon: Wrench },
          ] },
          { title: 'Water', items: [
            { id: 'overview', label: 'Water use', icon: Droplets },
            { id: 'monitoring', label: 'Meter readings', icon: LineChart },
            { id: 'buildings', label: 'Buildings', icon: Building2 },
          ] },
          { title: 'Setup', items: [{ id: 'settings', label: 'Settings', icon: Settings }] },
        ];

  return (
    <>
      {open && <button aria-label="Close menu" onClick={onClose} className="fixed inset-0 z-40 bg-black/50 lg:hidden" />}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 flex-col border-r border-line bg-page print:hidden lg:z-30 lg:flex ${open ? 'flex' : 'hidden'}`}
      >
        <div className="flex h-16 flex-shrink-0 items-center justify-between px-5">
          <a {...linkTo('/')} title="Go to the website"><AquaSentinelLogo size="sm" showText /></a>
          <button onClick={onClose} aria-label="Close menu" className="-mr-2 flex h-9 w-9 cursor-pointer items-center justify-center text-ink-2 lg:hidden">
            <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {groups.map((g) => (
            <div key={g.title} className="pt-6 first:pt-2">
              <p className="px-2 pb-2 text-[13px] text-ink-3">{g.title}</p>
              <div className="space-y-0.5">
                {g.items.map(({ id, label, icon: Icon, count }) => {
                  const active = currentPage === id;
                  return (
                    <button
                      key={id}
                      data-guide={`nav-${id}`}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        setCurrentPage(id);
                        onClose();
                      }}
                      className={`flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 text-left text-sm ${
                        active ? 'bg-surface font-medium text-ink ring-1 ring-line' : 'text-ink-2 hover:bg-raised hover:text-ink'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.5} />
                      <span className="flex-1 truncate">{label}</span>
                      {!!count && <span className="pr-1 text-[13px] tabular-nums text-ink-3">{count}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-line p-3">
          <button
            onClick={() => {
              onOpenDemo();
              onClose();
            }}
            className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 text-left text-sm text-ink-2 hover:bg-raised hover:text-ink"
          >
            <Play className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.5} />
            Demo scenario
          </button>
        </div>
      </aside>
    </>
  );
};

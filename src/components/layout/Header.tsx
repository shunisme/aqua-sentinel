import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, Plus, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { byUrgency, RULE_LABEL } from '../../lib/labels';
import { navigate } from '../../lib/router';
import { ThemeChoice } from '../common/ThemeChoice';
import type { NavigationPage, UserRole } from '../../types';

interface HeaderProps {
  onOpenCreateInspection: () => void;
  onOpenMenu: () => void;
}

const TITLES: Partial<Record<NavigationPage, string>> = {
  sensors: 'Sensors',
  preview: 'Live preview',
  overview: 'Water use',
  buildings: 'Buildings',
  monitoring: 'Meter readings',
  alerts: 'Leak alerts',
  queue: 'Inspection queue',
  maintenance: 'Work orders',
  settings: 'Settings',
  resident_portal: 'Report a leak',
  technician_view: 'Work orders',
};

const ROLES: Array<[UserRole, string]> = [
  ['admin', 'Facility admin'],
  ['technician', 'Repair worker'],
  ['resident', 'Resident'],
];

export const Header: React.FC<HeaderProps> = ({ onOpenCreateInspection, onOpenMenu }) => {
  const { currentPage, setCurrentPage, alerts, buildings, setSelectedBuildingId, setSelectedAlertId, toastMessage, currentUser, switchRole, logout } = useApp();
  const [menu, setMenu] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outside = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(false);
        setSearching(false);
      }
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', keys);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', keys);
    };
  }, []);

  const q = query.trim().toLowerCase();
  const has = (...fields: string[]) => q !== '' && fields.some((f) => f.toLowerCase().includes(q));
  const foundBuildings = buildings.filter((b) => has(b.name, b.id, b.zone));
  const foundAlerts = alerts.filter((a) => has(a.buildingName, a.id, RULE_LABEL[a.rule])).sort((a, b) => byUrgency(a.severity, b.severity));
  const closeSearch = () => {
    setSearching(false);
    setQuery('');
  };

  const title = currentPage === 'monitoring' && currentUser.role === 'resident' ? 'Water use' : currentPage === 'maintenance' && currentUser.role !== 'admin' ? (currentUser.role === 'resident' ? 'Repairs' : 'History') : TITLES[currentPage] ?? 'Water use';

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 sm:gap-3 border-b border-line bg-page px-4 print:hidden sm:px-6 lg:px-8">
      <button onClick={onOpenMenu} data-guide="menu" aria-label="Open menu" className="-ml-2 flex h-10 w-10 cursor-pointer items-center justify-center lg:hidden">
        <Menu className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <h1 className="display min-w-0 flex-1 truncate text-base sm:text-xl">{title}</h1>

      <button onClick={() => setSearching(true)} aria-label="Search" className="btn-quiet w-9 px-0">
        <Search className="h-[18px] w-[18px]" strokeWidth={1.5} />
      </button>
      {currentUser.role !== 'resident' && (
        <button onClick={onOpenCreateInspection} className="btn-primary px-2.5 sm:px-3.5" aria-label="Dispatch inspection">
          <Plus className="h-[18px] w-[18px]" strokeWidth={1.5} />
          <span className="hidden sm:inline">Dispatch inspection</span>
        </button>
      )}

      <div className="relative" ref={menuRef}>
        <button onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Account" className="flex h-9 cursor-pointer items-center gap-1 rounded-lg pl-1 text-ink-2 hover:text-ink">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-water text-[13px] font-medium text-on-ink">{currentUser.avatarInitials}</span>
          <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
        </button>
        {menu && (
          <div className="animate-fade-in absolute right-0 top-11 w-64 rounded-xl border border-line bg-surface p-2 shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <div className="px-3 pb-3 pt-2">
              <p className="truncate text-sm font-medium">{currentUser.name}</p>
              <p className="truncate text-[13px] text-ink-3">{currentUser.email}</p>
            </div>
            <p className="border-t border-line px-3 pb-1 pt-3 text-[13px] text-ink-3">View as</p>
            {ROLES.map(([role, name]) => (
              <button
                key={role}
                aria-pressed={currentUser.role === role}
                onClick={() => {
                  setMenu(false);
                  if (role !== currentUser.role) switchRole(role);
                }}
                className={`flex h-9 w-full cursor-pointer items-center rounded-md px-3 text-sm ${currentUser.role === role ? 'bg-raised font-medium' : 'text-ink-2 hover:bg-page hover:text-ink'}`}
              >
                {name}
              </button>
            ))}
            <div className="mt-2 border-t border-line px-3 pb-1 pt-3">
              <p className="pb-2 text-[13px] text-ink-3">Appearance</p>
              <ThemeChoice />
            </div>
            <button
              onClick={() => {
                setMenu(false);
                logout();
                navigate('/');
              }}
              className="mt-2 flex h-10 w-full cursor-pointer items-center border-t border-line px-3 pt-1 text-sm text-ink-2 hover:text-ink"
            >
              Sign out
            </button>
          </div>
        )}
      </div>

      {searching && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-20" onMouseDown={(e) => e.target === e.currentTarget && closeSearch()}>
          <div role="dialog" aria-label="Search" className="animate-fade-in w-full max-w-xl overflow-hidden rounded-xl bg-surface">
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Building, zone or alert" className="h-14 w-full border-b border-line px-5 text-base outline-none" />
            <div className="max-h-96 overflow-y-auto p-2">
              {foundBuildings.map((b) => (
                <SearchRow key={b.id} title={b.name} note={`${b.id}, ${b.zone}`} value={`${b.currentDailyLitres.toLocaleString()} L/day`} onClick={() => {
                  setSelectedBuildingId(b.id);
                  setCurrentPage('buildings');
                  closeSearch();
                }} />
              ))}
              {foundAlerts.map((a) => (
                <SearchRow key={a.id} title={RULE_LABEL[a.rule]} note={a.buildingName} value={a.severity} onClick={() => {
                  setSelectedAlertId(a.id);
                  setCurrentPage('alerts');
                  closeSearch();
                }} />
              ))}
              {foundBuildings.length + foundAlerts.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-ink-3">{q ? `Nothing matches "${query}"` : 'Type a building name, zone or alert'}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {toastMessage && (
        <div role="status" className="animate-fade-in fixed inset-x-4 bottom-6 z-50 mx-auto w-fit rounded-lg bg-ink px-4 py-3 text-sm text-on-ink">
          {toastMessage}
        </div>
      )}
    </header>
  );
};

const SearchRow: React.FC<{ title: string; note: string; value: string; onClick: () => void }> = ({ title, note, value, onClick }) => (
  <button onClick={onClick} className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2 text-left hover:bg-page">
    <span className="min-w-0">
      <span className="block truncate text-sm">{title}</span>
      <span className="block truncate text-[13px] text-ink-3">{note}</span>
    </span>
    <span className="whitespace-nowrap text-[13px] tabular-nums text-ink-2">{value}</span>
  </button>
);

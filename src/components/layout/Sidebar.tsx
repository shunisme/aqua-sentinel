import React from 'react';
import { useApp } from '../../context/AppContext';
import { NavigationPage } from '../../types';
import {
  LayoutDashboard,
  Building2,
  LineChart,
  AlertTriangle,
  ClipboardList,
  Wrench,
  Settings,
  ChevronLeft,
  ChevronRight,
  User,
  Radio,
} from 'lucide-react';
import { AquaSentinelLogo } from '../common/AquaSentinelLogo';

interface SidebarProps {
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  setCollapsed,
}) => {
  const { currentPage, setCurrentPage, alerts, inspections, currentUser, residentReports } = useApp();

  const residentBuildingId = currentUser.assignedBuildingId || 'BLD-102';

  // Badges calculation scoped by role
  const relevantAlerts = currentUser.role === 'resident'
    ? alerts.filter((a) => a.buildingId === residentBuildingId)
    : alerts;

  const activeAlertsCount = relevantAlerts.filter(
    (a) => a.status !== 'Resolved' && a.status !== 'False Positive'
  ).length;

  const relevantInspections = currentUser.role === 'resident'
    ? inspections.filter((i) => i.buildingId === residentBuildingId)
    : inspections;

  const openInspectionsCount = relevantInspections.filter(
    (i) => i.status !== 'Verified' && i.status !== 'False Positive' && i.status !== 'Closed Without Repair'
  ).length;

  const residentTicketsCount = residentReports.filter(
    (r) => r.buildingId === residentBuildingId
  ).length;

  // Adaptive nav items based on role
  const navItems: Array<{
    id: NavigationPage;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number | string;
    badgeStyle?: string;
  }> = [];

  if (currentUser.role === 'resident') {
    navItems.push(
      {
        id: 'resident_portal',
        label: 'My building',
        icon: User,
        badge: residentTicketsCount > 0 ? residentTicketsCount : undefined,
      },
      {
        id: 'monitoring',
        label: 'Water monitoring',
        icon: LineChart,
        badge: activeAlertsCount > 0 ? activeAlertsCount : undefined,
      },
      {
        id: 'maintenance',
        label: 'Maintenance and repairs',
        icon: Wrench,
        badge: openInspectionsCount > 0 ? openInspectionsCount : undefined,
      }
    );
  } else if (currentUser.role === 'technician') {
    navItems.push(
      {
        id: 'technician_view',
        label: 'Work orders',
        icon: Wrench,
        badge: openInspectionsCount > 0 ? openInspectionsCount : undefined,
      },
      { id: 'sensors', label: 'Sensors', icon: Radio },
      { id: 'maintenance', label: 'Maintenance history', icon: ClipboardList },
      { id: 'monitoring', label: 'Water monitoring', icon: LineChart },
      { id: 'buildings', label: 'Buildings', icon: Building2 }
    );
  } else {
    // Admin: Full campus overview and management
    navItems.push(
      { id: 'sensors', label: 'Sensors', icon: Radio },
      { id: 'overview', label: 'Water usage', icon: LayoutDashboard },
      { id: 'buildings', label: 'Buildings', icon: Building2 },
      { id: 'monitoring', label: 'Water monitoring', icon: LineChart },
      {
        id: 'alerts',
        label: 'Leak alerts',
        icon: AlertTriangle,
        badge: activeAlertsCount > 0 ? activeAlertsCount : undefined,
      },
      {
        id: 'queue',
        label: 'Inspection queue',
        icon: ClipboardList,
        badge: openInspectionsCount > 0 ? openInspectionsCount : undefined,
      },
      { id: 'maintenance', label: 'Maintenance', icon: Wrench },
      { id: 'settings', label: 'Settings', icon: Settings }
    );
  }

  return (
    <aside
      className={`fixed top-0 left-0 z-30 h-screen transition-[width] duration-200 bg-white text-[#0F172A] flex flex-col border-r border-[#E2E8F0] select-none ${
        collapsed ? 'w-16' : 'w-60'
      }`}
    >
      {/* Brand */}
      <div className={`h-16 flex items-center ${collapsed ? 'justify-center' : 'justify-between'} px-4`}>
        {!collapsed && (
          <button
            className="flex items-center gap-3 min-w-0 cursor-pointer"
            onClick={() => setCurrentPage(currentUser.role === 'resident' ? 'resident_portal' : currentUser.role === 'technician' ? 'technician_view' : 'sensors')}
            title="Home"
          >
            <AquaSentinelLogo size="sm" showText={false} />
            <span className="text-[15px] font-medium text-[#0F172A] truncate">Aqua Sentinel</span>
          </button>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 pt-2 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setCurrentPage(item.id)}
              className={`w-full h-9 flex items-center gap-3 px-3 rounded-lg text-sm transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#F1F5F9] text-[#0F172A] font-medium'
                  : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
              } ${collapsed ? 'justify-center px-0' : ''}`}
              title={collapsed ? item.label : undefined}
            >
              <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-[#0F172A]' : 'text-[#64748B]'}`} />
              {!collapsed && <span className="flex-1 text-left truncate">{item.label}</span>}
              {!collapsed && item.badge !== undefined && (
                <span className="font-mono text-xs text-[#64748B] tabular-nums">{item.badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Signed in as */}
      <div className={`border-t border-[#E2E8F0] ${collapsed ? 'py-4 flex justify-center' : 'px-4 py-4'}`}>
        {collapsed ? (
          <span className="w-8 h-8 rounded-full bg-[#F1F5F9] text-[#0F172A] text-xs font-medium flex items-center justify-center">
            {currentUser.avatarInitials}
          </span>
        ) : (
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[#F1F5F9] text-[#0F172A] text-xs font-medium flex items-center justify-center flex-shrink-0">
              {currentUser.avatarInitials}
            </span>
            <div className="min-w-0">
              <p className="text-[13px] text-[#0F172A] truncate">{currentUser.name}</p>
              <p className="text-xs text-[#64748B] truncate">{currentUser.roleTitle}</p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

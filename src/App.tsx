import React, { useEffect, useRef, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { LoginPage } from './components/auth/LoginPage';
import { SensorsPage } from './components/sensors/SensorsPage';
import { OverviewPage } from './components/overview/OverviewPage';
import { BuildingsPage } from './components/buildings/BuildingsPage';
import { WaterMonitoringPage } from './components/monitoring/WaterMonitoringPage';
import { LeakAlertsPage } from './components/alerts/LeakAlertsPage';
import { InspectionQueuePage } from './components/inspections/InspectionQueuePage';
import { MaintenancePage } from './components/maintenance/MaintenancePage';
import { ImpactReportsPage } from './components/impact/ImpactReportsPage';
import { DataManagementPage } from './components/data/DataManagementPage';
import { SettingsPage } from './components/settings/SettingsPage';
import { ResidentPortalPage } from './components/resident/ResidentPortalPage';
import { TechnicianDashboardPage } from './components/technician/TechnicianDashboardPage';
import { CreateInspectionModal } from './components/maintenance/CreateInspectionModal';
import { DemoScenarioRunner } from './components/common/DemoScenarioRunner';
import { LandingPage } from './components/landing/LandingPage';
import { LivePreviewPage } from './components/preview/LivePreviewPage';
import { navigate, usePath } from './lib/router';
import { pageFromPath } from './lib/pages';

const MainLayout: React.FC = () => {
  const { currentPage, currentUser } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isCreateInspectionOpen, setIsCreateInspectionOpen] = useState(false);
  const [targetBuildingId, setTargetBuildingId] = useState<string | null>(null);
  const [targetAlertId, setTargetAlertId] = useState<string | null>(null);

  const handleOpenCreateInspection = (buildingId?: string, alertId?: string) => {
    setTargetBuildingId(buildingId || null);
    setTargetAlertId(alertId || null);
    setIsCreateInspectionOpen(true);
  };

  return (
    <div className="min-h-screen bg-page text-ink">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="flex min-h-screen min-w-0 flex-col lg:ml-60 print:ml-0">
        <Header onOpenCreateInspection={() => handleOpenCreateInspection()} onOpenMenu={() => setMenuOpen(true)} />

        <main key={currentPage} className="animate-fade-in w-full max-w-[1600px] flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-8">
          {currentPage === 'sensors' && (
            <SensorsPage onOpenCreateInspection={(bId, aId) => handleOpenCreateInspection(bId, aId)} />
          )}
          {currentPage === 'preview' && <LivePreviewPage />}
          {currentPage === 'overview' && (
            currentUser.role === 'resident' ? (
              <ResidentPortalPage />
            ) : (
              <OverviewPage onOpenCreateInspection={(bId, aId) => handleOpenCreateInspection(bId, aId)} />
            )
          )}
          {currentPage === 'buildings' && (
            currentUser.role === 'resident' ? (
              <ResidentPortalPage />
            ) : (
              <BuildingsPage onOpenCreateInspection={(bId) => handleOpenCreateInspection(bId)} />
            )
          )}
          {currentPage === 'monitoring' && <WaterMonitoringPage />}
          {currentPage === 'alerts' && (
            currentUser.role === 'resident' ? (
              <WaterMonitoringPage />
            ) : (
              <LeakAlertsPage
                onOpenCreateInspection={(bId, aId) => handleOpenCreateInspection(bId, aId)}
              />
            )
          )}
          {currentPage === 'queue' && (
            currentUser.role === 'resident' ? (
              <MaintenancePage onOpenCreateInspection={() => handleOpenCreateInspection()} />
            ) : (
              <InspectionQueuePage onOpenCreateInspection={(bId) => handleOpenCreateInspection(bId)} />
            )
          )}
          {currentPage === 'maintenance' && (
            <MaintenancePage onOpenCreateInspection={() => handleOpenCreateInspection()} />
          )}
          {(currentPage === 'impact' || currentPage === 'data') && (
            <OverviewPage onOpenCreateInspection={(bId, aId) => handleOpenCreateInspection(bId, aId)} />
          )}
          {currentPage === 'settings' && (
            currentUser.role === 'admin' ? (
              <SettingsPage />
            ) : (
              <p className="rounded-xl border border-line bg-white p-8 text-sm text-ink-2">Only facility admins can change settings</p>
            )
          )}
          {currentPage === 'resident_portal' && <ResidentPortalPage />}
          {currentPage === 'technician_view' && (
            <TechnicianDashboardPage
              onOpenCreateInspection={(bId) => handleOpenCreateInspection(bId)}
            />
          )}
        </main>

      </div>

      {/* Dispatch Inspection Ticket Modal */}
      <CreateInspectionModal
        isOpen={isCreateInspectionOpen}
        onClose={() => {
          setIsCreateInspectionOpen(false);
          setTargetBuildingId(null);
          setTargetAlertId(null);
        }}
        defaultBuildingId={targetBuildingId}
        defaultAlertId={targetAlertId}
      />

      {/* Walks one leak through the dashboard for a demo */}
      {currentPage !== 'preview' && <DemoScenarioRunner />}
    </div>
  );
};

/** `/` is the website, `/signin` the sign-in page and `/app/<page>` the dashboard. */
const Routes: React.FC = () => {
  const path = usePath();
  const { isAuthenticated, currentPage, setCurrentPage } = useApp();
  const inApp = path === '/app' || path.startsWith('/app/');
  const pageInPath = pageFromPath(path);

  // Keep the address and the current page in step, whichever of them changed.
  const settledPage = useRef(currentPage);
  useEffect(() => {
    if (!isAuthenticated) return;
    if (path === '/signin') {
      settledPage.current = currentPage;
      navigate(`/app/${currentPage}`, { replace: true });
    } else if (inApp && currentPage !== settledPage.current) {
      settledPage.current = currentPage;
      navigate(`/app/${currentPage}`, { replace: !pageInPath });
      window.scrollTo(0, 0);
    } else if (inApp && pageInPath && pageInPath !== currentPage) {
      settledPage.current = pageInPath;
      setCurrentPage(pageInPath);
    } else if (inApp && !pageInPath) {
      navigate(`/app/${currentPage}`, { replace: true });
    }
  }, [path, currentPage, isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps

  if (path === '/signin' || (inApp && !isAuthenticated)) return isAuthenticated ? null : <LoginPage />;
  return inApp ? <MainLayout /> : <LandingPage />;
};

export default function App() {
  return (
    <AppProvider>
      <Routes />
    </AppProvider>
  );
}

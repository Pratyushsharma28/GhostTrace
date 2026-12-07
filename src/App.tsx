/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { INITIAL_DEMO_SETTINGS } from './data/demoInvestigations';
import { DashboardPage } from './pages/DashboardPage';
import { ExposureGraphPage } from './pages/ExposureGraphPage';
import { HistoryPage } from './pages/HistoryPage';
import { InvestigationDetailsPage } from './pages/InvestigationDetailsPage';
import { NewInvestigationPage } from './pages/NewInvestigationPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { osintService } from './services/osintService';
import {
  ActivityEvent,
  CreateInvestigationInput,
  FindingRemediationStatus,
  InvestigationRecord,
  InvestigationStatus,
  PageId,
  WorkspaceSettings,
} from './types/osint';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [investigations, setInvestigations] = useState<InvestigationRecord[]>([]);
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [settings, setSettings] = useState<WorkspaceSettings>(INITIAL_DEMO_SETTINGS);
  const [selectedId, setSelectedId] = useState<string>('inv-demo-001');

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [createdNotice, setCreatedNotice] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [invList, actList, wsSettings] = await Promise.all([
        osintService.listInvestigations(),
        osintService.listRecentActivity(),
        osintService.getSettings(),
      ]);
      setInvestigations(invList);
      setActivities(actList);
      setSettings(wsSettings);
      setSelectedId((prev) =>
        invList.length > 0 && invList.some((i) => i.id === prev)
          ? prev
          : invList[0]?.id ?? ''
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load demo workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const selectedInvestigation = useMemo(
    () => investigations.find((item) => item.id === selectedId) ?? investigations[0] ?? null,
    [investigations, selectedId]
  );

  const handleOpenInvestigation = (id: string) => {
    setCreatedNotice(null);
    setSelectedId(id);
    setActivePage('investigation-details');
  };

  const handleOpenGraph = (id: string) => {
    setSelectedId(id);
    setActivePage('exposure-graph');
  };

  const handleOpenReport = (id: string) => {
    setSelectedId(id);
    setActivePage('reports');
  };

  const handleCreateInvestigation = async (input: CreateInvestigationInput) => {
    const created = await osintService.createDemoInvestigation(input);
    const [updatedList, updatedActivities] = await Promise.all([
      osintService.listInvestigations(),
      osintService.listRecentActivity(),
    ]);
    setInvestigations(updatedList);
    setActivities(updatedActivities);
    setSelectedId(created.id);
    setCreatedNotice(
      `Demo investigation for ${created.targetDomain} created and saved to your local demo workspace.`
    );
    setActivePage('investigation-details');
  };

  const handleToggleArchive = async (id: string, nextStatus: InvestigationStatus) => {
    const updated = await osintService.updateInvestigationStatus(id, nextStatus);
    setInvestigations(updated);
  };

  const handleUpdateFindingStatus = async (
    investigationId: string,
    findingId: string,
    nextStatus: FindingRemediationStatus
  ) => {
    const updated = await osintService.updateFindingStatus(investigationId, findingId, nextStatus);
    const updatedActivities = await osintService.listRecentActivity();
    setInvestigations(updated);
    setActivities(updatedActivities);
  };

  const handleDeleteInvestigation = async (id: string) => {
    const [updated, updatedActivities] = await Promise.all([
      osintService.deleteInvestigation(id),
      osintService.listRecentActivity(),
    ]);
    setInvestigations(updated);
    setActivities(updatedActivities);
    setSelectedId((prev) => (prev === id ? updated[0]?.id ?? '' : prev));
  };

  const handleSaveSettings = async (next: WorkspaceSettings) => {
    const saved = await osintService.saveSettings(next);
    setSettings(saved);
  };

  const handleResetDemoData = async () => {
    setCreatedNotice(null);
    await osintService.resetDemoWorkspace();
    await loadWorkspace();
  };

  return (
    <AppShell
      activePage={activePage}
      onNavigate={(page) => {
        if (page !== 'investigation-details') setCreatedNotice(null);
        setActivePage(page);
      }}
      selectedInvestigation={selectedInvestigation}
      investigations={investigations}
      onSelectInvestigation={(id) => {
        setCreatedNotice(null);
        setSelectedId(id);
      }}
      workspaceName={settings.workspaceName}
    >
      {activePage === 'dashboard' && (
        <DashboardPage
          investigations={investigations}
          activities={activities}
          loading={loading}
          error={error}
          onRetry={loadWorkspace}
          onOpenInvestigation={handleOpenInvestigation}
          onOpenGraph={handleOpenGraph}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'new-investigation' && (
        <NewInvestigationPage
          defaultProfile={settings.defaultProfile}
          requireAuthTicketRef={settings.requireAuthTicketRef}
          onSubmit={handleCreateInvestigation}
          onCancel={() => setActivePage('dashboard')}
        />
      )}

      {activePage === 'investigation-details' && (
        <InvestigationDetailsPage
          investigation={selectedInvestigation}
          loading={loading}
          error={error}
          onRetry={loadWorkspace}
          successNotice={createdNotice}
          onDismissSuccess={() => setCreatedNotice(null)}
          onUpdateFindingStatus={handleUpdateFindingStatus}
          onOpenGraph={handleOpenGraph}
          onOpenReport={handleOpenReport}
          onNewInvestigation={() => setActivePage('new-investigation')}
        />
      )}

      {activePage === 'exposure-graph' && (
        <ExposureGraphPage
          investigation={selectedInvestigation}
          investigations={investigations}
          onSelectInvestigation={setSelectedId}
          onOpenInvestigation={handleOpenInvestigation}
          onNewInvestigation={() => setActivePage('new-investigation')}
        />
      )}

      {activePage === 'history' && (
        <HistoryPage
          investigations={investigations}
          loading={loading}
          error={error}
          onRetry={loadWorkspace}
          onOpenInvestigation={handleOpenInvestigation}
          onOpenGraph={handleOpenGraph}
          onOpenReport={handleOpenReport}
          onToggleArchive={handleToggleArchive}
          onDelete={handleDeleteInvestigation}
          onNewInvestigation={() => setActivePage('new-investigation')}
        />
      )}

      {activePage === 'reports' && (
        <ReportsPage
          investigation={selectedInvestigation}
          investigations={investigations}
          settings={settings}
          onSelectInvestigation={setSelectedId}
          onNewInvestigation={() => setActivePage('new-investigation')}
        />
      )}

      {activePage === 'settings' && (
        <SettingsPage
          settings={settings}
          onSaveSettings={handleSaveSettings}
          onResetDemoData={handleResetDemoData}
        />
      )}
    </AppShell>
  );
}

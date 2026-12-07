import React, { useState } from 'react';
import {
  FileText,
  GitFork,
  History,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  SearchCode,
  Settings as SettingsIcon,
  Shield,
  X,
} from 'lucide-react';
import { InvestigationRecord, PageId } from '../../types/osint';

interface AppShellProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  selectedInvestigation: InvestigationRecord | null;
  investigations: InvestigationRecord[];
  onSelectInvestigation: (id: string) => void;
  workspaceName: string;
  children: React.ReactNode;
}

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ReactNode;
  group: 'investigate' | 'workspace';
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    group: 'investigate',
  },
  {
    id: 'new-investigation',
    label: 'New Investigation',
    icon: <Plus className="w-4 h-4 shrink-0" />,
    group: 'investigate',
  },
  {
    id: 'investigation-details',
    label: 'Investigation Details',
    icon: <SearchCode className="w-4 h-4 shrink-0" />,
    group: 'investigate',
  },
  {
    id: 'exposure-graph',
    label: 'Exposure DNA',
    icon: <GitFork className="w-4 h-4 shrink-0" />,
    group: 'investigate',
  },
  {
    id: 'history',
    label: 'History',
    icon: <History className="w-4 h-4 shrink-0" />,
    group: 'workspace',
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: <FileText className="w-4 h-4 shrink-0" />,
    group: 'workspace',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: <SettingsIcon className="w-4 h-4 shrink-0" />,
    group: 'workspace',
  },
];

const PAGE_LABELS: Record<PageId, string> = {
  dashboard: 'Exposure Command',
  'new-investigation': 'New Investigation',
  'investigation-details': 'Investigation Details',
  'exposure-graph': 'Exposure DNA · Evidence Graph',
  history: 'Investigation Archive',
  reports: 'Exportable Briefs',
  settings: 'Workspace Settings',
};

export const AppShell: React.FC<AppShellProps> = ({
  activePage,
  onNavigate,
  selectedInvestigation,
  investigations,
  onSelectInvestigation,
  workspaceName,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const handleNav = (page: PageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const renderNavLinks = (group: 'investigate' | 'workspace', collapsed = false) =>
    NAV_ITEMS.filter((item) => item.group === group).map((item) => {
      const isActive = activePage === item.id;
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => handleNav(item.id)}
          title={collapsed ? item.label : undefined}
          aria-current={isActive ? 'page' : undefined}
          className={`relative w-full flex items-center ${
            collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
          } py-2 rounded-[4px] text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
            isActive
              ? 'bg-[#24251F] text-[#F4F4E9] border border-[#383A30] before:content-[""] before:absolute before:left-0 before:top-1 before:bottom-1 before:w-[2px] before:bg-[#C7FF35]'
              : 'text-[#A5A79B] hover:text-[#F4F4E9] hover:bg-[#191A16] border border-transparent'
          }`}
        >
          <span className={isActive ? 'text-[#C7FF35]' : 'text-[#76786D]'}>{item.icon}</span>
          {!collapsed && <span className="truncate">{item.label}</span>}
        </button>
      );
    });

  return (
    <div className="min-h-screen flex bg-[#10110E] text-[#F4F4E9]">
      {/* Desktop Left Sidebar */}
      <aside
        className={`no-print hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#383A30] bg-[#141511] transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64'
        }`}
      >
        {/* Brand Header + Collapse Toggle */}
        <div
          className={`h-14 flex items-center border-b border-[#383A30] shrink-0 ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => handleNav('dashboard')}
              className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C7FF35] rounded-[3px] cursor-pointer"
            >
              <div className="w-7 h-7 rounded-[3px] bg-[#C7FF35] flex items-center justify-center text-[#10110E] shrink-0">
                <Shield className="w-4 h-4 stroke-[2.25]" />
              </div>
              <div className="leading-none">
                <span className="font-display text-sm font-bold uppercase tracking-[0.06em] text-[#F4F4E9] whitespace-nowrap block">
                  GhostTrace
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#A5A79B] block mt-0.5">
                  OSINT Intel
                </span>
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-[3px] text-[#A5A79B] hover:text-[#C7FF35] hover:bg-[#24251F] transition-colors cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Main navigation">
          <div>
            {!sidebarCollapsed && (
              <div className="px-3 mb-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#76786D]">
                01 · Reconnaissance
              </div>
            )}
            <div className="space-y-1">{renderNavLinks('investigate', sidebarCollapsed)}</div>
          </div>

          <div>
            {!sidebarCollapsed && (
              <div className="px-3 mb-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#76786D]">
                02 · Governance
              </div>
            )}
            <div className="space-y-1">{renderNavLinks('workspace', sidebarCollapsed)}</div>
          </div>
        </nav>

        {/* Active Target Context & Demo Marker */}
        {!sidebarCollapsed ? (
          <div className="p-3.5 border-t border-[#383A30] space-y-3 bg-[#10110E]">
            {investigations.length > 0 && (
              <div>
                <label
                  htmlFor="sidebar-target-select"
                  className="block font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#A5A79B] mb-1.5"
                >
                  Active Demo Target
                </label>
                <select
                  id="sidebar-target-select"
                  value={selectedInvestigation?.id ?? ''}
                  onChange={(e) => onSelectInvestigation(e.target.value)}
                  className="w-full rounded-[4px] border border-[#383A30] bg-[#191A16] px-2.5 py-1.5 text-xs font-mono text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
                >
                  {investigations.map((inv) => (
                    <option key={inv.id} value={inv.id} className="bg-[#191A16]">
                      {inv.targetDomain} (DEMO)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="rounded-[4px] border border-[#383A30] border-l-2 border-l-[#C7FF35] bg-[#191A16] px-3 py-2 text-[11px] text-[#A5A79B] leading-relaxed">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#C7FF35]">
                Demo Data Mode
              </div>
              <p className="mt-1">
                Sample passive OSINT records only. Connect NitroStack MCP server-side for live runs.
              </p>
            </div>
          </div>
        ) : (
          <div className="p-2.5 border-t border-[#383A30] flex justify-center bg-[#10110E]">
            <span
              title="Demo Data Mode Active"
              className="text-[10px] font-mono font-semibold text-[#C7FF35] border border-[#C7FF35]/40 bg-[#191A16] px-1.5 py-0.5 rounded-[2px]"
            >
              DEMO
            </span>
          </div>
        )}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#10110E]/80"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[82vw] bg-[#141511] border-r border-[#383A30] flex flex-col h-full z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#383A30]">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-[3px] bg-[#C7FF35] flex items-center justify-center text-[#10110E]">
                  <Shield className="w-4 h-4 stroke-[2.25]" />
                </div>
                <span className="font-display text-sm font-bold uppercase tracking-[0.06em] text-[#F4F4E9]">
                  GhostTrace
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-[3px] text-[#A5A79B] hover:text-[#F4F4E9] hover:bg-[#24251F] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
              <div>
                <div className="px-3 mb-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#76786D]">
                  01 · Reconnaissance
                </div>
                <div className="space-y-1">{renderNavLinks('investigate')}</div>
              </div>
              <div>
                <div className="px-3 mb-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#76786D]">
                  02 · Governance
                </div>
                <div className="space-y-1">{renderNavLinks('workspace')}</div>
              </div>
            </nav>

            {investigations.length > 0 && (
              <div className="p-3.5 border-t border-[#383A30] bg-[#10110E]">
                <label
                  htmlFor="mobile-target-select"
                  className="block font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#A5A79B] mb-1.5"
                >
                  Active Demo Target
                </label>
                <select
                  id="mobile-target-select"
                  value={selectedInvestigation?.id ?? ''}
                  onChange={(e) => {
                    onSelectInvestigation(e.target.value);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full rounded-[4px] border border-[#383A30] bg-[#191A16] px-2.5 py-1.5 text-xs font-mono text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
                >
                  {investigations.map((inv) => (
                    <option key={inv.id} value={inv.id} className="bg-[#191A16]">
                      {inv.targetDomain} (DEMO)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ease-out ${
          sidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-64'
        }`}
      >
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 border-b border-[#383A30] bg-[#10110E]/95 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-[3px] text-[#A5A79B] hover:text-[#F4F4E9] hover:bg-[#24251F]"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="font-mono uppercase tracking-[0.1em] text-[#A5A79B] hidden sm:inline truncate max-w-[200px]">
                {workspaceName}
              </span>
              <span className="text-[#4E5144] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display text-sm font-semibold text-[#F4F4E9] truncate">
                {PAGE_LABELS[activePage]}
              </span>
              {(activePage === 'investigation-details' ||
                activePage === 'exposure-graph' ||
                activePage === 'reports') &&
                selectedInvestigation && (
                  <>
                    <span className="text-[#4E5144] hidden md:inline" aria-hidden="true">
                      ·
                    </span>
                    <span className="hidden md:inline font-mono text-xs text-[#C7FF35] truncate max-w-[220px]">
                      {selectedInvestigation.targetDomain}
                    </span>
                  </>
                )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#C7FF35] border border-[#C7FF35]/40 bg-[#191A16] px-2.5 py-1 rounded-[2px] whitespace-nowrap">
              DEMO
            </span>
            {activePage !== 'new-investigation' && (
              <button
                type="button"
                onClick={() => handleNav('new-investigation')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] bg-[#C7FF35] text-[#10110E] text-xs font-semibold hover:bg-[#D7FF6B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.25]" />
                New Investigation
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};

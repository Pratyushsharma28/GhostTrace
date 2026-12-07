import React, { useMemo, useState } from 'react';
import { ArrowUpRight, GitFork, RefreshCw, SearchCode, ShieldCheck } from 'lucide-react';
import {
  DemoNoticeStrip,
  EmptyState,
  ErrorState,
  MetricCard,
  SeverityTag,
  SortDirection,
  SortableHeader,
  TableSkeleton,
  Tooltip,
  formatDateTime,
  formatShortDate,
} from '../components/ui/Primitives';
import { ActivityEvent, InvestigationRecord, PageId, SeverityLevel } from '../types/osint';

interface DashboardPageProps {
  investigations: InvestigationRecord[];
  activities: ActivityEvent[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenInvestigation: (id: string) => void;
  onOpenGraph: (id: string) => void;
  onNavigate: (page: PageId) => void;
}

const SEVERITY_ORDER: SeverityLevel[] = ['critical', 'high', 'medium', 'low', 'info'];

const SEVERITY_COLORS: Record<
  SeverityLevel,
  { bar: string; hex: string; label: string; textClass: string }
> = {
  critical: { bar: 'bg-[#FF654F]', hex: '#FF654F', label: 'Critical', textClass: 'text-[#FF654F]' },
  high: { bar: 'bg-[#FFB547]', hex: '#FFB547', label: 'High', textClass: 'text-[#FFB547]' },
  medium: { bar: 'bg-[#C7FF35]', hex: '#C7FF35', label: 'Medium', textClass: 'text-[#C7FF35]' },
  low: { bar: 'bg-[#A5A79B]', hex: '#A5A79B', label: 'Low', textClass: 'text-[#D6D8CE]' },
  info: { bar: 'bg-[#76786D]', hex: '#76786D', label: 'Info', textClass: 'text-[#A5A79B]' },
};

type DashboardSortKey = 'targetDomain' | 'assets' | 'exposureScore' | 'completedAt';

function getScoreBarHex(score: number): string {
  if (score >= 65) return '#FF654F';
  if (score >= 40) return '#FFB547';
  return '#C7FF35';
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  investigations,
  activities,
  loading,
  error,
  onRetry,
  onOpenInvestigation,
  onOpenGraph,
  onNavigate,
}) => {
  const [selectedSeverity, setSelectedSeverity] = useState<SeverityLevel | 'all'>('all');
  const [sortKey, setSortKey] = useState<DashboardSortKey>('completedAt');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const stats = useMemo(() => {
    const active = investigations.filter((i) => i.status !== 'archived');
    const avgScore =
      active.length > 0
        ? Math.round(active.reduce((acc, cur) => acc + cur.exposureScore, 0) / active.length)
        : 0;
    const totalAssets = investigations.reduce((acc, cur) => acc + cur.assets.length, 0);
    const totalSubdomains = investigations.reduce(
      (acc, cur) =>
        acc + cur.assets.filter((a) => a.type === 'subdomain' || a.type === 'cloud_endpoint').length,
      0
    );
    const totalCerts = investigations.reduce((acc, cur) => acc + cur.certificates.length, 0);
    const allFindings = investigations.flatMap((inv) =>
      inv.findings.map((f) => ({ ...f, domain: inv.targetDomain, investigationId: inv.id }))
    );

    const bySeverity: Record<SeverityLevel, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0,
    };
    for (const f of allFindings) {
      bySeverity[f.severity] += 1;
    }

    const totalFindings = allFindings.length;
    const elevatedCount = bySeverity.critical + bySeverity.high;

    return {
      avgScore,
      totalAssets,
      totalSubdomains,
      totalCerts,
      totalFindings,
      elevatedCount,
      bySeverity,
      allFindings,
      activeCount: active.length,
    };
  }, [investigations]);

  const filteredTopFindings = useMemo(() => {
    const list =
      selectedSeverity === 'all'
        ? stats.allFindings
        : stats.allFindings.filter((f) => f.severity === selectedSeverity);
    return list.slice(0, 5);
  }, [stats.allFindings, selectedSeverity]);

  const sortedRecent = useMemo(() => {
    const copy = [...investigations];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'targetDomain') cmp = a.targetDomain.localeCompare(b.targetDomain);
      if (sortKey === 'assets') cmp = a.assets.length - b.assets.length;
      if (sortKey === 'exposureScore') cmp = a.exposureScore - b.exposureScore;
      if (sortKey === 'completedAt') cmp = a.completedAt.localeCompare(b.completedAt);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy.slice(0, 5);
  }, [investigations, sortKey, sortDir]);

  const handleSort = (key: DashboardSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'targetDomain' ? 'asc' : 'desc');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <DemoNoticeStrip />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-28 rounded-[4px] border border-[#383A30] bg-[#191A16] p-4 animate-pulse"
            />
          ))}
        </div>
        <TableSkeleton rows={4} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <DemoNoticeStrip />
        <ErrorState message={error} onRetry={onRetry} />
      </div>
    );
  }

  if (investigations.length === 0) {
    return (
      <div className="space-y-6">
        <DemoNoticeStrip />
        <EmptyState
          icon={<ShieldCheck className="w-5 h-5" />}
          title="No sample investigations in workspace"
          description="Create a new authorized passive OSINT demo investigation or restore the sample dataset from Settings."
          actionLabel="Start New Investigation"
          onAction={() => onNavigate('new-investigation')}
        />
      </div>
    );
  }

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const exposureTierLabel =
    stats.avgScore >= 65
      ? 'Elevated Exposure (Demo)'
      : stats.avgScore >= 40
      ? 'Moderate Exposure (Demo)'
      : 'Low Exposure (Demo)';

  // Multi-series segmented ring showing finding severity share across active arc
  const activeArcLength = (stats.avgScore / 100) * circumference;
  const ringSegments = (() => {
    if (stats.totalFindings === 0) {
      return [
        {
          key: 'default',
          color: '#C7FF35',
          length: activeArcLength,
          offset: 0,
        },
      ];
    }
    let cumulative = 0;
    return SEVERITY_ORDER.map((sev) => {
      const share = stats.bySeverity[sev] / stats.totalFindings;
      const segLength = share * activeArcLength;
      const offset = -cumulative;
      cumulative += segLength;
      return {
        key: sev,
        color: SEVERITY_COLORS[sev].hex,
        length: segLength,
        offset,
      };
    }).filter((s) => s.length > 0.5);
  })();

  return (
    <div className="space-y-6">
      {/* Editorial Masthead */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#383A30]">
        <div>
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C7FF35]">
            01 · EXPOSURE COMMAND
          </div>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-display font-bold tracking-tight text-[#F4F4E9]">
            External Footprint Intelligence
          </h1>
          <p className="mt-1 text-xs text-[#A5A79B]">
            Composite passive OSINT telemetry, DNS &amp; certificate posture, and evidence-backed risk scoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('exposure-graph')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[#383A30] bg-[#191A16] text-xs font-medium text-[#F4F4E9] hover:border-[#C7FF35] hover:text-[#C7FF35] transition-colors whitespace-nowrap cursor-pointer"
          >
            <GitFork className="w-3.5 h-3.5" />
            Exposure DNA
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[#383A30] bg-[#191A16] text-xs font-medium text-[#F4F4E9] hover:border-[#C7FF35] hover:text-[#C7FF35] transition-colors whitespace-nowrap cursor-pointer"
          >
            Export Briefs
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <DemoNoticeStrip />

      {/* Top KPI Row */}
      <section aria-label="Key posture metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Overall Exposure Index (Demo)"
          value={`${stats.avgScore} / 100`}
          detail={exposureTierLabel}
          tooltip="Sample weighted score derived from passive DNS/DMARC posture, expired or expiring certificates, and exposed subdomain naming."
          accent
        />
        <MetricCard
          label="Assets Discovered (Demo)"
          value={stats.totalAssets}
          detail={`${stats.totalSubdomains} subdomains & endpoints · ${stats.totalCerts} certs`}
          tooltip="Root domains, subdomains, mail exchangers, and cloud aliases observed via passive DNS and CT logs."
        />
        <MetricCard
          label="Exposure Findings"
          value={stats.totalFindings}
          detail={`${stats.elevatedCount} Critical or High priority`}
          tooltip="Passive configuration and exposure observations requiring security review."
        />
        <MetricCard
          label="Active Investigations"
          value={stats.activeCount}
          detail="Sample authorized passive engagements"
        />
      </section>

      {/* Asymmetric Exposure Score Hero + Severity Distribution Matrix */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Exposure Index Focal Block */}
        <div className="lg:col-span-5 rounded-[4px] border border-[#383A30] border-t-2 border-t-[#C7FF35] bg-[#191A16] gt-grid-surface p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A5A79B]">
                Composite Risk Index
              </span>
              <Tooltip content="Higher numbers indicate a broader externally observable passive footprint or unresolved DNS/certificate hygiene advisories in sample data.">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#10110E] bg-[#C7FF35] px-2 py-0.5 rounded-[2px]">
                  DEMO INDEX
                </span>
              </Tooltip>
            </div>
            <h2 className="text-lg font-display font-bold text-[#F4F4E9] mt-1.5">
              Exposure Score (Demo)
            </h2>
            <p className="text-xs text-[#A5A79B] mt-0.5">
              Weighted posture arc segmented by finding severity tier
            </p>
          </div>

          <div className="my-6 flex flex-col sm:flex-row items-center gap-6 bg-[#191A16]/90 border border-[#383A30] rounded-[4px] p-4">
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg className="w-36 h-36 -rotate-90" viewBox="0 0 124 124" aria-hidden="true">
                <circle
                  cx="62"
                  cy="62"
                  r={radius}
                  fill="none"
                  stroke="#24251F"
                  strokeWidth="10"
                />
                {ringSegments.map((seg) => (
                  <circle
                    key={seg.key}
                    cx="62"
                    cy="62"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="10"
                    strokeLinecap="butt"
                    strokeDasharray={`${seg.length} ${circumference}`}
                    strokeDashoffset={seg.offset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-5xl font-display font-bold text-[#C7FF35] tabular-nums leading-none">
                  {stats.avgScore}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#A5A79B] mt-1.5">
                  of 100
                </span>
              </div>
            </div>

            <div className="flex-1 w-full min-w-0 space-y-3">
              {investigations.slice(0, 4).map((inv) => {
                const barHex = getScoreBarHex(inv.exposureScore);
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => onOpenInvestigation(inv.id)}
                    className="w-full text-left space-y-1.5 group cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-mono text-[#F4F4E9] group-hover:text-[#C7FF35] transition-colors truncate">
                        {inv.targetDomain}
                      </span>
                      <span
                        className="font-mono font-semibold tabular-nums shrink-0"
                        style={{ color: barHex }}
                      >
                        {inv.exposureScore}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[#24251F] rounded-[1px] overflow-hidden">
                      <div
                        className="h-full rounded-[1px] transition-all duration-300"
                        style={{
                          width: `${inv.exposureScore}%`,
                          backgroundColor: barHex,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-[#383A30] flex items-center justify-between text-xs">
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#A5A79B]">
              {exposureTierLabel}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#C7FF35] hover:text-[#F4F4E9] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
            >
              Export Brief
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Severity Distribution & Priority Findings */}
        <div className="lg:col-span-7 rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A5A79B]">
                Signal Breakdown
              </div>
              <h2 className="text-lg font-display font-bold text-[#F4F4E9] mt-1">
                Severity Distribution &amp; Recent Findings (Demo)
              </h2>
              <p className="text-xs text-[#A5A79B] mt-0.5">
                Select any severity tier to isolate matching passive OSINT observations
              </p>
            </div>
            {selectedSeverity !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedSeverity('all')}
                className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#C7FF35] hover:text-[#F4F4E9] transition-colors cursor-pointer"
              >
                Clear filter
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {SEVERITY_ORDER.map((sev) => {
              const count = stats.bySeverity[sev];
              const pct = stats.totalFindings > 0 ? Math.round((count / stats.totalFindings) * 100) : 0;
              const isSelected = selectedSeverity === sev;
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSelectedSeverity(isSelected ? 'all' : sev)}
                  className={`w-full text-left group rounded-[4px] px-3 py-2 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#24251F] border-[#C7FF35]/60'
                      : 'border-transparent hover:bg-[#24251F]/60 hover:border-[#383A30]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className={`font-mono text-[11px] font-semibold uppercase tracking-[0.1em] ${SEVERITY_COLORS[sev].textClass}`}>
                      {SEVERITY_COLORS[sev].label}
                    </span>
                    <span className="font-mono text-[#F4F4E9] tabular-nums">
                      {count} <span className="text-[#A5A79B]">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-[1px] bg-[#10110E] overflow-hidden">
                    <div
                      className={`h-full rounded-[1px] transition-all duration-300 ${SEVERITY_COLORS[sev].bar}`}
                      style={{ width: `${Math.max(pct, count > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Filtered Priority Observations */}
          <div className="mt-5 pt-4 border-t border-[#383A30]">
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                {selectedSeverity === 'all'
                  ? 'Recent Passive Findings'
                  : `Filtered: ${SEVERITY_COLORS[selectedSeverity].label} Findings`}
              </span>
              <span className="text-xs font-mono text-[#A5A79B] tabular-nums">
                Showing {filteredTopFindings.length}
              </span>
            </div>

            {filteredTopFindings.length === 0 ? (
              <p className="text-xs text-[#A5A79B] py-2">
                No sample findings match this severity level.
              </p>
            ) : (
              <div className="divide-y divide-[#383A30]/70">
                {filteredTopFindings.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenInvestigation(item.investigationId)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#24251F] rounded-[3px] px-2 -mx-2 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F4F4E9] truncate">{item.title}</div>
                      <div className="text-[11px] text-[#A5A79B] font-mono truncate mt-0.5">
                        {item.affectedAsset} · {item.source}
                      </div>
                    </div>
                    <SeverityTag severity={item.severity} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Recent Investigations & Activity Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Investigations Table */}
        <div className="lg:col-span-8 rounded-[4px] border border-[#383A30] bg-[#191A16] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#383A30] flex items-center justify-between gap-4">
            <div>
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A5A79B]">
                02 · Target Ledger
              </div>
              <h2 className="text-base font-display font-bold text-[#F4F4E9] mt-0.5">
                Recent Investigations (Demo)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#C7FF35] hover:text-[#F4F4E9] whitespace-nowrap transition-colors cursor-pointer"
            >
              View Archive →
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#383A30] bg-[#24251F]">
                  <th className="py-2.5 px-4">
                    <SortableHeader
                      label="Target Domain"
                      active={sortKey === 'targetDomain'}
                      direction={sortDir}
                      onSort={() => handleSort('targetDomain')}
                    />
                  </th>
                  <th className="py-2.5 px-4">
                    <SortableHeader
                      label="Assets"
                      active={sortKey === 'assets'}
                      direction={sortDir}
                      onSort={() => handleSort('assets')}
                    />
                  </th>
                  <th className="py-2.5 px-4">
                    <SortableHeader
                      label="Exposure"
                      active={sortKey === 'exposureScore'}
                      direction={sortDir}
                      onSort={() => handleSort('exposureScore')}
                    />
                  </th>
                  <th className="py-2.5 px-4">
                    <SortableHeader
                      label="Completed"
                      active={sortKey === 'completedAt'}
                      direction={sortDir}
                      onSort={() => handleSort('completedAt')}
                    />
                  </th>
                  <th className="py-2.5 px-4 text-right font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#383A30]/70 text-xs">
                {sortedRecent.map((inv) => {
                  const scoreHex = getScoreBarHex(inv.exposureScore);
                  return (
                    <tr
                      key={inv.id}
                      onClick={() => onOpenInvestigation(inv.id)}
                      className="hover:bg-[#24251F]/80 transition-colors h-12 cursor-pointer"
                    >
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenInvestigation(inv.id);
                          }}
                          className="font-mono font-semibold text-[#F4F4E9] hover:text-[#C7FF35] transition-colors text-left cursor-pointer"
                        >
                          {inv.targetDomain}
                        </button>
                        <div className="text-[11px] text-[#A5A79B]">
                          {inv.organizationName} · DEMO
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#F4F4E9] tabular-nums">
                        {inv.assets.length}
                      </td>
                      <td
                        className="py-2.5 px-4 font-mono font-semibold tabular-nums"
                        style={{ color: scoreHex }}
                      >
                        {inv.exposureScore} / 100
                      </td>
                      <td className="py-2.5 px-4 text-[#A5A79B] whitespace-nowrap tabular-nums">
                        {formatShortDate(inv.completedAt)}
                      </td>
                      <td
                        className="py-2.5 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenInvestigation(inv.id)}
                            title="Inspect Details"
                            aria-label={`Inspect ${inv.targetDomain}`}
                            className="p-1.5 rounded-[3px] border border-[#383A30] bg-[#141511] text-[#F4F4E9] hover:text-[#10110E] hover:bg-[#C7FF35] hover:border-[#C7FF35] transition-colors cursor-pointer"
                          >
                            <SearchCode className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenGraph(inv.id)}
                            title="Open Exposure DNA"
                            aria-label={`Open Exposure DNA for ${inv.targetDomain}`}
                            className="p-1.5 rounded-[3px] border border-[#383A30] bg-[#141511] text-[#F4F4E9] hover:text-[#10110E] hover:bg-[#C7FF35] hover:border-[#C7FF35] transition-colors cursor-pointer"
                          >
                            <GitFork className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Investigation Activity Feed */}
        <div className="lg:col-span-4 rounded-[4px] border border-[#383A30] bg-[#191A16] flex flex-col">
          <div className="px-5 py-4 border-b border-[#383A30] flex items-center justify-between">
            <div>
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A5A79B]">
                03 · Audit Stream
              </div>
              <h2 className="text-base font-display font-bold text-[#F4F4E9] mt-0.5">
                Investigation Activity
              </h2>
            </div>
            <button
              type="button"
              onClick={onRetry}
              aria-label="Refresh demo workspace"
              title="Refresh demo activity"
              className="p-1.5 rounded-[3px] border border-[#383A30] text-[#A5A79B] hover:text-[#C7FF35] hover:border-[#C7FF35] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#383A30]/70 px-5 flex-1">
            {activities.length === 0 ? (
              <p className="py-6 text-xs text-[#A5A79B]">
                No recent demo activity recorded yet.
              </p>
            ) : (
              activities.slice(0, 5).map((act, idx) => {
                const targetExists = investigations.some((i) => i.id === act.investigationId);
                return (
                  <button
                    key={act.id}
                    type="button"
                    disabled={!targetExists}
                    onClick={() => targetExists && onOpenInvestigation(act.investigationId)}
                    className="w-full text-left py-3.5 px-2 -mx-2 rounded-[3px] hover:bg-[#24251F] disabled:opacity-70 disabled:cursor-default transition-colors cursor-pointer block"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#A5A79B]">
                      <span className="font-mono text-[#C7FF35] truncate">
                        {String(idx + 1).padStart(2, '0')} · {act.domain}
                      </span>
                      <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                        {formatDateTime(act.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#F4F4E9] leading-relaxed">{act.action}</p>
                    <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#A5A79B]">
                      {act.actor} · Demo Audit Log
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Archive, Calendar, FileText, GitFork, History, Search, SearchCode, Trash2 } from 'lucide-react';
import {
  ConfirmDialog,
  DemoNoticeStrip,
  EmptyState,
  ErrorState,
  SortDirection,
  SortableHeader,
  TableSkeleton,
  formatShortDate,
} from '../components/ui/Primitives';
import { InvestigationRecord, InvestigationStatus, SeverityLevel } from '../types/osint';

interface HistoryPageProps {
  investigations: InvestigationRecord[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenInvestigation: (id: string) => void;
  onOpenGraph: (id: string) => void;
  onOpenReport: (id: string) => void;
  onToggleArchive: (id: string, nextStatus: InvestigationStatus) => void;
  onDelete: (id: string) => void;
  onNewInvestigation: () => void;
}

type HistorySortKey =
  | 'targetDomain'
  | 'authorizationRef'
  | 'status'
  | 'exposureScore'
  | 'findings'
  | 'completedAt';

type DatePreset = 'all' | '24h' | '7d' | '30d' | 'custom';

function getScoreHex(score: number): string {
  if (score >= 65) return '#FF654F';
  if (score >= 40) return '#FFB547';
  return '#C7FF35';
}

export const HistoryPage: React.FC<HistoryPageProps> = ({
  investigations,
  loading,
  error,
  onRetry,
  onOpenInvestigation,
  onOpenGraph,
  onOpenReport,
  onToggleArchive,
  onDelete,
  onNewInvestigation,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InvestigationStatus>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | 'elevated' | 'moderate' | 'low'>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | SeverityLevel>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortKey, setSortKey] = useState<HistorySortKey>('completedAt');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [pendingDelete, setPendingDelete] = useState<InvestigationRecord | null>(null);

  const hasActiveFilters =
    query.trim().length > 0 ||
    statusFilter !== 'all' ||
    riskFilter !== 'all' ||
    severityFilter !== 'all' ||
    datePreset !== 'all';

  const resetAllFilters = () => {
    setQuery('');
    setStatusFilter('all');
    setRiskFilter('all');
    setSeverityFilter('all');
    setDatePreset('all');
    setDateFrom('');
    setDateTo('');
  };

  const handleSort = (key: HistorySortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'targetDomain' || key === 'authorizationRef' ? 'asc' : 'desc');
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nowMs = Date.now();
    const list = investigations.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (riskFilter === 'elevated' && inv.exposureScore < 60) return false;
      if (riskFilter === 'moderate' && (inv.exposureScore < 40 || inv.exposureScore >= 60)) return false;
      if (riskFilter === 'low' && inv.exposureScore >= 40) return false;

      if (severityFilter !== 'all' && !inv.findings.some((f) => f.severity === severityFilter)) {
        return false;
      }

      if (datePreset !== 'all') {
        const completedMs = new Date(inv.completedAt).getTime();
        if (datePreset === '24h' && nowMs - completedMs > 24 * 60 * 60 * 1000) return false;
        if (datePreset === '7d' && nowMs - completedMs > 7 * 24 * 60 * 60 * 1000) return false;
        if (datePreset === '30d' && nowMs - completedMs > 30 * 24 * 60 * 60 * 1000) return false;
        if (datePreset === 'custom') {
          const day = inv.completedAt.slice(0, 10);
          if (dateFrom && day < dateFrom) return false;
          if (dateTo && day > dateTo) return false;
        }
      }

      if (!q) return true;
      return (
        inv.targetDomain.toLowerCase().includes(q) ||
        inv.organizationName.toLowerCase().includes(q) ||
        inv.investigator.toLowerCase().includes(q) ||
        inv.authorizationRef.toLowerCase().includes(q) ||
        inv.authorizedEmails.some((e) => e.toLowerCase().includes(q))
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'targetDomain') cmp = a.targetDomain.localeCompare(b.targetDomain);
      if (sortKey === 'authorizationRef') cmp = a.authorizationRef.localeCompare(b.authorizationRef);
      if (sortKey === 'status') cmp = a.status.localeCompare(b.status);
      if (sortKey === 'exposureScore') cmp = a.exposureScore - b.exposureScore;
      if (sortKey === 'findings') cmp = a.findings.length - b.findings.length;
      if (sortKey === 'completedAt') cmp = a.completedAt.localeCompare(b.completedAt);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [
    investigations,
    query,
    statusFilter,
    riskFilter,
    severityFilter,
    datePreset,
    dateFrom,
    dateTo,
    sortKey,
    sortDir,
  ]);

  return (
    <div className="space-y-6">
      {/* Editorial Masthead */}
      <div className="pb-4 border-b border-[#383A30]">
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C7FF35]">
          05 · INVESTIGATION ARCHIVE
        </div>
        <h1 className="mt-1.5 text-2xl sm:text-3xl font-display font-bold tracking-tight text-[#F4F4E9]">
          Searchable OSINT Engagement Ledger
        </h1>
        <p className="mt-1 text-xs text-[#A5A79B]">
          Filter historical passive investigations by domain, severity, risk tier, and authorization window.
        </p>
      </div>

      <DemoNoticeStrip />

      {/* Search & Filter Toolbar */}
      <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#A5A79B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search domain, organization, email, or auth ticket..."
              aria-label="Search investigation history"
              className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] pl-9 pr-3 py-2 text-xs text-[#F4F4E9] placeholder:text-[#76786D] focus:border-[#C7FF35] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 rounded-[4px] border border-[#383A30] bg-[#10110E]">
              {(['all', 'completed', 'in_review', 'archived'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === status
                      ? 'bg-[#C7FF35] text-[#10110E] font-semibold'
                      : 'text-[#A5A79B] hover:text-[#F4F4E9]'
                  }`}
                >
                  {status === 'all'
                    ? 'All'
                    : status === 'in_review'
                    ? 'In Review'
                    : status.charAt(0).toUpperCase() + status.slice(1)}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by finding severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'all' | SeverityLevel)}
              className="rounded-[4px] border border-[#383A30] bg-[#10110E] px-2.5 py-1.5 text-xs text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
            >
              <option value="all">All Severities</option>
              <option value="critical">Has Critical Finding</option>
              <option value="high">Has High Finding</option>
              <option value="medium">Has Medium Finding</option>
              <option value="low">Has Low Finding</option>
              <option value="info">Has Info Finding</option>
            </select>

            <select
              aria-label="Filter by exposure score tier"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as typeof riskFilter)}
              className="rounded-[4px] border border-[#383A30] bg-[#10110E] px-2.5 py-1.5 text-xs text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
            >
              <option value="all">All Risk Tiers</option>
              <option value="elevated">Elevated (60+)</option>
              <option value="moderate">Moderate (40–59)</option>
              <option value="low">Low (&lt; 40)</option>
            </select>

            <div className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#383A30] bg-[#10110E] px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#A5A79B] shrink-0" />
              <select
                aria-label="Filter by completion date"
                value={datePreset}
                onChange={(e) => setDatePreset(e.target.value as DatePreset)}
                className="bg-transparent text-xs text-[#F4F4E9] focus:outline-none"
              >
                <option value="all" className="bg-[#191A16]">All Dates</option>
                <option value="24h" className="bg-[#191A16]">Last 24 Hours</option>
                <option value="7d" className="bg-[#191A16]">Last 7 Days</option>
                <option value="30d" className="bg-[#191A16]">Last 30 Days</option>
                <option value="custom" className="bg-[#191A16]">Custom Range</option>
              </select>
            </div>
          </div>
        </div>

        {(datePreset === 'custom' || hasActiveFilters) && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#383A30] text-xs">
            {datePreset === 'custom' ? (
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-[#A5A79B]">
                  <span>From</span>
                  <input
                    type="date"
                    aria-label="From date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="rounded-[3px] border border-[#383A30] bg-[#10110E] px-2.5 py-1 text-xs font-mono text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-[#A5A79B]">
                  <span>To</span>
                  <input
                    type="date"
                    aria-label="To date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="rounded-[3px] border border-[#383A30] bg-[#10110E] px-2.5 py-1 text-xs font-mono text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
                  />
                </label>
              </div>
            ) : (
              <span className="font-mono text-[11px] text-[#A5A79B] tabular-nums">
                Showing {filtered.length} of {investigations.length} demo investigations
              </span>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="font-mono text-[11px] uppercase tracking-[0.08em] font-semibold text-[#C7FF35] hover:text-[#F4F4E9] transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<History className="w-5 h-5" />}
          title="No matching investigations found"
          description={
            hasActiveFilters
              ? 'Try clearing your search query or adjusting the date, severity, status, and risk tier filters.'
              : 'Your investigation history is empty. Start a new authorized passive OSINT demo investigation.'
          }
          actionLabel={hasActiveFilters ? 'Reset Filters' : 'New Investigation'}
          onAction={() => {
            if (hasActiveFilters) {
              resetAllFilters();
            } else {
              onNewInvestigation();
            }
          }}
        />
      ) : (
        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#383A30] bg-[#24251F]">
                  <th className="py-2.5 px-4">
                    <SortableHeader
                      label="Target & Scope"
                      active={sortKey === 'targetDomain'}
                      direction={sortDir}
                      onSort={() => handleSort('targetDomain')}
                    />
                  </th>
                  <th className="py-2.5 px-4">
                    <SortableHeader
                      label="Auth Ref"
                      active={sortKey === 'authorizationRef'}
                      direction={sortDir}
                      onSort={() => handleSort('authorizationRef')}
                    />
                  </th>
                  <th className="py-2.5 px-4">
                    <SortableHeader
                      label="Status"
                      active={sortKey === 'status'}
                      direction={sortDir}
                      onSort={() => handleSort('status')}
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
                      label="Findings"
                      active={sortKey === 'findings'}
                      direction={sortDir}
                      onSort={() => handleSort('findings')}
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
                {filtered.map((inv) => {
                  const scoreHex = getScoreHex(inv.exposureScore);
                  return (
                    <tr
                      key={inv.id}
                      onClick={() => onOpenInvestigation(inv.id)}
                      className="hover:bg-[#24251F]/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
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
                        <div className="text-[11px] text-[#A5A79B] mt-0.5">
                          {inv.organizationName} · {inv.investigator} · DEMO
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[#F4F4E9] whitespace-nowrap">
                        {inv.authorizationRef}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-mono text-[11px] font-semibold uppercase tracking-[0.06em] ${
                            inv.status === 'completed'
                              ? 'text-[#C7FF35]'
                              : inv.status === 'in_review'
                              ? 'text-[#FFB547]'
                              : 'text-[#A5A79B]'
                          }`}
                        >
                          {inv.status === 'in_review'
                            ? 'In Review'
                            : inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
                        </span>
                      </td>
                      <td
                        className="py-3 px-4 font-mono font-semibold tabular-nums whitespace-nowrap"
                        style={{ color: scoreHex }}
                      >
                        {inv.exposureScore} / 100
                      </td>
                      <td className="py-3 px-4 font-mono text-[#F4F4E9] tabular-nums">
                        {inv.findings.length}
                      </td>
                      <td className="py-3 px-4 text-[#A5A79B] tabular-nums whitespace-nowrap">
                        {formatShortDate(inv.completedAt)}
                      </td>
                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenInvestigation(inv.id)}
                            title="Inspect Investigation Details"
                            aria-label={`Inspect ${inv.targetDomain}`}
                            className="p-1.5 rounded-[3px] border border-[#383A30] bg-[#141511] text-[#F4F4E9] hover:text-[#10110E] hover:bg-[#C7FF35] hover:border-[#C7FF35] transition-colors cursor-pointer"
                          >
                            <SearchCode className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenGraph(inv.id)}
                            title="Open Interactive Graph"
                            aria-label={`Open graph for ${inv.targetDomain}`}
                            className="p-1.5 rounded-[3px] border border-[#383A30] bg-[#141511] text-[#F4F4E9] hover:text-[#10110E] hover:bg-[#C7FF35] hover:border-[#C7FF35] transition-colors cursor-pointer"
                          >
                            <GitFork className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenReport(inv.id)}
                            title="View Report"
                            aria-label={`Open report for ${inv.targetDomain}`}
                            className="p-1.5 rounded-[3px] border border-[#383A30] bg-[#141511] text-[#F4F4E9] hover:text-[#10110E] hover:bg-[#C7FF35] hover:border-[#C7FF35] transition-colors cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onToggleArchive(
                                inv.id,
                                inv.status === 'archived' ? 'completed' : 'archived'
                              )
                            }
                            title={
                              inv.status === 'archived' ? 'Restore from Archive' : 'Archive Record'
                            }
                            aria-label={
                              inv.status === 'archived'
                                ? `Restore ${inv.targetDomain}`
                                : `Archive ${inv.targetDomain}`
                            }
                            className="p-1.5 rounded-[3px] border border-[#383A30] bg-[#141511] text-[#F4F4E9] hover:text-[#10110E] hover:bg-[#FFB547] hover:border-[#FFB547] transition-colors cursor-pointer"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(inv)}
                            title="Remove Demo Record"
                            aria-label={`Delete ${inv.targetDomain}`}
                            className="p-1.5 rounded-[3px] border border-[#383A30] bg-[#141511] text-[#A5A79B] hover:text-[#10110E] hover:bg-[#FF654F] hover:border-[#FF654F] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Remove Demo Investigation Record?"
        description={
          pendingDelete
            ? `This will permanently remove the sample investigation for ${pendingDelete.targetDomain} from your local demo workspace. You can restore all default demo records anytime from Settings.`
            : ''
        }
        confirmLabel="Remove Record"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onDelete(pendingDelete.id);
            setPendingDelete(null);
          }
        }}
      />
    </div>
  );
};

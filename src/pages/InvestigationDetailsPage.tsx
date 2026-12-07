import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  FileText,
  GitFork,
  Globe,
  Lock,
  Network,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { RemediationPanel } from '../components/investigation/RemediationPanel';
import { RiskAnalysisPanel } from '../components/investigation/RiskAnalysisPanel';
import {
  DemoNoticeStrip,
  EmptyState,
  ErrorState,
  SeverityTag,
  SortDirection,
  SortableHeader,
  TableSkeleton,
  formatDateTime,
} from '../components/ui/Primitives';
import {
  FindingRemediationStatus,
  InvestigationRecord,
  InvestigationTab,
  SeverityLevel,
} from '../types/osint';
import { computeRiskAnalysis } from '../utils/riskAnalysis';

interface InvestigationDetailsPageProps {
  investigation: InvestigationRecord | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  successNotice?: string | null;
  onDismissSuccess?: () => void;
  onUpdateFindingStatus: (
    investigationId: string,
    findingId: string,
    nextStatus: FindingRemediationStatus
  ) => Promise<void>;
  onOpenGraph: (id: string) => void;
  onOpenReport: (id: string) => void;
  onNewInvestigation: () => void;
}

const TABS: { id: InvestigationTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'assets', label: 'Assets' },
  { id: 'dns', label: 'DNS Records' },
  { id: 'subdomains', label: 'Subdomains' },
  { id: 'certificates', label: 'Certificates' },
  { id: 'findings', label: 'Exposure Findings' },
  { id: 'risk_analysis', label: 'Risk Analysis' },
  { id: 'remediation', label: 'Remediation' },
];

const SEVERITY_ORDER: SeverityLevel[] = ['critical', 'high', 'medium', 'low', 'info'];

const SEVERITY_RANK: Record<SeverityLevel, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  info: 1,
};

const SEVERITY_BAR_CLASS: Record<SeverityLevel, { bar: string; label: string; textClass: string }> = {
  critical: { bar: 'bg-[#FF654F]', label: 'Critical', textClass: 'text-[#FF654F]' },
  high: { bar: 'bg-[#FFB547]', label: 'High', textClass: 'text-[#FFB547]' },
  medium: { bar: 'bg-[#C7FF35]', label: 'Medium', textClass: 'text-[#C7FF35]' },
  low: { bar: 'bg-[#A5A79B]', label: 'Low', textClass: 'text-[#D6D8CE]' },
  info: { bar: 'bg-[#76786D]', label: 'Info', textClass: 'text-[#A5A79B]' },
};

const REMEDIATION_LABEL: Record<FindingRemediationStatus, { label: string; textClass: string }> = {
  open: { label: 'Open', textClass: 'text-[#A5A79B]' },
  under_review: { label: 'Under Review', textClass: 'text-[#FFB547]' },
  resolved: { label: 'Resolved', textClass: 'text-[#C7FF35]' },
};

type AssetSortKey = 'hostname' | 'type' | 'lastObserved' | 'exposureLevel';
type DnsSortKey = 'host' | 'recordType' | 'ttl' | 'observedAt';
type SubdomainSortKey = 'hostname' | 'firstSeen' | 'lastObserved' | 'exposureLevel';

export const InvestigationDetailsPage: React.FC<InvestigationDetailsPageProps> = ({
  investigation,
  loading = false,
  error = null,
  onRetry,
  successNotice,
  onDismissSuccess,
  onUpdateFindingStatus,
  onOpenGraph,
  onOpenReport,
  onNewInvestigation,
}) => {
  const [activeTab, setActiveTab] = useState<InvestigationTab>('overview');

  const [assetQuery, setAssetQuery] = useState('');
  const [assetTypeFilter, setAssetTypeFilter] = useState<string>('ALL');
  const [assetSortKey, setAssetSortKey] = useState<AssetSortKey>('exposureLevel');
  const [assetSortDir, setAssetSortDir] = useState<SortDirection>('desc');

  const [dnsQuery, setDnsQuery] = useState('');
  const [dnsTypeFilter, setDnsTypeFilter] = useState<string>('ALL');
  const [dnsSortKey, setDnsSortKey] = useState<DnsSortKey>('recordType');
  const [dnsSortDir, setDnsSortDir] = useState<SortDirection>('asc');

  const [subdomainQuery, setSubdomainQuery] = useState('');
  const [subdomainExposureFilter, setSubdomainExposureFilter] = useState<SeverityLevel | 'all'>('all');
  const [subdomainSortKey, setSubdomainSortKey] = useState<SubdomainSortKey>('exposureLevel');
  const [subdomainSortDir, setSubdomainSortDir] = useState<SortDirection>('desc');

  const [certQuery, setCertQuery] = useState('');
  const [certStatusFilter, setCertStatusFilter] = useState<'all' | 'valid' | 'expiring_soon' | 'expired'>('all');

  const [findingQuery, setFindingQuery] = useState('');
  const [findingSeverityFilter, setFindingSeverityFilter] = useState<SeverityLevel | 'all'>('all');
  const [findingStatusFilter, setFindingStatusFilter] = useState<'all' | FindingRemediationStatus>('all');
  const [focusedFindingId, setFocusedFindingId] = useState<string | null>(null);

  const [updatingFindingId, setUpdatingFindingId] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab('overview');
    setAssetQuery('');
    setAssetTypeFilter('ALL');
    setDnsQuery('');
    setDnsTypeFilter('ALL');
    setSubdomainQuery('');
    setSubdomainExposureFilter('all');
    setCertQuery('');
    setCertStatusFilter('all');
    setFindingQuery('');
    setFindingSeverityFilter('all');
    setFindingStatusFilter('all');
    setFocusedFindingId(null);
    setMutationError(null);
  }, [investigation?.id]);

  const handleAssetSort = (key: AssetSortKey) => {
    if (assetSortKey === key) {
      setAssetSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setAssetSortKey(key);
      setAssetSortDir(key === 'exposureLevel' || key === 'lastObserved' ? 'desc' : 'asc');
    }
  };

  const handleDnsSort = (key: DnsSortKey) => {
    if (dnsSortKey === key) {
      setDnsSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setDnsSortKey(key);
      setDnsSortDir(key === 'observedAt' ? 'desc' : 'asc');
    }
  };

  const handleSubdomainSort = (key: SubdomainSortKey) => {
    if (subdomainSortKey === key) {
      setSubdomainSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSubdomainSortKey(key);
      setSubdomainSortDir(key === 'hostname' ? 'asc' : 'desc');
    }
  };

  const filteredAssets = useMemo(() => {
    if (!investigation) return [];
    const q = assetQuery.trim().toLowerCase();
    const list = investigation.assets.filter((a) => {
      if (assetTypeFilter !== 'ALL' && a.type !== assetTypeFilter) return false;
      if (!q) return true;
      return (
        a.hostname.toLowerCase().includes(q) ||
        (a.resolvedIp ?? '').toLowerCase().includes(q) ||
        (a.provider ?? '').toLowerCase().includes(q) ||
        a.source.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (assetSortKey === 'hostname') cmp = a.hostname.localeCompare(b.hostname);
      if (assetSortKey === 'type') cmp = a.type.localeCompare(b.type);
      if (assetSortKey === 'lastObserved') cmp = a.lastObserved.localeCompare(b.lastObserved);
      if (assetSortKey === 'exposureLevel') {
        cmp = SEVERITY_RANK[a.exposureLevel] - SEVERITY_RANK[b.exposureLevel];
      }
      return assetSortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [investigation, assetQuery, assetTypeFilter, assetSortKey, assetSortDir]);

  const dnsTypesAvailable = useMemo(() => {
    if (!investigation) return ['ALL'];
    const types = Array.from(new Set(investigation.dnsRecords.map((r) => r.recordType)));
    return ['ALL', ...types];
  }, [investigation]);

  const filteredDns = useMemo(() => {
    if (!investigation) return [];
    const q = dnsQuery.trim().toLowerCase();
    const list = investigation.dnsRecords.filter((r) => {
      if (dnsTypeFilter !== 'ALL' && r.recordType !== dnsTypeFilter) return false;
      if (!q) return true;
      return (
        r.host.toLowerCase().includes(q) ||
        r.value.toLowerCase().includes(q) ||
        (r.source ?? '').toLowerCase().includes(q) ||
        (r.postureNote ?? '').toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (dnsSortKey === 'host') cmp = a.host.localeCompare(b.host);
      if (dnsSortKey === 'recordType') cmp = a.recordType.localeCompare(b.recordType);
      if (dnsSortKey === 'ttl') cmp = a.ttl - b.ttl;
      if (dnsSortKey === 'observedAt') cmp = a.observedAt.localeCompare(b.observedAt);
      return dnsSortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [investigation, dnsQuery, dnsTypeFilter, dnsSortKey, dnsSortDir]);

  const allSubdomains = useMemo(() => {
    if (!investigation) return [];
    return investigation.assets.filter(
      (a) => a.type === 'subdomain' || a.type === 'cloud_endpoint'
    );
  }, [investigation]);

  const filteredSubdomains = useMemo(() => {
    const q = subdomainQuery.trim().toLowerCase();
    const list = allSubdomains.filter((s) => {
      if (subdomainExposureFilter !== 'all' && s.exposureLevel !== subdomainExposureFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.hostname.toLowerCase().includes(q) ||
        (s.resolvedIp ?? '').toLowerCase().includes(q) ||
        (s.provider ?? '').toLowerCase().includes(q) ||
        s.source.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (subdomainSortKey === 'hostname') cmp = a.hostname.localeCompare(b.hostname);
      if (subdomainSortKey === 'firstSeen') cmp = a.firstSeen.localeCompare(b.firstSeen);
      if (subdomainSortKey === 'lastObserved') cmp = a.lastObserved.localeCompare(b.lastObserved);
      if (subdomainSortKey === 'exposureLevel') {
        cmp = SEVERITY_RANK[a.exposureLevel] - SEVERITY_RANK[b.exposureLevel];
      }
      return subdomainSortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [allSubdomains, subdomainQuery, subdomainExposureFilter, subdomainSortKey, subdomainSortDir]);

  const filteredCerts = useMemo(() => {
    if (!investigation) return [];
    const q = certQuery.trim().toLowerCase();
    return investigation.certificates.filter((c) => {
      if (certStatusFilter !== 'all' && c.status !== certStatusFilter) return false;
      if (!q) return true;
      return (
        c.commonName.toLowerCase().includes(q) ||
        c.issuer.toLowerCase().includes(q) ||
        c.ctLogSource.toLowerCase().includes(q) ||
        c.sanEntries.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [investigation, certStatusFilter, certQuery]);

  const filteredFindings = useMemo(() => {
    if (!investigation) return [];
    const q = findingQuery.trim().toLowerCase();
    return investigation.findings.filter((f) => {
      if (findingSeverityFilter !== 'all' && f.severity !== findingSeverityFilter) return false;
      const remStatus = f.remediationStatus ?? 'open';
      if (findingStatusFilter !== 'all' && remStatus !== findingStatusFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.affectedAsset.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.source.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q) ||
        f.evidenceSnippet.toLowerCase().includes(q)
      );
    });
  }, [investigation, findingSeverityFilter, findingStatusFilter, findingQuery]);

  const riskAnalysis = useMemo(
    () => (investigation ? computeRiskAnalysis(investigation) : null),
    [investigation]
  );

  const severityBreakdown = useMemo(() => {
    const counts: Record<SeverityLevel, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0,
    };
    if (!investigation) return counts;
    for (const f of investigation.findings) {
      counts[f.severity] += 1;
    }
    return counts;
  }, [investigation]);

  const handleFindingStatusChange = async (
    findingId: string,
    nextStatus: FindingRemediationStatus
  ) => {
    if (!investigation) return;
    setMutationError(null);
    setUpdatingFindingId(findingId);
    try {
      await onUpdateFindingStatus(investigation.id, findingId, nextStatus);
    } catch (err) {
      setMutationError(
        err instanceof Error ? err.message : 'Unable to update finding remediation status.'
      );
    } finally {
      setUpdatingFindingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <DemoNoticeStrip />
        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 space-y-4">
          <div className="h-6 w-64 rounded-[2px] bg-[#24251F] animate-pulse" />
          <div className="h-4 w-96 max-w-full rounded-[2px] bg-[#24251F] animate-pulse" />
          <div className="pt-3 border-t border-[#383A30] flex gap-2">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div key={idx} className="h-8 w-24 rounded-[2px] bg-[#24251F] animate-pulse" />
            ))}
          </div>
        </div>
        <TableSkeleton rows={5} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <DemoNoticeStrip />
        <ErrorState
          title="Unable to load investigation workspace"
          message={error}
          onRetry={onRetry}
        />
      </div>
    );
  }

  if (!investigation) {
    return (
      <div className="space-y-6">
        <DemoNoticeStrip />
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title="No investigation selected"
          description="Select a sample investigation from the sidebar or start a new authorized passive OSINT demo investigation."
          actionLabel="Start New Investigation"
          onAction={onNewInvestigation}
        />
      </div>
    );
  }

  const getTabCount = (tabId: InvestigationTab): number | null => {
    switch (tabId) {
      case 'assets':
        return investigation.assets.length;
      case 'dns':
        return investigation.dnsRecords.length;
      case 'subdomains':
        return allSubdomains.length;
      case 'certificates':
        return investigation.certificates.length;
      case 'findings':
        return investigation.findings.length;
      case 'remediation':
        return riskAnalysis ? riskAnalysis.openCount + riskAnalysis.underReviewCount : null;
      default:
        return null;
    }
  };

  const statusText =
    investigation.status === 'in_review'
      ? 'In Review'
      : investigation.status.charAt(0).toUpperCase() + investigation.status.slice(1);
  const statusColorClass =
    investigation.status === 'completed'
      ? 'text-[#C7FF35]'
      : investigation.status === 'in_review'
      ? 'text-[#FFB547]'
      : 'text-[#A5A79B]';

  const authStatus = investigation.authorizationStatus ?? 'verified';
  const authLabel =
    authStatus === 'verified' ? 'Authorized (Documented)' : 'Pending Authorization Review';
  const lastUpdated = investigation.updatedAt ?? investigation.completedAt;

  return (
    <div className="space-y-6">
      {successNotice && (
        <div
          role="status"
          className="rounded-[4px] border border-[#C7FF35]/50 border-l-2 border-l-[#C7FF35] bg-[#191A16] px-4 py-3 text-xs text-[#F4F4E9] flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#C7FF35] shrink-0" />
            <span>{successNotice}</span>
          </div>
          {onDismissSuccess && (
            <button
              type="button"
              onClick={onDismissSuccess}
              aria-label="Dismiss success notice"
              className="p-1 rounded-[3px] text-[#A5A79B] hover:text-[#F4F4E9] hover:bg-[#24251F] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {mutationError && (
        <ErrorState
          title="Unable to save remediation change"
          message={mutationError}
          onRetry={() => setMutationError(null)}
        />
      )}

      {investigation.isDemo ? (
        <DemoNoticeStrip
          context={`DEMO RECORD — Illustrative sample dataset for ${investigation.targetDomain}. Clearly separated from live verified findings until connected to your backend NitroStack MCP server.`}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#C7FF35]/40 border-l-2 border-l-[#C7FF35] bg-[#191A16] px-4 py-2.5 text-xs text-[#F4F4E9]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#C7FF35] shrink-0" />
            <span>
              <strong className="font-mono uppercase tracking-[0.08em] text-[#C7FF35]">
                VERIFIED LIVE RECORD
              </strong>{' '}
              · Passive OSINT artifacts retrieved via server-side NitroStack MCP proxy.
            </span>
          </div>
        </div>
      )}

      {/* Comprehensive Workspace Header */}
      <section className="rounded-[4px] border border-[#383A30] border-t-2 border-t-[#C7FF35] bg-[#191A16] p-5">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-5">
          <div className="space-y-3 min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#F4F4E9] font-mono tracking-tight truncate">
                {investigation.targetDomain}
              </h1>
              <span
                className={`font-mono text-[10px] font-semibold uppercase tracking-[0.12em] px-2 py-0.5 rounded-[2px] ${
                  investigation.isDemo
                    ? 'bg-[#C7FF35] text-[#10110E]'
                    : 'border border-[#C7FF35] text-[#C7FF35] bg-[#10110E]'
                }`}
              >
                {investigation.isDemo ? 'DEMO SAMPLE DATA' : 'LIVE VERIFIED'}
              </span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-2.5 text-xs pt-1">
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#A5A79B]">
                  Investigation ID
                </dt>
                <dd className="font-mono text-[#F4F4E9] mt-0.5 tabular-nums">{investigation.id}</dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#A5A79B]">
                  Status
                </dt>
                <dd className={`font-medium mt-0.5 ${statusColorClass}`}>
                  {statusText}
                  <span className="text-[#A5A79B] font-normal"> · {investigation.organizationName}</span>
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#A5A79B]">
                  Authorization
                </dt>
                <dd className="text-[#F4F4E9] mt-0.5">
                  <span className="text-[#C7FF35] font-medium">{authLabel}</span>
                  <span className="text-[#A5A79B] font-mono"> ({investigation.authorizationRef})</span>
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#A5A79B]">
                  Last Updated
                </dt>
                <dd className="font-mono text-[#F4F4E9] mt-0.5 tabular-nums">
                  {formatDateTime(lastUpdated)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-3.5 py-2 rounded-[4px] border border-[#383A30] bg-[#10110E] flex items-center gap-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#A5A79B]">
                {investigation.isDemo ? 'Exposure Index (Demo)' : 'Exposure Index'}
              </span>
              <span className="font-mono text-lg font-bold text-[#C7FF35] tabular-nums">
                {riskAnalysis ? riskAnalysis.residualScore : investigation.exposureScore} / 100
              </span>
            </div>

            <button
              type="button"
              onClick={() => onOpenGraph(investigation.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[4px] border border-[#383A30] bg-[#24251F] text-xs font-medium text-[#F4F4E9] hover:border-[#C7FF35] hover:text-[#C7FF35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GitFork className="w-3.5 h-3.5" />
              Exposure DNA
            </button>

            <button
              type="button"
              onClick={() => onOpenReport(investigation.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[4px] bg-[#C7FF35] text-[#10110E] text-xs font-semibold hover:bg-[#D7FF6B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Export Report
            </button>
          </div>
        </div>

        {/* 8 Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Investigation workspace sections"
          className="mt-5 flex items-center gap-1.5 overflow-x-auto border-t border-[#383A30] pt-3"
        >
          {TABS.map((tab) => {
            const count = getTabCount(tab.id);
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-[4px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#C7FF35] text-[#10110E] font-semibold'
                    : 'text-[#A5A79B] hover:text-[#F4F4E9] hover:bg-[#24251F]'
                }`}
              >
                <span>{tab.label}</span>
                {count !== null && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isActive ? 'text-[#10110E]/80' : 'text-[#76786D]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Transparent Score & Severity Breakdown Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <section className="lg:col-span-5 rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-display font-bold text-[#F4F4E9]">
                    Transparent Exposure Score {investigation.isDemo ? '(Demo)' : ''}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('risk_analysis')}
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#C7FF35] hover:text-[#F4F4E9] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    Inspect formula
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-[#A5A79B] mt-0.5">
                  Weighted combination of findings, DNS posture, cert lifecycle, and subdomain breadth
                </p>
              </div>

              <div className="flex items-baseline gap-4 py-2">
                <div className="text-5xl font-display font-bold text-[#C7FF35] tabular-nums leading-none">
                  {riskAnalysis?.residualScore ?? investigation.exposureScore}
                  <span className="text-base font-mono font-normal text-[#A5A79B]"> / 100</span>
                </div>
                {riskAnalysis && riskAnalysis.residualScore < riskAnalysis.calculatedScore && (
                  <span className="text-xs text-[#C7FF35] font-mono tabular-nums">
                    Baseline {riskAnalysis.calculatedScore} → Residual {riskAnalysis.residualScore}
                  </span>
                )}
              </div>

              {riskAnalysis && (
                <div className="space-y-2 pt-3 border-t border-[#383A30] text-xs">
                  {riskAnalysis.factors.map((f) => (
                    <div key={f.id} className="flex items-center justify-between gap-3">
                      <span className="text-[#A5A79B]">{f.label}</span>
                      <span className="font-mono text-[#F4F4E9] tabular-nums">
                        {f.points} / {f.maxPoints} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-7 rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-display font-bold text-[#F4F4E9]">
                    Severity Breakdown ({investigation.findings.length} Findings)
                  </h2>
                  <p className="text-xs text-[#A5A79B] mt-0.5">
                    Select any tier to inspect matching evidence and remediation status
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFindingSeverityFilter('all');
                    setActiveTab('findings');
                  }}
                  className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#C7FF35] hover:text-[#F4F4E9] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  All Findings
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2.5">
                {SEVERITY_ORDER.map((sev) => {
                  const count = severityBreakdown[sev];
                  const total = investigation.findings.length;
                  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                  return (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => {
                        setFindingSeverityFilter(sev);
                        setFindingQuery('');
                        setActiveTab('findings');
                      }}
                      className="w-full text-left rounded-[4px] px-2.5 py-1.5 -mx-2.5 hover:bg-[#24251F] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className={`font-mono text-[11px] font-semibold uppercase tracking-[0.1em] ${SEVERITY_BAR_CLASS[sev].textClass}`}>
                          {SEVERITY_BAR_CLASS[sev].label}
                        </span>
                        <span className="font-mono text-[#A5A79B] tabular-nums">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-[1px] bg-[#10110E] overflow-hidden">
                        <div
                          className={`h-full rounded-[1px] ${SEVERITY_BAR_CLASS[sev].bar}`}
                          style={{ width: `${Math.max(pct, count > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 space-y-5">
              <div>
                <h2 className="text-base font-display font-bold text-[#F4F4E9]">
                  Executive Summary {investigation.isDemo ? '(Demo)' : ''}
                </h2>
                <p className="mt-2 text-sm text-[#F4F4E9]/90 leading-relaxed">
                  {investigation.executiveSummary}
                </p>
              </div>

              <div className="pt-4 border-t border-[#383A30]">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-display font-bold text-[#F4F4E9]">
                    Priority Exposure Findings
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('findings')}
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#C7FF35] hover:text-[#F4F4E9] inline-flex items-center gap-1 cursor-pointer"
                  >
                    Inspect all
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {investigation.findings.length === 0 ? (
                  <p className="text-xs text-[#A5A79B] py-2">
                    No exposure findings recorded in this engagement.
                  </p>
                ) : (
                  <div className="divide-y divide-[#383A30]/70">
                    {investigation.findings.slice(0, 4).map((finding) => {
                      const remStatus = REMEDIATION_LABEL[finding.remediationStatus ?? 'open'];
                      return (
                        <button
                          key={finding.id}
                          type="button"
                          onClick={() => {
                            setFindingSeverityFilter('all');
                            setFindingStatusFilter('all');
                            setFindingQuery('');
                            setFocusedFindingId(finding.id);
                            setActiveTab('findings');
                          }}
                          className="w-full text-left py-3 px-2 -mx-2 rounded-[3px] hover:bg-[#24251F] flex items-start justify-between gap-4 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[#F4F4E9]">{finding.title}</div>
                            <div className="text-[11px] font-mono text-[#A5A79B] mt-1">
                              {finding.affectedAsset} · {finding.category} ·{' '}
                              <span className={remStatus.textClass}>{remStatus.label}</span>
                            </div>
                          </div>
                          <SeverityTag severity={finding.severity} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <aside className="lg:col-span-4 rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 space-y-4">
              <h2 className="text-sm font-display font-bold text-[#F4F4E9]">
                Authorized Engagement Scope
              </h2>

              <dl className="space-y-3 text-xs">
                <div className="flex justify-between gap-3 py-2 border-b border-[#383A30]">
                  <dt className="text-[#A5A79B]">Data Provenance</dt>
                  <dd className="font-mono font-semibold text-right text-[#C7FF35]">
                    {investigation.isDemo ? 'DEMO Sample Dataset' : 'Verified Live OSINT'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2 border-b border-[#383A30]">
                  <dt className="text-[#A5A79B]">Collection Profile</dt>
                  <dd className="font-mono text-[#F4F4E9] text-right">
                    {investigation.profile.replace(/_/g, ' ')}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2 border-b border-[#383A30]">
                  <dt className="text-[#A5A79B]">Authorization Status</dt>
                  <dd className="text-[#C7FF35] font-medium text-right">{authLabel}</dd>
                </div>
                <div className="flex justify-between gap-3 py-2 border-b border-[#383A30]">
                  <dt className="text-[#A5A79B]">Lead Investigator</dt>
                  <dd className="text-[#F4F4E9] text-right">{investigation.investigator}</dd>
                </div>
                <div className="py-2 border-b border-[#383A30]">
                  <dt className="text-[#A5A79B] mb-1.5">Authorized Email Scope</dt>
                  <dd className="space-y-1">
                    {investigation.authorizedEmails.map((email) => (
                      <div key={email} className="font-mono text-[#F4F4E9]">
                        {email}
                      </div>
                    ))}
                  </dd>
                </div>
                <div className="py-1">
                  <dt className="text-[#A5A79B] mb-1">Scope Notes</dt>
                  <dd className="text-[#F4F4E9] leading-relaxed">{investigation.scopeNotes}</dd>
                </div>
              </dl>
            </aside>
          </div>
        </div>
      )}

      {/* TAB 2: ASSETS */}
      {activeTab === 'assets' && (
        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] overflow-hidden">
          <div className="p-4 border-b border-[#383A30] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-display font-bold text-[#F4F4E9]">
                Discovered Domains &amp; Public Assets
              </h2>
              <p className="text-xs text-[#A5A79B] mt-0.5">
                Root domains, subdomains, mail exchangers, and cloud endpoints correlated from passive sources
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter by asset type"
                value={assetTypeFilter}
                onChange={(e) => setAssetTypeFilter(e.target.value)}
                className="rounded-[4px] border border-[#383A30] bg-[#10110E] px-2.5 py-1.5 text-xs text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
              >
                <option value="ALL">All Asset Types</option>
                <option value="root_domain">Root Domain</option>
                <option value="subdomain">Subdomain</option>
                <option value="cloud_endpoint">Cloud Endpoint</option>
                <option value="mail_exchange">Mail Exchange</option>
                <option value="nameserver">Nameserver</option>
              </select>

              <div className="relative w-full sm:w-60">
                <Search className="w-3.5 h-3.5 text-[#A5A79B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={assetQuery}
                  onChange={(e) => setAssetQuery(e.target.value)}
                  placeholder="Filter hostname, IP, or provider..."
                  aria-label="Filter discovered assets"
                  className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] pl-8 pr-3 py-1.5 text-xs text-[#F4F4E9] placeholder:text-[#76786D] focus:border-[#C7FF35] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {filteredAssets.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Server className="w-5 h-5" />}
                title="No assets match your filter"
                description="Clear the asset search query or type filter to inspect all observed hostnames."
                actionLabel="Reset Filters"
                onAction={() => {
                  setAssetQuery('');
                  setAssetTypeFilter('ALL');
                }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#383A30] bg-[#24251F]">
                    <th className="py-2.5 px-4">
                      <SortableHeader
                        label="Hostname / Asset"
                        active={assetSortKey === 'hostname'}
                        direction={assetSortDir}
                        onSort={() => handleAssetSort('hostname')}
                      />
                    </th>
                    <th className="py-2.5 px-4">
                      <SortableHeader
                        label="Asset Type"
                        active={assetSortKey === 'type'}
                        direction={assetSortDir}
                        onSort={() => handleAssetSort('type')}
                      />
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                      Resolved IP / ASN
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                      Passive Source
                    </th>
                    <th className="py-2.5 px-4">
                      <SortableHeader
                        label="Observed"
                        active={assetSortKey === 'lastObserved'}
                        direction={assetSortDir}
                        onSort={() => handleAssetSort('lastObserved')}
                      />
                    </th>
                    <th className="py-2.5 px-4">
                      <SortableHeader
                        label="Exposure"
                        active={assetSortKey === 'exposureLevel'}
                        direction={assetSortDir}
                        onSort={() => handleAssetSort('exposureLevel')}
                      />
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#383A30]/70 text-xs">
                  {filteredAssets.map((asset) => (
                    <tr key={asset.id} className="hover:bg-[#24251F]/70 h-12">
                      <td className="py-2.5 px-4 font-mono font-medium text-[#F4F4E9]">
                        <div>{asset.hostname}</div>
                        {asset.provider && (
                          <div className="text-[11px] font-sans font-normal text-[#A5A79B]">
                            {asset.provider}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-[#F4F4E9] capitalize whitespace-nowrap">
                        {asset.type.replace(/_/g, ' ')}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#F4F4E9] tabular-nums whitespace-nowrap">
                        {asset.resolvedIp ?? '—'}{' '}
                        <span className="text-[#A5A79B]">{asset.asn ? `(${asset.asn})` : ''}</span>
                      </td>
                      <td className="py-2.5 px-4 text-[#A5A79B]">{asset.source}</td>
                      <td className="py-2.5 px-4 font-mono text-[#A5A79B] tabular-nums whitespace-nowrap">
                        {asset.lastObserved}
                      </td>
                      <td className="py-2.5 px-4">
                        <SeverityTag severity={asset.exposureLevel} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DNS RECORDS */}
      {activeTab === 'dns' && (
        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] overflow-hidden">
          <div className="p-4 border-b border-[#383A30] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-display font-bold text-[#F4F4E9]">Passive DNS Records</h2>
              <p className="text-xs text-[#A5A79B] mt-0.5">
                Record type, observed value, passive source, and capture timestamp
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-52">
                <Search className="w-3.5 h-3.5 text-[#A5A79B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={dnsQuery}
                  onChange={(e) => setDnsQuery(e.target.value)}
                  placeholder="Search host, value, or source..."
                  aria-label="Search passive DNS records"
                  className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] pl-8 pr-3 py-1.5 text-xs text-[#F4F4E9] placeholder:text-[#76786D] focus:border-[#C7FF35] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-[4px] border border-[#383A30] bg-[#10110E]">
                {dnsTypesAvailable.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setDnsTypeFilter(type)}
                    className={`px-2.5 py-1 text-xs font-mono rounded-[3px] transition-colors cursor-pointer ${
                      dnsTypeFilter === type
                        ? 'bg-[#C7FF35] text-[#10110E] font-semibold'
                        : 'text-[#A5A79B] hover:text-[#F4F4E9]'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredDns.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Globe className="w-5 h-5" />}
                title="No DNS records match filters"
                description="Reset the search query or switch to ALL to view every captured passive DNS record."
                actionLabel="Show All Records"
                onAction={() => {
                  setDnsTypeFilter('ALL');
                  setDnsQuery('');
                }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#383A30] bg-[#24251F]">
                    <th className="py-2.5 px-4">
                      <SortableHeader
                        label="Host"
                        active={dnsSortKey === 'host'}
                        direction={dnsSortDir}
                        onSort={() => handleDnsSort('host')}
                      />
                    </th>
                    <th className="py-2.5 px-4">
                      <SortableHeader
                        label="Record Type"
                        active={dnsSortKey === 'recordType'}
                        direction={dnsSortDir}
                        onSort={() => handleDnsSort('recordType')}
                      />
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                      Value
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                      Source
                    </th>
                    <th className="py-2.5 px-4">
                      <SortableHeader
                        label="Timestamp"
                        active={dnsSortKey === 'observedAt'}
                        direction={dnsSortDir}
                        onSort={() => handleDnsSort('observedAt')}
                      />
                    </th>
                    <th className="py-2.5 px-4">
                      <SortableHeader
                        label="TTL"
                        active={dnsSortKey === 'ttl'}
                        direction={dnsSortDir}
                        onSort={() => handleDnsSort('ttl')}
                      />
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                      Posture Assessment
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#383A30]/70 text-xs">
                  {filteredDns.map((rec) => (
                    <tr key={rec.id} className="hover:bg-[#24251F]/70">
                      <td className="py-3 px-4 font-mono text-[#F4F4E9] whitespace-nowrap">
                        {rec.host}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-[#C7FF35] whitespace-nowrap">
                        {rec.recordType}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#F4F4E9] break-all max-w-sm">
                        {rec.value}
                      </td>
                      <td className="py-3 px-4 text-[#A5A79B] whitespace-nowrap">
                        {rec.source ?? 'Passive DNS Telemetry (Demo)'}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#A5A79B] tabular-nums whitespace-nowrap">
                        {formatDateTime(rec.observedAt)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#A5A79B] tabular-nums whitespace-nowrap">
                        {rec.ttl}s
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs ${
                            rec.flag === 'warning'
                              ? 'text-[#FF654F] font-medium'
                              : rec.flag === 'advisory'
                              ? 'text-[#FFB547] font-medium'
                              : 'text-[#A5A79B]'
                          }`}
                        >
                          {rec.postureNote ?? 'Observed'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SUBDOMAINS */}
      {activeTab === 'subdomains' && (
        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] overflow-hidden">
          <div className="p-4 border-b border-[#383A30] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-display font-bold text-[#F4F4E9]">
                Discovered Subdomains &amp; External Endpoints
              </h2>
              <p className="text-xs text-[#A5A79B] mt-0.5">
                Hostnames enumerated under {investigation.targetDomain} via CT logs and passive DNS
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter subdomains by exposure level"
                value={subdomainExposureFilter}
                onChange={(e) =>
                  setSubdomainExposureFilter(e.target.value as SeverityLevel | 'all')
                }
                className="rounded-[4px] border border-[#383A30] bg-[#10110E] px-2.5 py-1.5 text-xs text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
              >
                <option value="all">All Exposure Levels</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
                <option value="info">Info</option>
              </select>

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-[#A5A79B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={subdomainQuery}
                  onChange={(e) => setSubdomainQuery(e.target.value)}
                  placeholder="Filter subdomain or IP..."
                  aria-label="Filter discovered subdomains"
                  className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] pl-8 pr-3 py-1.5 text-xs text-[#F4F4E9] placeholder:text-[#76786D] focus:border-[#C7FF35] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {filteredSubdomains.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Network className="w-5 h-5" />}
                title={
                  allSubdomains.length === 0
                    ? 'No subdomains discovered for this domain'
                    : 'No subdomains match your filter'
                }
                description={
                  allSubdomains.length === 0
                    ? 'Passive CT log and DNS zone snapshots did not surface external subdomains in this dataset.'
                    : 'Clear the subdomain search query or exposure level filter to inspect all entries.'
                }
                actionLabel={allSubdomains.length > 0 ? 'Reset Filters' : undefined}
                onAction={
                  allSubdomains.length > 0
                    ? () => {
                        setSubdomainQuery('');
                        setSubdomainExposureFilter('all');
                      }
                    : undefined
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#383A30] bg-[#24251F]">
                    <th className="py-2.5 px-4">
                      <SortableHeader
                        label="Subdomain"
                        active={subdomainSortKey === 'hostname'}
                        direction={subdomainSortDir}
                        onSort={() => handleSubdomainSort('hostname')}
                      />
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                      Resolution &amp; Host
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                      Certificate SAN Coverage
                    </th>
                    <th className="py-2.5 px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                      Discovery Source
                    </th>
                    <th className="py-2.5 px-4">
                      <SortableHeader
                        label="First / Last Seen"
                        active={subdomainSortKey === 'lastObserved'}
                        direction={subdomainSortDir}
                        onSort={() => handleSubdomainSort('lastObserved')}
                      />
                    </th>
                    <th className="py-2.5 px-4">
                      <SortableHeader
                        label="Exposure"
                        active={subdomainSortKey === 'exposureLevel'}
                        direction={subdomainSortDir}
                        onSort={() => handleSubdomainSort('exposureLevel')}
                      />
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#383A30]/70 text-xs">
                  {filteredSubdomains.map((sub) => {
                    const matchedCert = investigation.certificates.find(
                      (c) =>
                        c.commonName === sub.hostname ||
                        c.sanEntries.includes(sub.hostname) ||
                        c.sanEntries.includes(`*.${investigation.targetDomain}`)
                    );
                    return (
                      <tr key={sub.id} className="hover:bg-[#24251F]/70">
                        <td className="py-3 px-4 font-mono font-medium text-[#F4F4E9]">
                          <div>{sub.hostname}</div>
                          <div className="text-[11px] font-sans text-[#A5A79B] capitalize">
                            {sub.type.replace(/_/g, ' ')}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#F4F4E9] tabular-nums">
                          <div>{sub.resolvedIp ?? 'Unresolved'}</div>
                          <div className="text-[11px] font-sans text-[#A5A79B]">
                            {sub.provider ?? 'Unknown Provider'} {sub.asn ? `· ${sub.asn}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {matchedCert ? (
                            <span
                              className={`text-xs font-medium ${
                                matchedCert.status === 'expired'
                                  ? 'text-[#FF654F]'
                                  : matchedCert.status === 'expiring_soon'
                                  ? 'text-[#FFB547]'
                                  : 'text-[#C7FF35]'
                              }`}
                            >
                              Covered ({matchedCert.commonName})
                            </span>
                          ) : (
                            <span className="text-[#A5A79B]">No CT SAN observed</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#A5A79B]">{sub.source}</td>
                        <td className="py-3 px-4 font-mono text-[#A5A79B] tabular-nums whitespace-nowrap">
                          {sub.firstSeen} → {sub.lastObserved}
                        </td>
                        <td className="py-3 px-4">
                          <SeverityTag severity={sub.exposureLevel} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CERTIFICATES */}
      {activeTab === 'certificates' && (
        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] overflow-hidden">
          <div className="p-4 border-b border-[#383A30] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-display font-bold text-[#F4F4E9]">
                Certificate Transparency Intelligence
              </h2>
              <p className="text-xs text-[#A5A79B] mt-0.5">
                Issuer, subject / SAN entries, validity window, and CT log source for{' '}
                {investigation.targetDomain}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-52">
                <Search className="w-3.5 h-3.5 text-[#A5A79B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={certQuery}
                  onChange={(e) => setCertQuery(e.target.value)}
                  placeholder="Search subject, issuer, SAN..."
                  aria-label="Search certificates"
                  className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] pl-8 pr-3 py-1.5 text-xs text-[#F4F4E9] placeholder:text-[#76786D] focus:border-[#C7FF35] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1 p-1 rounded-[4px] border border-[#383A30] bg-[#10110E]">
                {(['all', 'valid', 'expiring_soon', 'expired'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setCertStatusFilter(status)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer ${
                      certStatusFilter === status
                        ? 'bg-[#C7FF35] text-[#10110E] font-semibold'
                        : 'text-[#A5A79B] hover:text-[#F4F4E9]'
                    }`}
                  >
                    {status === 'all'
                      ? 'All'
                      : status === 'expiring_soon'
                      ? 'Expiring Soon'
                      : status.charAt(0).toUpperCase() + status.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredCerts.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Lock className="w-5 h-5" />}
                title="No CT certificates match current filters"
                description="Reset the certificate search or status filter to inspect every Certificate Transparency record."
                actionLabel="Show All Certificates"
                onAction={() => {
                  setCertStatusFilter('all');
                  setCertQuery('');
                }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#383A30] bg-[#24251F] font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                    <th className="py-2.5 px-4">Subject &amp; SANs</th>
                    <th className="py-2.5 px-4">Issuer</th>
                    <th className="py-2.5 px-4">Validity Window</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Source &amp; Serial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#383A30]/70 text-xs">
                  {filteredCerts.map((cert) => (
                    <tr key={cert.id} className="hover:bg-[#24251F]/70 align-top">
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-semibold text-[#F4F4E9]">
                          {cert.commonName}
                        </div>
                        <div className="text-[11px] font-mono text-[#A5A79B] mt-1 break-all">
                          SANs: {cert.sanEntries.join(', ')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-[#F4F4E9]">{cert.issuer}</td>
                      <td className="py-3.5 px-4 font-mono text-[#F4F4E9] tabular-nums whitespace-nowrap">
                        {cert.validFrom} → {cert.validTo}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`font-mono text-[11px] font-semibold uppercase tracking-[0.06em] ${
                            cert.status === 'valid'
                              ? 'text-[#C7FF35]'
                              : cert.status === 'expiring_soon'
                              ? 'text-[#FFB547]'
                              : 'text-[#FF654F]'
                          }`}
                        >
                          {cert.status === 'valid'
                            ? 'Valid'
                            : cert.status === 'expiring_soon'
                            ? 'Expiring Soon'
                            : 'Expired'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-[#F4F4E9]">{cert.ctLogSource}</div>
                        <div className="text-[11px] font-mono text-[#A5A79B] mt-0.5 tabular-nums">
                          {cert.serialFingerprint}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: EXPOSURE FINDINGS */}
      {activeTab === 'findings' && (
        <div className="space-y-4">
          <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-display font-bold text-[#F4F4E9]">
                Exposure Findings {investigation.isDemo ? '(Demo)' : ''}
              </h2>
              <p className="text-xs text-[#A5A79B] mt-0.5">
                Severity, description, passive evidence, confidence, source, and linked remediation
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-52">
                <Search className="w-3.5 h-3.5 text-[#A5A79B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={findingQuery}
                  onChange={(e) => setFindingQuery(e.target.value)}
                  placeholder="Filter findings or evidence..."
                  aria-label="Filter exposure findings"
                  className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] pl-8 pr-3 py-1.5 text-xs text-[#F4F4E9] placeholder:text-[#76786D] focus:border-[#C7FF35] focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter findings by remediation status"
                value={findingStatusFilter}
                onChange={(e) =>
                  setFindingStatusFilter(e.target.value as 'all' | FindingRemediationStatus)
                }
                className="rounded-[4px] border border-[#383A30] bg-[#10110E] px-2.5 py-1.5 text-xs text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="under_review">Under Review</option>
                <option value="resolved">Resolved</option>
              </select>

              <div className="flex flex-wrap items-center gap-1 p-1 rounded-[4px] border border-[#383A30] bg-[#10110E]">
                {(['all', 'critical', 'high', 'medium', 'low', 'info'] as const).map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setFindingSeverityFilter(sev)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-[3px] transition-colors capitalize cursor-pointer ${
                      findingSeverityFilter === sev
                        ? 'bg-[#C7FF35] text-[#10110E] font-semibold'
                        : 'text-[#A5A79B] hover:text-[#F4F4E9]'
                    }`}
                  >
                    {sev}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredFindings.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="w-5 h-5" />}
              title="No findings match current filters"
              description="Reset the severity, remediation status, or search filters to view all sample observations."
              actionLabel="Show All Findings"
              onAction={() => {
                setFindingSeverityFilter('all');
                setFindingStatusFilter('all');
                setFindingQuery('');
              }}
            />
          ) : (
            <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] divide-y divide-[#383A30]">
              {filteredFindings.map((finding) => {
                const isFocused = focusedFindingId === finding.id;
                const linkedRec = investigation.recommendations.find(
                  (r) => r.id === finding.recommendationId
                );
                const remStatus = REMEDIATION_LABEL[finding.remediationStatus ?? 'open'];

                return (
                  <div
                    key={finding.id}
                    className={`p-5 space-y-3 transition-colors ${
                      isFocused ? 'bg-[#24251F]' : ''
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-[#C7FF35]">{finding.affectedAsset}</span>
                          <span className="text-[#4E5144]" aria-hidden="true">·</span>
                          <span className="text-[#A5A79B]">{finding.category}</span>
                          <span className="text-[#4E5144]" aria-hidden="true">·</span>
                          <span className={`font-mono text-[11px] font-semibold uppercase tracking-[0.06em] ${remStatus.textClass}`}>
                            {remStatus.label}
                          </span>
                          <span className="text-[#4E5144]" aria-hidden="true">·</span>
                          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#A5A79B]">
                            {investigation.isDemo ? 'DEMO Finding' : 'Live Finding'}
                          </span>
                        </div>
                        <h3 className="text-sm font-display font-bold text-[#F4F4E9]">
                          {finding.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <SeverityTag severity={finding.severity} />
                      </div>
                    </div>

                    <p className="text-xs text-[#F4F4E9]/90 leading-relaxed">{finding.summary}</p>

                    <div className="rounded-[4px] border border-[#383A30] bg-[#10110E] p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A5A79B]">
                        <span>
                          Source: <strong className="text-[#F4F4E9] font-medium">{finding.source}</strong>
                          <span className="mx-2 text-[#4E5144]">·</span>
                          Confidence:{' '}
                          <strong className="text-[#F4F4E9] font-medium capitalize">
                            {finding.confidence}
                          </strong>
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatDateTime(finding.detectedAt)}
                        </span>
                      </div>
                      <pre className="text-xs font-mono text-[#C7FF35] whitespace-pre-wrap break-all">
                        {finding.evidenceSnippet}
                      </pre>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                      <div className="text-[#A5A79B] min-w-0">
                        <span className="text-[#76786D]">Recommended remediation: </span>
                        <span className="text-[#F4F4E9] font-medium">
                          {linkedRec ? linkedRec.title : 'Review external exposure controls'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('remediation')}
                        className="font-mono text-[11px] uppercase tracking-[0.08em] font-semibold text-[#C7FF35] hover:text-[#F4F4E9] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Manage in Remediation
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 7: RISK ANALYSIS */}
      {activeTab === 'risk_analysis' && (
        <RiskAnalysisPanel
          investigation={investigation}
          onOpenFindings={() => setActiveTab('findings')}
          onOpenRemediation={() => setActiveTab('remediation')}
        />
      )}

      {/* TAB 8: REMEDIATION */}
      {activeTab === 'remediation' && (
        <RemediationPanel
          investigation={investigation}
          updatingFindingId={updatingFindingId}
          onUpdateFindingStatus={handleFindingStatusChange}
        />
      )}
    </div>
  );
};

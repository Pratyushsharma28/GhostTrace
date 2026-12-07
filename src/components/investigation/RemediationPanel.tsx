import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Loader2, RotateCcw, ShieldCheck } from 'lucide-react';
import { EmptyState, SeverityTag, formatDateTime } from '../ui/Primitives';
import { FindingRemediationStatus, InvestigationRecord } from '../../types/osint';

interface RemediationPanelProps {
  investigation: InvestigationRecord;
  updatingFindingId: string | null;
  onUpdateFindingStatus: (findingId: string, nextStatus: FindingRemediationStatus) => Promise<void>;
}

const STATUS_META: Record<
  FindingRemediationStatus,
  { label: string; textClass: string }
> = {
  open: { label: 'Open', textClass: 'text-[#A5A79B]' },
  under_review: { label: 'Under Review', textClass: 'text-[#FFB547]' },
  resolved: { label: 'Resolved', textClass: 'text-[#C7FF35]' },
};

export const RemediationPanel: React.FC<RemediationPanelProps> = ({
  investigation,
  updatingFindingId,
  onUpdateFindingStatus,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | FindingRemediationStatus>('all');

  const counts = useMemo(() => {
    let open = 0;
    let underReview = 0;
    let resolved = 0;
    for (const f of investigation.findings) {
      const s = f.remediationStatus ?? 'open';
      if (s === 'resolved') resolved += 1;
      else if (s === 'under_review') underReview += 1;
      else open += 1;
    }
    return { open, underReview, resolved, total: investigation.findings.length };
  }, [investigation.findings]);

  const filteredFindings = useMemo(() => {
    if (statusFilter === 'all') return investigation.findings;
    return investigation.findings.filter(
      (f) => (f.remediationStatus ?? 'open') === statusFilter
    );
  }, [investigation.findings, statusFilter]);

  const completionPct =
    counts.total > 0 ? Math.round((counts.resolved / counts.total) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Remediation Tracker Header */}
      <section className="rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-display font-bold text-[#F4F4E9]">
              Remediation &amp; Finding Disposition{' '}
              {investigation.isDemo ? '(Demo)' : ''}
            </h2>
            <p className="text-xs text-[#A5A79B] mt-0.5">
              Review recommended controls and mark findings as Under Review or Resolved to track
              residual risk reduction
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-[4px] border border-[#383A30] bg-[#10110E]">
            {(
              [
                { id: 'all', label: `All (${counts.total})` },
                { id: 'open', label: `Open (${counts.open})` },
                { id: 'under_review', label: `Under Review (${counts.underReview})` },
                { id: 'resolved', label: `Resolved (${counts.resolved})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-2.5 py-1 text-xs font-mono rounded-[3px] transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === opt.id
                    ? 'bg-[#C7FF35] text-[#10110E] font-semibold'
                    : 'text-[#A5A79B] hover:text-[#F4F4E9]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 pt-3 border-t border-[#383A30]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#A5A79B]">
              Remediation Progress
            </span>
            <span className="font-mono font-semibold text-[#C7FF35] tabular-nums">
              {counts.resolved} of {counts.total} findings resolved ({completionPct}%)
            </span>
          </div>
          <div className="h-2 w-full rounded-[1px] bg-[#10110E] overflow-hidden">
            <div
              className="h-full bg-[#C7FF35] rounded-[1px] transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </section>

      {filteredFindings.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="w-5 h-5" />}
          title="No findings match this remediation status"
          description={
            counts.total === 0
              ? 'This investigation has no findings requiring remediation actions.'
              : 'Switch to All to inspect every finding and its recommended remediation steps.'
          }
          actionLabel={counts.total > 0 ? 'Show All Findings' : undefined}
          onAction={counts.total > 0 ? () => setStatusFilter('all') : undefined}
        />
      ) : (
        <div className="space-y-4">
          {filteredFindings.map((finding, index) => {
            const currentStatus: FindingRemediationStatus = finding.remediationStatus ?? 'open';
            const statusMeta = STATUS_META[currentStatus];
            const linkedRec = investigation.recommendations.find(
              (r) => r.id === finding.recommendationId
            );
            const isBusy = updatingFindingId === finding.id;

            return (
              <article
                key={finding.id}
                className="rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#A5A79B]">
                      <span className="font-mono font-semibold text-[#F4F4E9] tabular-nums">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#C7FF35]">{finding.affectedAsset}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-mono text-[11px] font-semibold uppercase tracking-[0.08em] ${statusMeta.textClass}`}
                      >
                        {statusMeta.label}
                      </span>
                      {finding.remediationUpdatedAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] tabular-nums">
                            Updated {formatDateTime(finding.remediationUpdatedAt)}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-display font-bold text-[#F4F4E9]">{finding.title}</h3>
                    <p className="text-xs text-[#A5A79B] leading-relaxed">{finding.summary}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <SeverityTag severity={finding.severity} />

                    <div className="inline-flex items-center gap-1 p-1 rounded-[4px] border border-[#383A30] bg-[#10110E]">
                      <button
                        type="button"
                        disabled={isBusy || currentStatus === 'open'}
                        onClick={() => onUpdateFindingStatus(finding.id, 'open')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default ${
                          currentStatus === 'open'
                            ? 'bg-[#24251F] text-[#F4F4E9]'
                            : 'text-[#A5A79B] hover:text-[#F4F4E9]'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        Open
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || currentStatus === 'under_review'}
                        onClick={() => onUpdateFindingStatus(finding.id, 'under_review')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default ${
                          currentStatus === 'under_review'
                            ? 'bg-[#FFB547] text-[#10110E] font-semibold'
                            : 'text-[#A5A79B] hover:text-[#FFB547]'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        Under Review
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || currentStatus === 'resolved'}
                        onClick={() => onUpdateFindingStatus(finding.id, 'resolved')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default ${
                          currentStatus === 'resolved'
                            ? 'bg-[#C7FF35] text-[#10110E] font-semibold'
                            : 'text-[#A5A79B] hover:text-[#C7FF35]'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        Resolved
                      </button>
                    </div>
                  </div>
                </div>

                {linkedRec && (
                  <div className="pt-3 border-t border-[#383A30] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-display font-semibold text-[#F4F4E9]">{linkedRec.title}</div>
                      <div className="flex items-center gap-3 text-[#A5A79B] font-mono text-[11px]">
                        <span>
                          Owner:{' '}
                          <strong className="text-[#F4F4E9] font-medium">
                            {linkedRec.ownerRole}
                          </strong>
                        </span>
                        <span>
                          Effort:{' '}
                          <strong className="text-[#F4F4E9] font-medium">
                            {linkedRec.effort}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-[#A5A79B] leading-relaxed">{linkedRec.rationale}</p>

                    <ol className="space-y-1 text-xs text-[#F4F4E9] list-decimal list-inside">
                      {linkedRec.actionSteps.map((step, stepIdx) => (
                        <li key={stepIdx} className="leading-relaxed">
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

import React from 'react';
import { ArrowRight, Calculator, ShieldCheck } from 'lucide-react';
import {
  SEVERITY_POINT_WEIGHTS,
  computeRiskAnalysis,
  getFindingBaselinePoints,
  getFindingResidualPoints,
} from '../../utils/riskAnalysis';
import { EmptyState, MetricCard, SeverityTag } from '../ui/Primitives';
import { FindingRemediationStatus, InvestigationRecord } from '../../types/osint';

interface RiskAnalysisPanelProps {
  investigation: InvestigationRecord;
  onOpenFindings: () => void;
  onOpenRemediation: () => void;
}

const REMEDIATION_LABEL: Record<FindingRemediationStatus, string> = {
  open: 'Open',
  under_review: 'Under Review',
  resolved: 'Resolved',
};

export const RiskAnalysisPanel: React.FC<RiskAnalysisPanelProps> = ({
  investigation,
  onOpenFindings,
  onOpenRemediation,
}) => {
  const analysis = computeRiskAnalysis(investigation);
  const delta = Math.max(0, analysis.calculatedScore - analysis.residualScore);

  return (
    <div className="space-y-5">
      {/* Top Score Explanation Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label={investigation.isDemo ? 'Recorded Score (Demo)' : 'Recorded Score'}
          value={`${analysis.baselineScore} / 100`}
          detail="Snapshot recorded upon investigation completion"
          accent
        />
        <MetricCard
          label="Formula-Derived Score"
          value={`${analysis.calculatedScore} / 100`}
          detail="Sum of weighted findings, DNS, cert, and surface factors"
        />
        <MetricCard
          label="Residual Score (Post-Review)"
          value={`${analysis.residualScore} / 100`}
          detail={
            delta > 0
              ? `${delta} pt reduction from ${analysis.resolvedCount} resolved / ${analysis.underReviewCount} under review`
              : 'Mark findings resolved in Remediation to model reduction'
          }
        />
        <MetricCard
          label="Remediation Coverage"
          value={`${analysis.resolvedCount} / ${investigation.findings.length}`}
          detail={`${analysis.openCount} open · ${analysis.underReviewCount} under review`}
        />
      </div>

      {/* Transparent Formula & Factor Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#383A30]">
            <div>
              <h2 className="text-sm font-display font-bold text-[#F4F4E9]">
                Composite Exposure Score Breakdown
              </h2>
              <p className="text-xs text-[#A5A79B] mt-0.5">
                Additive passive risk model normalized to a 0–100 scale{' '}
                {investigation.isDemo ? '(DEMO sample calculation)' : ''}
              </p>
            </div>
            <span className="text-[11px] font-mono font-semibold text-[#C7FF35]">
              Total: {analysis.calculatedScore} / 100 pts
            </span>
          </div>

          <div className="space-y-4">
            {analysis.factors.map((factor) => {
              const pct = factor.maxPoints > 0 ? Math.round((factor.points / factor.maxPoints) * 100) : 0;
              return (
                <div key={factor.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="font-medium text-[#F4F4E9]">{factor.label}</span>
                      <span className="font-mono text-[#A5A79B] ml-2 text-[10px] uppercase tracking-[0.08em]">
                        {factor.category}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-[#C7FF35] tabular-nums whitespace-nowrap">
                      {factor.points} / {factor.maxPoints} pts
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-[1px] bg-[#10110E] overflow-hidden">
                    <div
                      className="h-full bg-[#C7FF35] rounded-[1px] transition-all duration-300"
                      style={{ width: `${Math.max(pct, factor.points > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#A5A79B] leading-relaxed">{factor.detail}</p>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="lg:col-span-5 rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#383A30]">
              <Calculator className="w-4 h-4 text-[#C7FF35] shrink-0" />
              <h2 className="text-sm font-display font-bold text-[#F4F4E9]">Scoring Methodology</h2>
            </div>

            <div className="space-y-2 text-xs text-[#A5A79B] leading-relaxed">
              <p>
                GhostTrace calculates passive exposure deterministically from observable metadata
                without active exploitation or credential probing:
              </p>
              <div className="rounded-[4px] border border-[#383A30] bg-[#10110E] p-3 font-mono text-[11px] text-[#C7FF35] leading-relaxed">
                Score = min(100, Findings(max 55) + DNS(max 18) + Certs(max 15) + Surface(max 12))
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                Finding Base Weights
              </div>
              <div className="grid grid-cols-5 gap-1.5 text-center">
                {(['critical', 'high', 'medium', 'low', 'info'] as const).map((sev) => (
                  <div
                    key={sev}
                    className="rounded-[3px] border border-[#383A30] bg-[#10110E] px-2 py-2"
                  >
                    <div className="font-mono text-[10px] uppercase text-[#A5A79B]">{sev}</div>
                    <div className="font-mono text-xs font-semibold text-[#F4F4E9] tabular-nums mt-0.5">
                      {SEVERITY_POINT_WEIGHTS[sev]} pt
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#A5A79B]">
                High-confidence findings apply 1.0× weight; medium-confidence apply 0.8×. Findings
                marked <strong className="text-[#F4F4E9] font-medium">Under Review</strong> retain
                0.65× residual weight, while{' '}
                <strong className="text-[#C7FF35] font-medium">Resolved</strong> findings drop to 0
                pts.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#383A30] flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenFindings}
              className="text-xs text-[#A5A79B] hover:text-[#F4F4E9] transition-colors cursor-pointer"
            >
              Inspect Findings
            </button>
            <button
              type="button"
              onClick={onOpenRemediation}
              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] font-semibold text-[#C7FF35] hover:text-[#F4F4E9] transition-colors cursor-pointer"
            >
              Update Remediation States
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      </div>

      {/* Per-Finding Score Contribution Ledger */}
      <section className="rounded-[4px] border border-[#383A30] bg-[#191A16] overflow-hidden">
        <div className="p-4 border-b border-[#383A30] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-display font-bold text-[#F4F4E9]">
              Finding Contribution Ledger ({investigation.findings.length})
            </h2>
            <p className="text-xs text-[#A5A79B] mt-0.5">
              Individual finding point attribution before and after remediation status adjustments
            </p>
          </div>
        </div>

        {investigation.findings.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<ShieldCheck className="w-5 h-5" />}
              title="No findings recorded for this investigation"
              description="Score contributions only reflect DNS posture, certificate lifecycle, and external asset breadth."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#383A30] bg-[#24251F] font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                  <th className="py-2.5 px-4">Finding</th>
                  <th className="py-2.5 px-4">Severity</th>
                  <th className="py-2.5 px-4">Confidence</th>
                  <th className="py-2.5 px-4">Remediation Status</th>
                  <th className="py-2.5 px-4 text-right">Baseline Pts</th>
                  <th className="py-2.5 px-4 text-right">Residual Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#383A30]/70 text-xs">
                {investigation.findings.map((finding) => {
                  const status: FindingRemediationStatus = finding.remediationStatus ?? 'open';
                  const baselinePts = getFindingBaselinePoints(finding);
                  const residualPts = getFindingResidualPoints(finding);
                  return (
                    <tr key={finding.id} className="hover:bg-[#24251F]/70">
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#F4F4E9]">{finding.title}</div>
                        <div className="text-[11px] font-mono text-[#A5A79B] mt-0.5">
                          {finding.affectedAsset} · {finding.category}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <SeverityTag severity={finding.severity} />
                      </td>
                      <td className="py-3 px-4 capitalize text-[#F4F4E9]">{finding.confidence}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-mono text-[11px] font-semibold uppercase tracking-[0.06em] ${
                            status === 'resolved'
                              ? 'text-[#C7FF35]'
                              : status === 'under_review'
                              ? 'text-[#FFB547]'
                              : 'text-[#A5A79B]'
                          }`}
                        >
                          {REMEDIATION_LABEL[status]}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#A5A79B] tabular-nums">
                        {baselinePts.toFixed(1)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-[#C7FF35] tabular-nums">
                        {residualPts.toFixed(1)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

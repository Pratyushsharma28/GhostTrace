import {
  ExposureFinding,
  InvestigationRecord,
  RiskAnalysisSummary,
  RiskFactorBreakdown,
  SeverityLevel,
} from '../types/osint';

export const SEVERITY_POINT_WEIGHTS: Record<SeverityLevel, number> = {
  critical: 22,
  high: 14,
  medium: 8,
  low: 3,
  info: 1,
};

export function getFindingBaselinePoints(finding: ExposureFinding): number {
  const base = SEVERITY_POINT_WEIGHTS[finding.severity];
  const confidenceMultiplier = finding.confidence === 'high' ? 1 : 0.8;
  return Math.round(base * confidenceMultiplier * 10) / 10;
}

export function getFindingResidualPoints(finding: ExposureFinding): number {
  const status = finding.remediationStatus ?? 'open';
  if (status === 'resolved') return 0;
  const baseline = getFindingBaselinePoints(finding);
  return status === 'under_review' ? Math.round(baseline * 0.65 * 10) / 10 : baseline;
}

export function computeRiskAnalysis(investigation: InvestigationRecord): RiskAnalysisSummary {
  const findings = investigation.findings;

  let openCount = 0;
  let underReviewCount = 0;
  let resolvedCount = 0;

  let rawFindingBaseline = 0;
  let rawFindingResidual = 0;

  for (const f of findings) {
    const status = f.remediationStatus ?? 'open';
    if (status === 'resolved') resolvedCount += 1;
    else if (status === 'under_review') underReviewCount += 1;
    else openCount += 1;

    rawFindingBaseline += getFindingBaselinePoints(f);
    rawFindingResidual += getFindingResidualPoints(f);
  }

  const findingsPoints = Math.min(55, Math.round(rawFindingBaseline));
  const residualFindingsPoints = Math.min(55, Math.round(rawFindingResidual));

  const dnsWarnings = investigation.dnsRecords.filter((r) => r.flag === 'warning').length;
  const dnsAdvisories = investigation.dnsRecords.filter((r) => r.flag === 'advisory').length;
  const dnsPoints = Math.min(18, dnsWarnings * 6 + dnsAdvisories * 3);

  const expiredCerts = investigation.certificates.filter((c) => c.status === 'expired').length;
  const expiringCerts = investigation.certificates.filter((c) => c.status === 'expiring_soon').length;
  const certPoints = Math.min(15, expiredCerts * 10 + expiringCerts * 5);

  const exposedSubdomains = investigation.assets.filter(
    (a) => a.type === 'subdomain' || a.type === 'cloud_endpoint'
  ).length;
  const surfacePoints = Math.min(12, exposedSubdomains * 2);

  const calculatedScore = Math.min(100, findingsPoints + dnsPoints + certPoints + surfacePoints);
  const residualScore = Math.min(
    100,
    residualFindingsPoints + dnsPoints + certPoints + surfacePoints
  );

  const factors: RiskFactorBreakdown[] = [
    {
      id: 'factor-findings',
      label: 'Weighted Exposure Findings',
      category: 'Findings Severity × Confidence',
      points: findingsPoints,
      maxPoints: 55,
      detail: `${findings.length} observed findings (${findings.filter((f) => f.severity === 'critical' || f.severity === 'high').length} Critical/High) weighted by severity and confidence, capped at 55 pts.`,
    },
    {
      id: 'factor-dns',
      label: 'DNS & Mail Authentication Posture',
      category: 'SPF / DMARC / CAA / Stale DNS',
      points: dnsPoints,
      maxPoints: 18,
      detail: `${dnsWarnings} warning record${dnsWarnings === 1 ? '' : 's'} (6 pts each) and ${dnsAdvisories} advisory record${dnsAdvisories === 1 ? '' : 's'} (3 pts each), capped at 18 pts.`,
    },
    {
      id: 'factor-certs',
      label: 'Certificate Transparency Hygiene',
      category: 'X.509 Expiry & Lifecycle',
      points: certPoints,
      maxPoints: 15,
      detail: `${expiredCerts} expired certificate${expiredCerts === 1 ? '' : 's'} (10 pts each) and ${expiringCerts} expiring soon (5 pts each), capped at 15 pts.`,
    },
    {
      id: 'factor-surface',
      label: 'External Subdomain & Endpoint Footprint',
      category: 'Attack Surface Breadth',
      points: surfacePoints,
      maxPoints: 12,
      detail: `${exposedSubdomains} externally observable subdomain/cloud endpoints (2 pts each), capped at 12 pts.`,
    },
  ];

  return {
    baselineScore: investigation.exposureScore,
    calculatedScore,
    residualScore,
    openCount,
    underReviewCount,
    resolvedCount,
    factors,
  };
}

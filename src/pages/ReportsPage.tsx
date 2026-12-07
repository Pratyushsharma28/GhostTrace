import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileCode2, FileText, Printer, X } from 'lucide-react';
import {
  DemoNoticeStrip,
  EmptyState,
  SeverityTag,
  formatShortDate,
} from '../components/ui/Primitives';
import { InvestigationRecord, WorkspaceSettings } from '../types/osint';

interface ReportsPageProps {
  investigation: InvestigationRecord | null;
  investigations: InvestigationRecord[];
  settings: WorkspaceSettings;
  onSelectInvestigation: (id: string) => void;
  onNewInvestigation: () => void;
}

interface ReportExportOptions {
  includeAssets: boolean;
  includeDns: boolean;
  includeCerts: boolean;
  includeEvidence: boolean;
  redactEmails: boolean;
}

function maskEmailValue(value: string, redact: boolean): string {
  if (!redact) return value;
  return value.replace(
    /([a-zA-Z0-9._%+-])([a-zA-Z0-9._%+-]*)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g,
    (_m, first: string, _rest: string, domain: string) => `${first}***@${domain}`
  );
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 100);
}

function buildMarkdownReport(
  inv: InvestigationRecord,
  options: ReportExportOptions
): string {
  const scopedEmails = inv.authorizedEmails
    .map((e) => maskEmailValue(e, options.redactEmails))
    .join(', ');

  const provenanceTag = inv.isDemo ? 'DEMO — SAMPLE DATA' : 'VERIFIED LIVE INTELLIGENCE';
  const lines: string[] = [
    `# GhostTrace Passive OSINT Report (${provenanceTag})`,
    ``,
    `- **Investigation ID:** ${inv.id}`,
    `- **Target Domain:** ${inv.targetDomain}`,
    `- **Organization:** ${inv.organizationName}`,
    `- **Authorization Ref:** ${inv.authorizationRef}`,
    `- **Authorized Scope Emails:** ${scopedEmails}`,
    `- **Lead Analyst:** ${inv.investigator}`,
    `- **Completed:** ${inv.completedAt}`,
    `- **Exposure Index${inv.isDemo ? ' (Demo)' : ''}:** ${inv.exposureScore} / 100`,
    ``,
    inv.isDemo
      ? `> **Notice:** This report contains sample DEMO data only and does not represent live external intelligence.`
      : `> **Verification:** Passive OSINT artifacts verified via server-side NitroStack MCP backend.`,
    ``,
    `## 01. Executive Summary`,
    inv.executiveSummary,
    ``,
    `## 02. Prioritized Exposure Findings (${inv.findings.length})`,
    ...inv.findings.map((f) => {
      const affected = maskEmailValue(f.affectedAsset, options.redactEmails);
      const summary = maskEmailValue(f.summary, options.redactEmails);
      const base = `### [${f.severity.toUpperCase()}] ${f.title}\n- Affected Asset: \`${affected}\`\n- Category: ${f.category}\n- Source: ${f.source}\n- Summary: ${summary}`;
      if (options.includeEvidence) {
        return `${base}\n- Evidence: \`${maskEmailValue(f.evidenceSnippet, options.redactEmails)}\`\n`;
      }
      return `${base}\n`;
    }),
  ];

  if (options.includeAssets) {
    lines.push(
      `## 03. Observable Assets (${inv.assets.length})`,
      ...inv.assets.map(
        (a) =>
          `- \`${a.hostname}\` (${a.type.replace(/_/g, ' ')}) · IP: ${a.resolvedIp ?? 'N/A'} · Source: ${a.source}`
      ),
      ``
    );
  }

  if (options.includeDns) {
    lines.push(
      `## 04. Passive DNS & Mail Posture (${inv.dnsRecords.length})`,
      ...inv.dnsRecords.map(
        (r) =>
          `- **${r.recordType}** \`${r.host}\` → \`${maskEmailValue(r.value, options.redactEmails)}\` (${r.postureNote ?? 'Observed'})`
      ),
      ``
    );
  }

  if (options.includeCerts) {
    lines.push(
      `## 05. Certificate Transparency Records (${inv.certificates.length})`,
      ...inv.certificates.map(
        (c) =>
          `- \`${c.commonName}\` (${c.status}) · Issuer: ${c.issuer} · Valid: ${c.validFrom} to ${c.validTo} · SANs: ${c.sanEntries.join(', ')}`
      ),
      ``
    );
  }

  lines.push(
    `## Remediation Roadmap (${inv.recommendations.length})`,
    ...inv.recommendations.map(
      (r, idx) =>
        `### ${idx + 1}. ${r.title} (${r.priority.toUpperCase()} · Owner: ${r.ownerRole} · Effort: ${r.effort})\n${maskEmailValue(r.rationale, options.redactEmails)}\n` +
        r.actionSteps.map((s) => `  - ${maskEmailValue(s, options.redactEmails)}`).join('\n')
    )
  );

  return lines.join('\n');
}

function buildJsonReport(inv: InvestigationRecord, options: ReportExportOptions): string {
  const payload: Record<string, unknown> = {
    isDemo: inv.isDemo,
    verificationStatus: inv.verificationStatus ?? (inv.isDemo ? 'unverified' : 'verified'),
    notice: inv.isDemo
      ? 'DEMO SAMPLE DATA ONLY — Does not represent live external intelligence.'
      : 'Verified live passive OSINT intelligence retrieved via NitroStack MCP server.',
    exportedAt: new Date().toISOString(),
    includedSections: {
      assets: options.includeAssets,
      dnsRecords: options.includeDns,
      certificates: options.includeCerts,
      evidenceSnippets: options.includeEvidence,
      emailRedaction: options.redactEmails,
    },
    id: inv.id,
    targetDomain: inv.targetDomain,
    organizationName: inv.organizationName,
    authorizationRef: inv.authorizationRef,
    authorizedEmails: inv.authorizedEmails.map((e) => maskEmailValue(e, options.redactEmails)),
    profile: inv.profile,
    status: inv.status,
    exposureScore: inv.exposureScore,
    createdAt: inv.createdAt,
    completedAt: inv.completedAt,
    investigator: inv.investigator,
    scopeNotes: maskEmailValue(inv.scopeNotes, options.redactEmails),
    executiveSummary: maskEmailValue(inv.executiveSummary, options.redactEmails),
    findings: inv.findings.map((f) => ({
      id: f.id,
      title: f.title,
      severity: f.severity,
      category: f.category,
      affectedAsset: maskEmailValue(f.affectedAsset, options.redactEmails),
      source: f.source,
      detectedAt: f.detectedAt,
      confidence: f.confidence,
      summary: maskEmailValue(f.summary, options.redactEmails),
      ...(options.includeEvidence
        ? { evidenceSnippet: maskEmailValue(f.evidenceSnippet, options.redactEmails) }
        : {}),
      recommendationId: f.recommendationId,
    })),
    recommendations: inv.recommendations.map((r) => ({
      ...r,
      rationale: maskEmailValue(r.rationale, options.redactEmails),
      actionSteps: r.actionSteps.map((s) => maskEmailValue(s, options.redactEmails)),
    })),
  };

  if (options.includeAssets) {
    payload.assets = inv.assets;
  }
  if (options.includeDns) {
    payload.dnsRecords = inv.dnsRecords.map((r) => ({
      ...r,
      value: maskEmailValue(r.value, options.redactEmails),
    }));
  }
  if (options.includeCerts) {
    payload.certificates = inv.certificates;
  }

  return JSON.stringify(payload, null, 2);
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  investigation,
  investigations,
  settings,
  onSelectInvestigation,
  onNewInvestigation,
}) => {
  const [includeAssets, setIncludeAssets] = useState(true);
  const [includeDns, setIncludeDns] = useState(true);
  const [includeCerts, setIncludeCerts] = useState(true);
  const [includeEvidence, setIncludeEvidence] = useState(settings.includeEvidenceInReports);
  const [redactEmails, setRedactEmails] = useState(settings.autoRedactionEnabled);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    setIncludeEvidence(settings.includeEvidenceInReports);
    setRedactEmails(settings.autoRedactionEnabled);
  }, [settings.includeEvidenceInReports, settings.autoRedactionEnabled]);

  if (!investigation) {
    return (
      <div className="space-y-6">
        <DemoNoticeStrip />
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No investigation available for reporting"
          description="Create or select a demo investigation to preview and export an executive OSINT brief."
          actionLabel="Start New Investigation"
          onAction={onNewInvestigation}
        />
      </div>
    );
  }

  const exportOptions: ReportExportOptions = {
    includeAssets,
    includeDns,
    includeCerts,
    includeEvidence,
    redactEmails,
  };

  const handleDownloadMarkdown = () => {
    const filename = `ghosttrace-demo-${investigation.targetDomain}.md`;
    downloadFile(
      filename,
      buildMarkdownReport(investigation, exportOptions),
      'text/markdown;charset=utf-8'
    );
    setExportNotice(`Generated and downloaded ${filename} from current DEMO report data.`);
  };

  const handleDownloadJson = () => {
    const filename = `ghosttrace-demo-${investigation.targetDomain}.json`;
    downloadFile(
      filename,
      buildJsonReport(investigation, exportOptions),
      'application/json;charset=utf-8'
    );
    setExportNotice(`Generated and downloaded ${filename} from current DEMO report data.`);
  };

  const primaryClass =
    'inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[#C7FF35] text-[#10110E] text-xs font-semibold hover:bg-[#D7FF6B] transition-colors whitespace-nowrap cursor-pointer';
  const secondaryClass =
    'inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] border border-[#383A30] bg-[#24251F] text-xs font-medium text-[#F4F4E9] hover:border-[#C7FF35] hover:text-[#C7FF35] transition-colors whitespace-nowrap cursor-pointer';

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        {/* Editorial Masthead */}
        <div className="pb-4 border-b border-[#383A30]">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C7FF35]">
            06 · EXECUTIVE BRIEFS
          </div>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-display font-bold tracking-tight text-[#F4F4E9]">
            Exportable OSINT Report Studio
          </h1>
          <p className="mt-1 text-xs text-[#A5A79B]">
            Compose, redact, and export Markdown, JSON, or print-ready executive briefs.
          </p>
        </div>

        <DemoNoticeStrip context="Export-ready report layout. All generated PDF, Markdown, and JSON exports strictly reflect selected sections and preserve DEMO labeling." />

        {exportNotice && (
          <div
            role="status"
            className="rounded-[4px] border border-[#C7FF35]/50 border-l-2 border-l-[#C7FF35] bg-[#191A16] px-4 py-2.5 text-xs text-[#F4F4E9] flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#C7FF35] shrink-0" />
              <span>{exportNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              aria-label="Dismiss download notice"
              className="p-1 rounded-[3px] text-[#A5A79B] hover:text-[#F4F4E9] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Export Controls Bar */}
        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <label htmlFor="report-target-select" className="sr-only">
                Select target investigation
              </label>
              <select
                id="report-target-select"
                value={investigation.id}
                onChange={(e) => {
                  setExportNotice(null);
                  onSelectInvestigation(e.target.value);
                }}
                className="rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-1.5 text-xs font-mono text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
              >
                {investigations.map((inv) => (
                  <option key={inv.id} value={inv.id} className="bg-[#191A16]">
                    {inv.targetDomain} (DEMO)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#F4F4E9]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAssets}
                  onChange={(e) => setIncludeAssets(e.target.checked)}
                  className="rounded-[2px] border-[#4E5144] bg-[#10110E] accent-[#C7FF35]"
                />
                Assets
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDns}
                  onChange={(e) => setIncludeDns(e.target.checked)}
                  className="rounded-[2px] border-[#4E5144] bg-[#10110E] accent-[#C7FF35]"
                />
                DNS
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCerts}
                  onChange={(e) => setIncludeCerts(e.target.checked)}
                  className="rounded-[2px] border-[#4E5144] bg-[#10110E] accent-[#C7FF35]"
                />
                Certificates
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeEvidence}
                  onChange={(e) => setIncludeEvidence(e.target.checked)}
                  className="rounded-[2px] border-[#4E5144] bg-[#10110E] accent-[#C7FF35]"
                />
                Evidence Snippets
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={redactEmails}
                  onChange={(e) => setRedactEmails(e.target.checked)}
                  className="rounded-[2px] border-[#4E5144] bg-[#10110E] accent-[#C7FF35]"
                />
                Redact Emails
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className={
                settings.defaultReportFormat === 'markdown' ? primaryClass : secondaryClass
              }
            >
              <Download className="w-3.5 h-3.5" />
              Markdown
            </button>

            <button
              type="button"
              onClick={handleDownloadJson}
              className={
                settings.defaultReportFormat === 'json' ? primaryClass : secondaryClass
              }
            >
              <FileCode2 className="w-3.5 h-3.5" />
              JSON
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className={
                settings.defaultReportFormat === 'pdf' ? primaryClass : secondaryClass
              }
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          </div>
        </div>
      </div>

      {/* Export-Ready Report Document Canvas */}
      <article className="print-surface rounded-[4px] border border-[#383A30] border-t-2 border-t-[#C7FF35] bg-[#191A16] p-6 sm:p-10 max-w-4xl mx-auto space-y-8">
        {/* Report Masthead */}
        <header className="pb-6 border-b border-[#383A30] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#C7FF35]">
              {investigation.isDemo
                ? 'GHOSTTRACE PASSIVE OSINT REPORT · SAMPLE DEMO DATA'
                : 'GHOSTTRACE PASSIVE OSINT REPORT · VERIFIED LIVE RECORD'}
            </div>
            <h2 className="mt-2 text-2xl font-display font-bold text-[#F4F4E9]">
              External Digital Footprint Assessment: {investigation.targetDomain}
            </h2>
            <p className="mt-1.5 text-xs text-[#A5A79B]">
              {investigation.organizationName} · Authorization {investigation.authorizationRef} ·
              Completed {formatShortDate(investigation.completedAt)}
            </p>
          </div>

          <div className="rounded-[4px] border border-[#383A30] bg-[#10110E] px-4 py-3 text-right shrink-0">
            <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#A5A79B]">
              {investigation.isDemo ? 'Demo Exposure Index' : 'Exposure Index'}
            </div>
            <div className="text-3xl font-display font-bold text-[#C7FF35] tabular-nums mt-0.5">
              {investigation.exposureScore} / 100
            </div>
          </div>
        </header>

        {/* Executive Summary */}
        <section className="space-y-2.5">
          <h3 className="font-display text-sm font-bold text-[#F4F4E9]">01. Executive Summary</h3>
          <p className="text-sm text-[#F4F4E9]/90 leading-relaxed">
            {maskEmailValue(investigation.executiveSummary, redactEmails)}
          </p>
          <div className="text-xs text-[#A5A79B] pt-1">
            Authorized Scope:{' '}
            <span className="font-mono text-[#F4F4E9]">
              {investigation.authorizedEmails
                .map((email) => maskEmailValue(email, redactEmails))
                .join(', ')}
            </span>
          </div>
        </section>

        {/* Exposure Findings */}
        <section className="space-y-3 pt-6 border-t border-[#383A30]">
          <h3 className="font-display text-sm font-bold text-[#F4F4E9]">
            02. Prioritized Exposure Findings ({investigation.findings.length})
          </h3>
          <div className="divide-y divide-[#383A30]">
            {investigation.findings.map((f) => (
              <div key={f.id} className="py-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-display font-semibold text-[#F4F4E9]">{f.title}</span>
                  <SeverityTag severity={f.severity} />
                </div>
                <div className="text-[11px] font-mono text-[#A5A79B]">
                  Asset: {maskEmailValue(f.affectedAsset, redactEmails)} · Category: {f.category} ·
                  Source: {f.source}
                </div>
                <p className="text-xs text-[#F4F4E9]/90 leading-relaxed">
                  {maskEmailValue(f.summary, redactEmails)}
                </p>
                {includeEvidence && (
                  <pre className="mt-1.5 rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-2 text-[11px] font-mono text-[#C7FF35] whitespace-pre-wrap break-all">
                    {maskEmailValue(f.evidenceSnippet, redactEmails)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Asset Inventory */}
        {includeAssets && (
          <section className="space-y-3 pt-6 border-t border-[#383A30]">
            <h3 className="font-display text-sm font-bold text-[#F4F4E9]">
              03. Observable Asset Inventory ({investigation.assets.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#383A30] font-mono text-[10px] uppercase tracking-[0.1em] text-[#A5A79B]">
                    <th className="py-2 pr-4">Hostname</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4">Resolved IP</th>
                    <th className="py-2 pr-4">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#383A30]/70">
                  {investigation.assets.map((asset) => (
                    <tr key={asset.id}>
                      <td className="py-2 pr-4 font-mono text-[#F4F4E9]">{asset.hostname}</td>
                      <td className="py-2 pr-4 text-[#A5A79B] capitalize">
                        {asset.type.replace(/_/g, ' ')}
                      </td>
                      <td className="py-2 pr-4 font-mono text-[#F4F4E9] tabular-nums">
                        {asset.resolvedIp ?? '—'}
                      </td>
                      <td className="py-2 pr-4 text-[#A5A79B]">{asset.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* DNS Posture */}
        {includeDns && (
          <section className="space-y-3 pt-6 border-t border-[#383A30]">
            <h3 className="font-display text-sm font-bold text-[#F4F4E9]">
              04. Passive DNS &amp; Mail Posture ({investigation.dnsRecords.length})
            </h3>
            <div className="space-y-2 text-xs">
              {investigation.dnsRecords.map((rec) => (
                <div
                  key={rec.id}
                  className="py-2 border-b border-[#383A30]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="font-mono text-[#F4F4E9] break-all">
                    <span className="text-[#C7FF35] font-semibold mr-2">{rec.recordType}</span>
                    {rec.host} → {maskEmailValue(rec.value, redactEmails)}
                  </div>
                  <span className="text-[#A5A79B] shrink-0">{rec.postureNote}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Certificates */}
        {includeCerts && (
          <section className="space-y-3 pt-6 border-t border-[#383A30]">
            <h3 className="font-display text-sm font-bold text-[#F4F4E9]">
              05. Certificate Transparency Records ({investigation.certificates.length})
            </h3>
            <div className="space-y-2 text-xs">
              {investigation.certificates.map((cert) => (
                <div key={cert.id} className="py-2 border-b border-[#383A30]/70 flex justify-between gap-4">
                  <div>
                    <div className="font-mono text-[#F4F4E9]">{cert.commonName}</div>
                    <div className="text-[#A5A79B]">
                      {cert.issuer} · SANs: {cert.sanEntries.join(', ')}
                    </div>
                  </div>
                  <div className="font-mono text-[#F4F4E9] tabular-nums shrink-0 text-right">
                    {cert.validFrom} – {cert.validTo}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recommendations */}
        <section className="space-y-3 pt-6 border-t border-[#383A30]">
          <h3 className="font-display text-sm font-bold text-[#F4F4E9]">
            06. Remediation Roadmap ({investigation.recommendations.length})
          </h3>
          <ol className="space-y-3 list-decimal list-inside text-xs text-[#A5A79B]">
            {investigation.recommendations.map((rec) => (
              <li key={rec.id} className="leading-relaxed">
                <strong className="text-[#F4F4E9]">{rec.title}</strong> ({rec.ownerRole} · Effort:{' '}
                {rec.effort}) — {maskEmailValue(rec.rationale, redactEmails)}
              </li>
            ))}
          </ol>
        </section>

        <footer className="pt-6 border-t border-[#383A30] flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.1em] text-[#A5A79B]">
          <span>
            {investigation.isDemo
              ? 'GhostTrace Passive OSINT Platform · DEMO SAMPLE REPORT'
              : 'GhostTrace Passive OSINT Platform · VERIFIED REPORT'}
          </span>
          <span>Prepared by {investigation.investigator}</span>
        </footer>
      </article>
    </div>
  );
};

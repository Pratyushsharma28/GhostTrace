import React, { useEffect, useState } from 'react';
import { Check, RotateCcw, Server } from 'lucide-react';
import { ConfirmDialog, DemoNoticeStrip, ErrorState } from '../components/ui/Primitives';
import { ApiClientError, resolveConfiguredApiBaseUrl } from '../services/apiClient';
import { InvestigationProfile, WorkspaceSettings } from '../types/osint';

interface SettingsPageProps {
  settings: WorkspaceSettings;
  onSaveSettings: (next: WorkspaceSettings) => Promise<void>;
  onResetDemoData: () => Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onSaveSettings,
  onResetDemoData,
}) => {
  const [draft, setDraft] = useState<WorkspaceSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(null);
    setValidationError(null);

    if (!draft.workspaceName.trim()) {
      setValidationError('Workspace Display Name cannot be empty.');
      return;
    }

    let validatedEndpoint = '';
    try {
      validatedEndpoint = resolveConfiguredApiBaseUrl(draft.mcpEndpointUrl);
    } catch (err) {
      setValidationError(
        err instanceof ApiClientError
          ? err.message
          : 'Backend API Proxy Base URL must be a relative path (e.g., /api) or valid HTTP/HTTPS URL.'
      );
      return;
    }

    if (!validatedEndpoint) {
      setValidationError(
        'Backend API Proxy Base URL cannot be empty (recommended default: /api).'
      );
      return;
    }

    setSaving(true);
    try {
      await onSaveSettings({
        ...draft,
        workspaceName: draft.workspaceName.trim(),
        mcpEndpointUrl: validatedEndpoint,
      });
      setSavedNotice('Workspace settings saved locally.');
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Failed to save workspace settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    setConfirmResetOpen(false);
    setSaving(true);
    setSavedNotice(null);
    setValidationError(null);
    try {
      await onResetDemoData();
      setSavedNotice('Demo investigations, activity logs, and settings restored to defaults.');
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Failed to reset demo workspace.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Editorial Masthead */}
      <div className="pb-4 border-b border-[#383A30]">
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C7FF35]">
          07 · WORKSPACE GOVERNANCE
        </div>
        <h1 className="mt-1.5 text-2xl sm:text-3xl font-display font-bold tracking-tight text-[#F4F4E9]">
          Platform Policy &amp; MCP Connector
        </h1>
        <p className="mt-1 text-xs text-[#A5A79B]">
          Manage authorization defaults, report redaction, and backend NitroStack MCP proxy routing.
        </p>
      </div>

      <DemoNoticeStrip context="Settings persist locally in your browser during Demo Mode. API keys and MCP credentials belong strictly on your backend server." />

      {validationError && <ErrorState title="Settings Validation Error" message={validationError} />}

      {savedNotice && (
        <div
          role="status"
          className="rounded-[4px] border border-[#C7FF35]/50 border-l-2 border-l-[#C7FF35] bg-[#191A16] px-4 py-2.5 text-xs text-[#F4F4E9] flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-[#C7FF35] shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6" noValidate>
        {/* General Workspace Settings */}
        <section className="rounded-[4px] border border-[#383A30] bg-[#191A16] p-6 space-y-4">
          <div className="pb-3 border-b border-[#383A30]">
            <h2 className="text-sm font-display font-bold text-[#F4F4E9]">Workspace &amp; Governance</h2>
            <p className="text-xs text-[#A5A79B] mt-0.5">
              Configure default passive OSINT scope rules and reporting behavior
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="ws-name"
                className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B] mb-2"
              >
                Workspace Display Name
              </label>
              <input
                id="ws-name"
                type="text"
                value={draft.workspaceName}
                onChange={(e) => setDraft({ ...draft, workspaceName: e.target.value })}
                className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-2 text-sm text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="default-profile"
                className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B] mb-2"
              >
                Default Investigation Profile
              </label>
              <select
                id="default-profile"
                value={draft.defaultProfile}
                onChange={(e) =>
                  setDraft({ ...draft, defaultProfile: e.target.value as InvestigationProfile })
                }
                className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-2 text-sm text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
              >
                <option value="full_passive_footprint">Full Passive Footprint</option>
                <option value="dns_and_mail_posture">DNS &amp; Mail Authentication</option>
                <option value="certificate_transparency">Certificate Transparency Audit</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="default-report-format"
                className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B] mb-2"
              >
                Default Report Format
              </label>
              <select
                id="default-report-format"
                value={draft.defaultReportFormat}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    defaultReportFormat: e.target.value as WorkspaceSettings['defaultReportFormat'],
                  })
                }
                className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-2 text-sm text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
              >
                <option value="pdf">Print / PDF Brief</option>
                <option value="markdown">Markdown (.md)</option>
                <option value="json">Structured JSON (.json)</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <label className="flex items-center gap-2.5 text-xs text-[#F4F4E9] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.requireAuthTicketRef}
                onChange={(e) => setDraft({ ...draft, requireAuthTicketRef: e.target.checked })}
                className="rounded-[2px] border-[#4E5144] bg-[#10110E] accent-[#C7FF35]"
              />
              Require authorization ticket reference on new investigations
            </label>

            <label className="flex items-center gap-2.5 text-xs text-[#F4F4E9] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.includeEvidenceInReports}
                onChange={(e) => setDraft({ ...draft, includeEvidenceInReports: e.target.checked })}
                className="rounded-[2px] border-[#4E5144] bg-[#10110E] accent-[#C7FF35]"
              />
              Include raw passive evidence snippets by default in Reports
            </label>

            <label className="flex items-center gap-2.5 text-xs text-[#F4F4E9] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.autoRedactionEnabled}
                onChange={(e) => setDraft({ ...draft, autoRedactionEnabled: e.target.checked })}
                className="rounded-[2px] border-[#4E5144] bg-[#10110E] accent-[#C7FF35]"
              />
              Enable automatic email identifier redaction in reports and exports
            </label>
          </div>
        </section>

        {/* NitroStack MCP Connector Configuration */}
        <section className="rounded-[4px] border border-[#383A30] bg-[#191A16] p-6 space-y-4">
          <div className="pb-3 border-b border-[#383A30] flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-display font-bold text-[#F4F4E9]">
                NitroStack MCP Server Adapter
              </h2>
              <p className="text-xs text-[#A5A79B] mt-0.5">
                Configure backend proxy routing for future live passive OSINT integration
              </p>
            </div>
            <Server className="w-4 h-4 text-[#C7FF35] shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="mcp-mode"
                className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B] mb-2"
              >
                Data Source Adapter
              </label>
              <select
                id="mcp-mode"
                value={draft.mcpConnectionMode}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    mcpConnectionMode: e.target.value as WorkspaceSettings['mcpConnectionMode'],
                  })
                }
                className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-2 text-sm text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
              >
                <option value="demo_mock">Demo Mock Service (Local Sample Data)</option>
                <option value="nitrostack_server" disabled>
                  NitroStack MCP Server Proxy (Connect Backend First)
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="mcp-transport"
                className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B] mb-2"
              >
                Server Proxy Transport
              </label>
              <select
                id="mcp-transport"
                value={draft.mcpTransport}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    mcpTransport: e.target.value as WorkspaceSettings['mcpTransport'],
                  })
                }
                className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-2 text-sm text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
              >
                <option value="streamable_http">Streamable HTTP (/api/mcp)</option>
                <option value="sse_proxy">Server-Sent Events Proxy</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label
                htmlFor="mcp-url"
                className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]"
              >
                Backend API Proxy Base URL
              </label>
              <span className="font-mono text-[11px] text-[#C7FF35]">
                VITE_API_BASE_URL: {import.meta.env.VITE_API_BASE_URL || '(unset — fallback /api)'}
              </span>
            </div>
            <input
              id="mcp-url"
              type="text"
              value={draft.mcpEndpointUrl}
              onChange={(e) => setDraft({ ...draft, mcpEndpointUrl: e.target.value })}
              placeholder="/api"
              className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-2 text-xs font-mono text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-[#A5A79B]">
              Routes strictly to your own backend API server (never directly to an external MCP
              endpoint). MCP tokens, Gemini keys, and third-party OSINT credentials must stay in
              backend server environment variables only.
            </p>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[#FF654F]/50 text-xs font-semibold text-[#FF654F] hover:bg-[#FF654F] hover:text-[#10110E] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo Dataset
          </button>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-[4px] bg-[#C7FF35] text-[#10110E] text-xs font-semibold hover:bg-[#D7FF6B] transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Demo Workspace Dataset?"
        description="This will restore the default sample investigations, activity logs, and workspace preferences, discarding any locally created demo records."
        confirmLabel="Reset Dataset"
        destructive
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={handleConfirmReset}
      />
    </div>
  );
};

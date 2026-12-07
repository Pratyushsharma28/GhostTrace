import {
  AsyncOperationKey,
  CompareInvestigationsRequest,
  CompareInvestigationsResponse,
  GenerateReportRequest,
  GenerateReportResponse,
  GetDnsRecordsRequest,
  GetDnsRecordsResponse,
  GetInvestigationStatusRequest,
  GetInvestigationStatusResponse,
  GhostTraceBackendService,
  ListAssetsRequest,
  ListAssetsResponse,
  ListFindingsRequest,
  ListFindingsResponse,
  StartInvestigationRequest,
  StartInvestigationResponse,
  UpdateFindingRemediationRequest,
  UpdateFindingRemediationResponse,
} from '../types/api';
import {
  ActivityEvent,
  InvestigationRecord,
  InvestigationStatus,
  WorkspaceSettings,
} from '../types/osint';
import {
  ApiClientError,
  apiClient,
  validateCompareRequest,
  validateFindingRemediationRequest,
  validateGenerateReportRequest,
  validateIdentifier,
  validateStartInvestigationRequest,
} from './apiClient';

/**
 * Backend-Proxy Adapter for an independently deployed NitroStack MCP Server.
 * --------------------------------------------------------------------------
 * This adapter NEVER communicates directly with NitroStack MCP from the browser
 * and NEVER holds MCP credentials, Gemini keys, or OSINT vendor tokens.
 * Every request passes through GhostTrace's own backend API base URL
 * (`VITE_API_BASE_URL`, e.g., "/api").
 */
export function createRemoteOsintAdapter(baseUrlOverride?: string): GhostTraceBackendService {
  const opts = (operationKey: AsyncOperationKey) => ({
    baseUrlOverride,
    operationKey,
  });

  return {
    mode: 'nitrostack_server',

    async listInvestigations(): Promise<InvestigationRecord[]> {
      const list = await apiClient.request<InvestigationRecord[]>('/investigations', {
        method: 'GET',
        ...opts('listInvestigations'),
      });
      return list.map((inv) => ({ ...inv, isDemo: false }));
    },

    async getInvestigationById(investigationId: string): Promise<InvestigationRecord | null> {
      const id = validateIdentifier(investigationId);
      const rec = await apiClient.request<InvestigationRecord | null>(`/investigations/${id}`, {
        method: 'GET',
        ...opts('getInvestigation'),
      });
      return rec ? { ...rec, isDemo: false } : null;
    },

    async listRecentActivity(): Promise<ActivityEvent[]> {
      return apiClient.request<ActivityEvent[]>('/activities', {
        method: 'GET',
        baseUrlOverride,
      });
    },

    async startInvestigation(
      request: StartInvestigationRequest
    ): Promise<StartInvestigationResponse> {
      const validated = validateStartInvestigationRequest(request);
      return apiClient.request<StartInvestigationResponse>('/investigations', {
        method: 'POST',
        body: validated,
        ...opts('startInvestigation'),
      });
    },

    async getInvestigationStatus(
      request: GetInvestigationStatusRequest
    ): Promise<GetInvestigationStatusResponse> {
      const id = validateIdentifier(request.investigationId);
      return apiClient.request<GetInvestigationStatusResponse>(`/investigations/${id}/status`, {
        method: 'GET',
        ...opts('getInvestigationStatus'),
      });
    },

    async getFindings(request: ListFindingsRequest): Promise<ListFindingsResponse> {
      const id = validateIdentifier(request.investigationId);
      return apiClient.request<ListFindingsResponse>(`/investigations/${id}/findings`, {
        method: 'GET',
        query: {
          severity: request.severity,
          remediationStatus: request.remediationStatus,
          search: request.search?.trim(),
        },
        ...opts('getFindings'),
      });
    },

    async getAssets(request: ListAssetsRequest): Promise<ListAssetsResponse> {
      const id = validateIdentifier(request.investigationId);
      return apiClient.request<ListAssetsResponse>(`/investigations/${id}/assets`, {
        method: 'GET',
        query: {
          type: request.type,
          exposureLevel: request.exposureLevel,
          search: request.search?.trim(),
        },
        ...opts('getAssets'),
      });
    },

    async getDnsRecords(request: GetDnsRecordsRequest): Promise<GetDnsRecordsResponse> {
      const id = validateIdentifier(request.investigationId);
      return apiClient.request<GetDnsRecordsResponse>(`/investigations/${id}/dns`, {
        method: 'GET',
        query: {
          recordType: request.recordType,
          host: request.host?.trim(),
        },
        ...opts('getDnsRecords'),
      });
    },

    async compareInvestigations(
      request: CompareInvestigationsRequest
    ): Promise<CompareInvestigationsResponse> {
      const validated = validateCompareRequest(request);
      return apiClient.request<CompareInvestigationsResponse>('/investigations/compare', {
        method: 'POST',
        body: validated,
        ...opts('compareInvestigations'),
      });
    },

    async generateReport(request: GenerateReportRequest): Promise<GenerateReportResponse> {
      const validated = validateGenerateReportRequest(request);
      return apiClient.request<GenerateReportResponse>(
        `/investigations/${validated.investigationId}/reports`,
        {
          method: 'POST',
          body: validated,
          ...opts('generateReport'),
        }
      );
    },

    async updateFindingRemediation(
      request: UpdateFindingRemediationRequest
    ): Promise<UpdateFindingRemediationResponse> {
      const validated = validateFindingRemediationRequest(request);
      return apiClient.request<UpdateFindingRemediationResponse>(
        `/investigations/${validated.investigationId}/findings/${validated.findingId}`,
        {
          method: 'PATCH',
          body: {
            remediationStatus: validated.remediationStatus,
            note: validated.note,
          },
          ...opts('updateFindingRemediation'),
        }
      );
    },

    async updateInvestigationStatus(
      investigationId: string,
      status: InvestigationStatus
    ): Promise<InvestigationRecord[]> {
      const id = validateIdentifier(investigationId);
      return apiClient.request<InvestigationRecord[]>(`/investigations/${id}/status`, {
        method: 'PATCH',
        body: { status },
        ...opts('updateInvestigationStatus'),
      });
    },

    async deleteInvestigation(investigationId: string): Promise<InvestigationRecord[]> {
      const id = validateIdentifier(investigationId);
      return apiClient.request<InvestigationRecord[]>(`/investigations/${id}`, {
        method: 'DELETE',
        ...opts('deleteInvestigation'),
      });
    },

    async getSettings(): Promise<WorkspaceSettings> {
      return apiClient.request<WorkspaceSettings>('/settings', {
        method: 'GET',
        ...opts('getSettings'),
      });
    },

    async saveSettings(settings: WorkspaceSettings): Promise<WorkspaceSettings> {
      if (!settings.workspaceName.trim()) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          status: 400,
          message: 'Workspace name cannot be empty.',
          retryable: false,
          timestamp: new Date().toISOString(),
        });
      }
      return apiClient.request<WorkspaceSettings>('/settings', {
        method: 'PUT',
        body: settings,
        ...opts('saveSettings'),
      });
    },

    async resetDemoWorkspace(): Promise<void> {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        status: 403,
        message: 'Demo dataset reset is only available when Demo Mock Mode is active.',
        retryable: false,
        timestamp: new Date().toISOString(),
      });
    },
  };
}

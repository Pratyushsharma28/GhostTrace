import {
  ActivityEvent,
  AssetItem,
  AuthorizationStatus,
  ConfidenceLevel,
  CreateInvestigationInput,
  DnsRecordItem,
  ExposureFinding,
  FindingRemediationStatus,
  InvestigationProfile,
  InvestigationRecord,
  InvestigationStatus,
  SeverityLevel,
  VerificationStatus,
  WorkspaceSettings,
} from './osint';

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'BACKEND_NOT_CONFIGURED'
  | 'UPSTREAM_MCP_ERROR'
  | 'INTERNAL_ERROR';

export interface ApiClientErrorPayload {
  code: ApiErrorCode;
  status: number;
  message: string;
  fieldErrors?: Record<string, string>;
  retryable: boolean;
  requestId?: string;
  timestamp: string;
}

export type AsyncOperationKey =
  | 'listInvestigations'
  | 'getInvestigation'
  | 'startInvestigation'
  | 'getInvestigationStatus'
  | 'getFindings'
  | 'getAssets'
  | 'getDnsRecords'
  | 'compareInvestigations'
  | 'generateReport'
  | 'updateFindingRemediation'
  | 'updateInvestigationStatus'
  | 'deleteInvestigation'
  | 'getSettings'
  | 'saveSettings';

export type AsyncStatus = 'idle' | 'loading' | 'success' | 'error';

export interface AsyncRequestState<T = unknown> {
  status: AsyncStatus;
  data: T | null;
  error: ApiClientErrorPayload | null;
  startedAt: string | null;
  completedAt: string | null;
}

/* -------------------------------------------------------------------------- */
/* 1. Start Investigation                                                     */
/* -------------------------------------------------------------------------- */

export interface StartInvestigationRequest extends CreateInvestigationInput {
  requestId?: string;
}

export type AsyncJobStatus = 'queued' | 'running' | InvestigationStatus | 'failed';

export interface StartInvestigationResponse {
  investigationId: string;
  targetDomain: string;
  profile: InvestigationProfile;
  status: AsyncJobStatus;
  authorizationStatus: AuthorizationStatus;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  timestamps: {
    createdAt: string;
    updatedAt: string;
    estimatedCompletionAt?: string;
  };
  investigation?: InvestigationRecord;
  message: string;
}

/* -------------------------------------------------------------------------- */
/* 2. Retrieve Investigation Status                                           */
/* -------------------------------------------------------------------------- */

export interface GetInvestigationStatusRequest {
  investigationId: string;
}

export interface GetInvestigationStatusResponse {
  investigationId: string;
  targetDomain: string;
  status: AsyncJobStatus;
  authorizationStatus: AuthorizationStatus;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  progressPercent: number;
  currentPhase: string;
  phasesCompleted: string[];
  counts: {
    assets: number;
    dnsRecords: number;
    certificates: number;
    findings: number;
  };
  timestamps: {
    createdAt: string;
    updatedAt: string;
    completedAt?: string;
  };
  errorDetail?: string;
}

/* -------------------------------------------------------------------------- */
/* 3. Retrieve Findings & Remediation Disposition                             */
/* -------------------------------------------------------------------------- */

export interface ListFindingsRequest {
  investigationId: string;
  severity?: SeverityLevel | 'all';
  remediationStatus?: FindingRemediationStatus | 'all';
  search?: string;
}

export interface ApiFindingRecord {
  id: string;
  investigationId: string;
  title: string;
  severity: SeverityLevel;
  category: ExposureFinding['category'];
  affectedAsset: string;
  confidence: ConfidenceLevel;
  evidenceSource: string;
  evidenceSnippet: string;
  summary: string;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  remediation: {
    status: FindingRemediationStatus;
    recommendationId: string;
    ownerRole?: string;
    effort?: 'Low' | 'Medium' | 'High';
    actionSteps?: string[];
    updatedAt?: string;
  };
  timestamps: {
    detectedAt: string;
    updatedAt?: string;
  };
}

export interface ListFindingsResponse {
  investigationId: string;
  targetDomain: string;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  totalCount: number;
  countsBySeverity: Record<SeverityLevel, number>;
  items: ApiFindingRecord[];
  retrievedAt: string;
}

export interface UpdateFindingRemediationRequest {
  investigationId: string;
  findingId: string;
  remediationStatus: FindingRemediationStatus;
  note?: string;
}

export interface UpdateFindingRemediationResponse {
  investigationId: string;
  findingId: string;
  remediationStatus: FindingRemediationStatus;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  updatedAt: string;
}

/* -------------------------------------------------------------------------- */
/* 4. Retrieve Assets                                                         */
/* -------------------------------------------------------------------------- */

export interface ListAssetsRequest {
  investigationId: string;
  type?: AssetItem['type'] | 'ALL';
  exposureLevel?: SeverityLevel | 'all';
  search?: string;
}

export interface ApiAssetRecord {
  id: string;
  investigationId: string;
  hostname: string;
  type: AssetItem['type'];
  resolvedIp?: string;
  asn?: string;
  provider?: string;
  severity: SeverityLevel;
  confidence: ConfidenceLevel;
  evidenceSource: string;
  verificationStatus: VerificationStatus;
  remediationNote?: string;
  isDemo: boolean;
  timestamps: {
    firstSeen: string;
    lastObserved: string;
  };
}

export interface ListAssetsResponse {
  investigationId: string;
  targetDomain: string;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  totalCount: number;
  items: ApiAssetRecord[];
  retrievedAt: string;
}

/* -------------------------------------------------------------------------- */
/* 5. Get DNS Records                                                         */
/* -------------------------------------------------------------------------- */

export interface GetDnsRecordsRequest {
  investigationId: string;
  recordType?: DnsRecordItem['recordType'] | 'ALL';
  host?: string;
}

export interface ApiDnsRecord {
  id: string;
  investigationId: string;
  host: string;
  recordType: DnsRecordItem['recordType'];
  value: string;
  ttl: number;
  severity: SeverityLevel;
  confidence: ConfidenceLevel;
  evidenceSource: string;
  verificationStatus: VerificationStatus;
  postureNote?: string;
  flag?: DnsRecordItem['flag'];
  remediationNote?: string;
  isDemo: boolean;
  timestamps: {
    observedAt: string;
  };
}

export interface GetDnsRecordsResponse {
  investigationId: string;
  targetDomain: string;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  totalCount: number;
  items: ApiDnsRecord[];
  retrievedAt: string;
}

/* -------------------------------------------------------------------------- */
/* 6. Compare Investigations                                                  */
/* -------------------------------------------------------------------------- */

export interface CompareInvestigationsRequest {
  baselineInvestigationId: string;
  targetInvestigationId: string;
}

export interface DnsChangeItem {
  host: string;
  recordType: DnsRecordItem['recordType'];
  changeType: 'added' | 'removed' | 'modified';
  beforeValue?: string;
  afterValue?: string;
  severity: SeverityLevel;
  confidence: ConfidenceLevel;
  evidenceSource: string;
  verificationStatus: VerificationStatus;
  observedAt: string;
}

export interface CompareInvestigationsResponse {
  comparisonId: string;
  isDemo: boolean;
  verificationStatus: VerificationStatus;
  comparedAt: string;
  baseline: {
    investigationId: string;
    targetDomain: string;
    exposureScore: number;
    completedAt: string;
    verificationStatus: VerificationStatus;
  };
  target: {
    investigationId: string;
    targetDomain: string;
    exposureScore: number;
    completedAt: string;
    verificationStatus: VerificationStatus;
  };
  scoreDelta: number;
  assetDiff: {
    added: ApiAssetRecord[];
    removed: ApiAssetRecord[];
    unchangedCount: number;
  };
  findingDiff: {
    added: ApiFindingRecord[];
    resolvedOrRemoved: ApiFindingRecord[];
    severityDelta: Record<SeverityLevel, number>;
  };
  dnsChanges: DnsChangeItem[];
  remediationProgress: {
    baselineResolvedCount: number;
    targetResolvedCount: number;
  };
  summary: string;
}

/* -------------------------------------------------------------------------- */
/* 7. Generate Reports                                                        */
/* -------------------------------------------------------------------------- */

export type ReportFormat = 'pdf' | 'markdown' | 'json';

export interface GenerateReportRequest {
  investigationId: string;
  format: ReportFormat;
  includeAssets: boolean;
  includeDns: boolean;
  includeCerts: boolean;
  includeEvidence: boolean;
  redactEmails: boolean;
}

export interface GenerateReportResponse {
  reportId: string;
  investigationId: string;
  targetDomain: string;
  format: ReportFormat;
  filename: string;
  mimeType: string;
  content: string;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  generatedAt: string;
  summaryMetrics: {
    exposureScore: number;
    findingCount: number;
    highOrCriticalCount: number;
    openRemediationCount: number;
  };
}

/* -------------------------------------------------------------------------- */
/* Clean Frontend <-> Backend Service Interface                               */
/* -------------------------------------------------------------------------- */

export interface GhostTraceBackendService {
  readonly mode: 'demo_mock' | 'nitrostack_server';
  listInvestigations(simulateError?: boolean): Promise<InvestigationRecord[]>;
  getInvestigationById(investigationId: string): Promise<InvestigationRecord | null>;
  listRecentActivity(): Promise<ActivityEvent[]>;
  startInvestigation(request: StartInvestigationRequest): Promise<StartInvestigationResponse>;
  getInvestigationStatus(
    request: GetInvestigationStatusRequest
  ): Promise<GetInvestigationStatusResponse>;
  getFindings(request: ListFindingsRequest): Promise<ListFindingsResponse>;
  getAssets(request: ListAssetsRequest): Promise<ListAssetsResponse>;
  getDnsRecords(request: GetDnsRecordsRequest): Promise<GetDnsRecordsResponse>;
  compareInvestigations(
    request: CompareInvestigationsRequest
  ): Promise<CompareInvestigationsResponse>;
  generateReport(request: GenerateReportRequest): Promise<GenerateReportResponse>;
  updateFindingRemediation(
    request: UpdateFindingRemediationRequest
  ): Promise<UpdateFindingRemediationResponse>;
  updateInvestigationStatus(
    investigationId: string,
    status: InvestigationStatus
  ): Promise<InvestigationRecord[]>;
  deleteInvestigation(investigationId: string): Promise<InvestigationRecord[]>;
  getSettings(): Promise<WorkspaceSettings>;
  saveSettings(settings: WorkspaceSettings): Promise<WorkspaceSettings>;
  resetDemoWorkspace(): Promise<void>;
}

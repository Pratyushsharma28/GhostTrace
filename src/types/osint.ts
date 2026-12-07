export type PageId =
  | 'dashboard'
  | 'new-investigation'
  | 'investigation-details'
  | 'exposure-graph'
  | 'history'
  | 'reports'
  | 'settings';

export type InvestigationTab =
  | 'overview'
  | 'assets'
  | 'dns'
  | 'subdomains'
  | 'certificates'
  | 'findings'
  | 'risk_analysis'
  | 'remediation';

export type SeverityLevel = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type InvestigationStatus = 'completed' | 'in_review' | 'archived';

export type AuthorizationStatus = 'verified' | 'pending_review';

export type VerificationStatus = 'verified' | 'pending_review' | 'unverified';

export type FindingRemediationStatus = 'open' | 'under_review' | 'resolved';

export type InvestigationProfile =
  | 'full_passive_footprint'
  | 'dns_and_mail_posture'
  | 'certificate_transparency';

export interface AssetItem {
  id: string;
  hostname: string;
  type: 'root_domain' | 'subdomain' | 'mail_exchange' | 'cloud_endpoint' | 'nameserver';
  resolvedIp?: string;
  asn?: string;
  provider?: string;
  firstSeen: string;
  lastObserved: string;
  source: string;
  exposureLevel: SeverityLevel;
  confidence?: ConfidenceLevel;
  verificationStatus?: VerificationStatus;
}

export interface DnsRecordItem {
  id: string;
  host: string;
  recordType: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS' | 'CAA' | 'SOA';
  value: string;
  ttl: number;
  source?: string;
  observedAt: string;
  postureNote?: string;
  flag?: 'warning' | 'nominal' | 'advisory';
  confidence?: ConfidenceLevel;
  verificationStatus?: VerificationStatus;
}

export interface CertificateItem {
  id: string;
  commonName: string;
  sanEntries: string[];
  issuer: string;
  serialFingerprint: string;
  validFrom: string;
  validTo: string;
  status: 'valid' | 'expiring_soon' | 'expired';
  ctLogSource: string;
  verificationStatus?: VerificationStatus;
}

export interface ExposureFinding {
  id: string;
  title: string;
  severity: SeverityLevel;
  category: 'DNS & Mail Security' | 'Certificate Hygiene' | 'Subdomain Exposure' | 'Email Footprint' | 'Public Metadata';
  affectedAsset: string;
  source: string;
  detectedAt: string;
  confidence: 'high' | 'medium';
  summary: string;
  evidenceSnippet: string;
  recommendationId: string;
  remediationStatus?: FindingRemediationStatus;
  remediationUpdatedAt?: string;
  verificationStatus?: VerificationStatus;
}

export interface RecommendationItem {
  id: string;
  title: string;
  priority: SeverityLevel;
  effort: 'Low' | 'Medium' | 'High';
  ownerRole: string;
  relatedFindingIds: string[];
  rationale: string;
  actionSteps: string[];
}

export interface RiskFactorBreakdown {
  id: string;
  label: string;
  category: string;
  points: number;
  maxPoints: number;
  detail: string;
}

export interface RiskAnalysisSummary {
  baselineScore: number;
  calculatedScore: number;
  residualScore: number;
  openCount: number;
  underReviewCount: number;
  resolvedCount: number;
  factors: RiskFactorBreakdown[];
}

export type GraphNodeKind = 'domain' | 'subdomain' | 'dns_record' | 'certificate' | 'email';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface ExposureGraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  subtitle: string;
  severity: SeverityLevel;
  evidenceCount: number;
  source?: string;
  discoveredAt?: string;
  confidence?: ConfidenceLevel;
  metadata: Record<string, string>;
  position: { x: number; y: number };
}

export interface ExposureGraphEdge {
  id: string;
  source: string;
  target: string;
  relationship:
    | 'resolves_to'
    | 'subdomain_of'
    | 'has_dns_record'
    | 'san_covers'
    | 'issued_for'
    | 'mx_routes'
    | 'spf_references'
    | 'dmarc_rua'
    | 'soa_contact'
    | 'public_contact';
  label: string;
  evidenceSource: string;
  evidenceDetail: string;
  observedAt: string;
  confidence?: ConfidenceLevel;
}

export interface ExposureDnaStats {
  totalNodes: number;
  totalEdges: number;
  countsByKind: Record<GraphNodeKind, number>;
  highConfidenceNodes: number;
  highConfidenceEdges: number;
  unlinkedNodes: number;
}

export interface InvestigationRecord {
  id: string;
  isDemo: boolean;
  targetDomain: string;
  authorizedEmails: string[];
  organizationName: string;
  profile: InvestigationProfile;
  status: InvestigationStatus;
  authorizationStatus?: AuthorizationStatus;
  verificationStatus?: VerificationStatus;
  exposureScore: number; // 0-100 composite passive exposure index
  createdAt: string;
  completedAt: string;
  updatedAt?: string;
  investigator: string;
  authorizationRef: string;
  scopeNotes: string;
  executiveSummary: string;
  assets: AssetItem[];
  dnsRecords: DnsRecordItem[];
  certificates: CertificateItem[];
  findings: ExposureFinding[];
  recommendations: RecommendationItem[];
  graphNodes: ExposureGraphNode[];
  graphEdges: ExposureGraphEdge[];
}

export interface ActivityEvent {
  id: string;
  isDemo: boolean;
  investigationId: string;
  domain: string;
  action: string;
  actor: string;
  timestamp: string;
  category: 'investigation' | 'report' | 'graph' | 'policy';
}

export interface CreateInvestigationInput {
  targetDomain: string;
  authorizedEmails: string[];
  organizationName: string;
  profile: InvestigationProfile;
  authorizationRef: string;
  scopeNotes: string;
  consentConfirmed: boolean;
}

export interface WorkspaceSettings {
  workspaceName: string;
  defaultProfile: InvestigationProfile;
  mcpEndpointUrl: string;
  mcpTransport: 'streamable_http' | 'sse_proxy';
  mcpConnectionMode: 'demo_mock' | 'nitrostack_server';
  requireAuthTicketRef: boolean;
  defaultReportFormat: 'pdf' | 'markdown' | 'json';
  includeEvidenceInReports: boolean;
  autoRedactionEnabled: boolean;
}

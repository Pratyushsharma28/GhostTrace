import { DEMO_ACTIVITIES, DEMO_INVESTIGATIONS, INITIAL_DEMO_SETTINGS } from '../data/demoInvestigations';
import {
  ApiAssetRecord,
  ApiDnsRecord,
  ApiFindingRecord,
  CompareInvestigationsRequest,
  CompareInvestigationsResponse,
  DnsChangeItem,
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
  AssetItem,
  CreateInvestigationInput,
  DnsRecordItem,
  ExposureFinding,
  FindingRemediationStatus,
  InvestigationRecord,
  InvestigationStatus,
  SeverityLevel,
  WorkspaceSettings,
} from '../types/osint';
import {
  ApiClientError,
  apiClient,
  apiOperationTracker,
  sanitizeDomainInput,
  validateCompareRequest,
  validateFindingRemediationRequest,
  validateGenerateReportRequest,
  validateIdentifier,
  validateStartInvestigationRequest,
} from './apiClient';
import { createRemoteOsintAdapter } from './remoteOsintAdapter';

/**
 * Separated OSINT Data Service Layer (Development DEMO Fallback + Adapter Resolver)
 * ---------------------------------------------------------------------------------
 * All records synthesized or served by `demoOsintService` carry `isDemo: true` and
 * `verificationStatus: 'unverified'`. When a live backend proxy is configured via
 * `VITE_API_BASE_URL` and enabled in Settings, `resolveOsintService` delegates to
 * `createRemoteOsintAdapter`, keeping all MCP credentials and Gemini keys strictly
 * server-side.
 */

const STORAGE_KEY_INVESTIGATIONS = 'ghosttrace_demo_investigations_v1';
const STORAGE_KEY_ACTIVITIES = 'ghosttrace_demo_activities_v1';
const STORAGE_KEY_SETTINGS = 'ghosttrace_demo_settings_v1';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveToStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function normalizeInvestigationRecord(inv: InvestigationRecord): InvestigationRecord {
  const verificationStatus = inv.verificationStatus ?? (inv.isDemo ? 'unverified' : 'verified');
  return {
    ...inv,
    authorizationStatus: inv.authorizationStatus ?? 'verified',
    verificationStatus,
    updatedAt: inv.updatedAt ?? inv.completedAt,
    assets: inv.assets.map((a) => ({
      ...a,
      confidence: a.confidence ?? 'high',
      verificationStatus: a.verificationStatus ?? verificationStatus,
    })),
    dnsRecords: inv.dnsRecords.map((rec) => ({
      ...rec,
      source: rec.source ?? 'Passive DNS Telemetry (Demo)',
      confidence: rec.confidence ?? 'high',
      verificationStatus: rec.verificationStatus ?? verificationStatus,
    })),
    certificates: inv.certificates.map((cert) => ({
      ...cert,
      verificationStatus: cert.verificationStatus ?? verificationStatus,
    })),
    findings: inv.findings.map((f) => ({
      ...f,
      remediationStatus: f.remediationStatus ?? 'open',
      verificationStatus: f.verificationStatus ?? verificationStatus,
    })),
  };
}

function toApiAsset(asset: AssetItem, inv: InvestigationRecord): ApiAssetRecord {
  return {
    id: asset.id,
    investigationId: inv.id,
    hostname: asset.hostname,
    type: asset.type,
    resolvedIp: asset.resolvedIp,
    asn: asset.asn,
    provider: asset.provider,
    severity: asset.exposureLevel,
    confidence: asset.confidence ?? 'high',
    evidenceSource: asset.source,
    verificationStatus: asset.verificationStatus ?? (inv.isDemo ? 'unverified' : 'verified'),
    isDemo: inv.isDemo,
    timestamps: {
      firstSeen: asset.firstSeen,
      lastObserved: asset.lastObserved,
    },
  };
}

function toApiDns(rec: DnsRecordItem, inv: InvestigationRecord): ApiDnsRecord {
  const severity: SeverityLevel =
    rec.flag === 'warning' ? 'medium' : rec.flag === 'advisory' ? 'low' : 'info';
  return {
    id: rec.id,
    investigationId: inv.id,
    host: rec.host,
    recordType: rec.recordType,
    value: rec.value,
    ttl: rec.ttl,
    severity,
    confidence: rec.confidence ?? 'high',
    evidenceSource: rec.source ?? 'Passive DNS Telemetry (Demo)',
    verificationStatus: rec.verificationStatus ?? (inv.isDemo ? 'unverified' : 'verified'),
    postureNote: rec.postureNote,
    flag: rec.flag,
    isDemo: inv.isDemo,
    timestamps: {
      observedAt: rec.observedAt,
    },
  };
}

function toApiFinding(f: ExposureFinding, inv: InvestigationRecord): ApiFindingRecord {
  const rec = inv.recommendations.find((r) => r.id === f.recommendationId);
  return {
    id: f.id,
    investigationId: inv.id,
    title: f.title,
    severity: f.severity,
    category: f.category,
    affectedAsset: f.affectedAsset,
    confidence: f.confidence,
    evidenceSource: f.source,
    evidenceSnippet: f.evidenceSnippet,
    summary: f.summary,
    verificationStatus: f.verificationStatus ?? (inv.isDemo ? 'unverified' : 'verified'),
    isDemo: inv.isDemo,
    remediation: {
      status: f.remediationStatus ?? 'open',
      recommendationId: f.recommendationId,
      ownerRole: rec?.ownerRole,
      effort: rec?.effort,
      actionSteps: rec?.actionSteps,
      updatedAt: f.remediationUpdatedAt,
    },
    timestamps: {
      detectedAt: f.detectedAt,
      updatedAt: f.remediationUpdatedAt,
    },
  };
}

function maskEmailValue(value: string, redact: boolean): string {
  if (!redact) return value;
  return value.replace(
    /([a-zA-Z0-9._%+-])([a-zA-Z0-9._%+-]*)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g,
    (_m, first: string, _rest: string, domain: string) => `${first}***@${domain}`
  );
}

function findDemoInvestigationOrThrow(id: string): InvestigationRecord {
  const validatedId = validateIdentifier(id);
  const list = loadFromStorage<InvestigationRecord[]>(STORAGE_KEY_INVESTIGATIONS, DEMO_INVESTIGATIONS);
  const found = list.find((item) => item.id === validatedId);
  if (!found) {
    throw new ApiClientError({
      code: 'NOT_FOUND',
      status: 404,
      message: `Investigation "${validatedId}" was not found in local demo workspace.`,
      retryable: false,
      timestamp: new Date().toISOString(),
    });
  }
  return normalizeInvestigationRecord(found);
}

export const demoOsintService: GhostTraceBackendService = {
  mode: 'demo_mock',

  async listInvestigations(simulateError = false): Promise<InvestigationRecord[]> {
    return apiOperationTracker.track('listInvestigations', async () => {
      await delay(240);
      if (simulateError) {
        throw new ApiClientError({
          code: 'INTERNAL_ERROR',
          status: 500,
          message: 'Unable to reach passive OSINT data adapter (Demo simulated error).',
          retryable: true,
          timestamp: new Date().toISOString(),
        });
      }
      const list = loadFromStorage<InvestigationRecord[]>(
        STORAGE_KEY_INVESTIGATIONS,
        DEMO_INVESTIGATIONS
      );
      return list.map(normalizeInvestigationRecord);
    });
  },

  async getInvestigationById(investigationId: string): Promise<InvestigationRecord | null> {
    return apiOperationTracker.track('getInvestigation', async () => {
      const id = validateIdentifier(investigationId);
      await delay(140);
      const list = loadFromStorage<InvestigationRecord[]>(
        STORAGE_KEY_INVESTIGATIONS,
        DEMO_INVESTIGATIONS
      );
      const found = list.find((item) => item.id === id);
      return found ? normalizeInvestigationRecord(found) : null;
    });
  },

  async listRecentActivity(): Promise<ActivityEvent[]> {
    await delay(160);
    return loadFromStorage<ActivityEvent[]>(STORAGE_KEY_ACTIVITIES, DEMO_ACTIVITIES);
  },

  async startInvestigation(
    request: StartInvestigationRequest
  ): Promise<StartInvestigationResponse> {
    return apiOperationTracker.track('startInvestigation', async () => {
      const validated = validateStartInvestigationRequest(request);
      await delay(600);

      const domain = sanitizeDomainInput(validated.targetDomain);
      const id = `inv-demo-${Date.now().toString(36)}`;
      const nowIso = new Date().toISOString();
      const todayDate = nowIso.slice(0, 10);
      const emails =
        validated.authorizedEmails.length > 0
          ? validated.authorizedEmails
          : [`security@${domain}`];
      const primaryEmail = emails[0];

      const record: InvestigationRecord = normalizeInvestigationRecord({
        id,
        isDemo: true,
        targetDomain: domain,
        authorizedEmails: emails,
        organizationName: validated.organizationName || `${domain} (Demo Target)`,
        profile: validated.profile,
        status: 'completed',
        authorizationStatus: 'verified',
        verificationStatus: 'unverified',
        exposureScore: validated.profile === 'full_passive_footprint' ? 58 : 44,
        createdAt: nowIso,
        completedAt: nowIso,
        updatedAt: nowIso,
        investigator: 'Analyst (Demo)',
        authorizationRef:
          validated.authorizationRef || `AUTH-DEMO-${Math.floor(1000 + Math.random() * 9000)}`,
        scopeNotes:
          validated.scopeNotes ||
          `Authorized passive OSINT demo baseline for ${domain} and ${emails.join(', ')}.`,
        executiveSummary: `Demo passive OSINT summary synthesized for ${domain}. Sample records illustrate Certificate Transparency subdomain discovery, passive DNS/DMARC posture evaluation, and authorized email footprint mapping. Configure VITE_API_BASE_URL to connect your backend NitroStack MCP proxy for live lookups.`,
        assets: [
          {
            id: `${id}-ast-1`,
            hostname: domain,
            type: 'root_domain',
            resolvedIp: '198.51.100.18',
            asn: 'AS13335',
            provider: 'Demo Edge Network',
            firstSeen: '2023-04-12',
            lastObserved: todayDate,
            source: 'Passive DNS (Demo)',
            exposureLevel: 'info',
            confidence: 'high',
            verificationStatus: 'unverified',
          },
          {
            id: `${id}-ast-2`,
            hostname: `api.${domain}`,
            type: 'subdomain',
            resolvedIp: '198.51.100.74',
            asn: 'AS16509',
            provider: 'Demo Cloud East',
            firstSeen: '2024-07-08',
            lastObserved: todayDate,
            source: 'CT Log SAN (Demo)',
            exposureLevel: 'medium',
            confidence: 'high',
            verificationStatus: 'unverified',
          },
          {
            id: `${id}-ast-3`,
            hostname: `portal.${domain}`,
            type: 'subdomain',
            resolvedIp: '198.51.100.91',
            asn: 'AS16509',
            provider: 'Demo Cloud East',
            firstSeen: '2025-01-19',
            lastObserved: todayDate,
            source: 'CT Log SAN (Demo)',
            exposureLevel: 'low',
            confidence: 'high',
            verificationStatus: 'unverified',
          },
          {
            id: `${id}-ast-4`,
            hostname: `mx1.${domain}`,
            type: 'mail_exchange',
            resolvedIp: '192.0.2.44',
            asn: 'AS15169',
            provider: 'Demo Mail Relay',
            firstSeen: '2023-04-12',
            lastObserved: todayDate,
            source: 'DNS MX (Demo)',
            exposureLevel: 'low',
            confidence: 'high',
            verificationStatus: 'unverified',
          },
        ],
        dnsRecords: [
          {
            id: `${id}-dns-1`,
            host: domain,
            recordType: 'A',
            value: '198.51.100.18',
            ttl: 300,
            source: 'Passive DNS Zone Mirror (Demo)',
            observedAt: nowIso,
            postureNote: 'Sample root edge IP resolution',
            flag: 'nominal',
          },
          {
            id: `${id}-dns-2`,
            host: domain,
            recordType: 'TXT',
            value: 'v=spf1 include:_spf.demo-relay.example ~all',
            ttl: 3600,
            source: 'Passive DNS TXT Cache (Demo)',
            observedAt: nowIso,
            postureNote: 'Demo SPF SoftFail policy detected (~all)',
            flag: 'warning',
          },
          {
            id: `${id}-dns-3`,
            host: `_dmarc.${domain}`,
            recordType: 'TXT',
            value: `v=DMARC1; p=quarantine; rua=mailto:${primaryEmail}`,
            ttl: 3600,
            source: 'Passive DNS TXT Cache (Demo)',
            observedAt: nowIso,
            postureNote: 'Demo DMARC quarantine policy active',
            flag: 'nominal',
          },
        ],
        certificates: [
          {
            id: `${id}-cert-1`,
            commonName: domain,
            sanEntries: [domain, `api.${domain}`, `portal.${domain}`],
            issuer: 'Demo Public CA R3',
            serialFingerprint: '0A:41:C8:19:77:03:E2:5D:88:10',
            validFrom: todayDate,
            validTo: '2027-03-07',
            status: 'valid',
            ctLogSource: 'Demo CT Mirror Log',
          },
        ],
        findings: [
          {
            id: `${id}-fnd-1`,
            title: `Sample SPF SoftFail Configuration Observed on ${domain}`,
            severity: 'medium',
            category: 'DNS & Mail Security',
            affectedAsset: domain,
            source: 'Passive DNS TXT (Demo)',
            detectedAt: nowIso,
            confidence: 'high',
            summary: `Demo finding: The sample SPF record for ${domain} uses ~all instead of strict -all enforcement.`,
            evidenceSnippet: `${domain} TXT "v=spf1 include:_spf.demo-relay.example ~all"`,
            recommendationId: `${id}-rec-1`,
            remediationStatus: 'open',
            verificationStatus: 'unverified',
          },
          {
            id: `${id}-fnd-2`,
            title: `CT Log Exposes API & Portal Subdomain Topology for ${domain}`,
            severity: 'low',
            category: 'Subdomain Exposure',
            affectedAsset: `api.${domain}`,
            source: 'CT Log SAN (Demo)',
            detectedAt: nowIso,
            confidence: 'high',
            summary: `Demo finding: Public Certificate Transparency entries enumerate api.${domain} and portal.${domain} in shared SAN fields.`,
            evidenceSnippet: `SAN: ${domain}, api.${domain}, portal.${domain}`,
            recommendationId: `${id}-rec-2`,
            remediationStatus: 'open',
            verificationStatus: 'unverified',
          },
        ],
        recommendations: [
          {
            id: `${id}-rec-1`,
            title: 'Enforce Strict SPF (-all) and Validate DMARC Reject Readiness',
            priority: 'medium',
            effort: 'Low',
            ownerRole: 'Messaging Operations',
            relatedFindingIds: [`${id}-fnd-1`],
            rationale: 'Tightens mail authentication posture against unauthorized sender spoofing.',
            actionSteps: [
              'Audit authorized third-party senders via DMARC aggregate reports.',
              'Update SPF qualifier from ~all to -all and evaluate p=reject.',
            ],
          },
          {
            id: `${id}-rec-2`,
            title: 'Separate Internal and Public Certificate SAN Boundaries',
            priority: 'low',
            effort: 'Low',
            ownerRole: 'Platform Security',
            relatedFindingIds: [`${id}-fnd-2`],
            rationale: 'Reduces passive topology leakage through shared multi-domain public certificates.',
            actionSteps: [
              'Issue separate leaf certificates for internal-facing or partner-only gateways.',
            ],
          },
        ],
        graphNodes: [],
        graphEdges: [],
      });

      const existing = loadFromStorage<InvestigationRecord[]>(
        STORAGE_KEY_INVESTIGATIONS,
        DEMO_INVESTIGATIONS
      );
      saveToStorage(STORAGE_KEY_INVESTIGATIONS, [record, ...existing]);

      const activities = loadFromStorage<ActivityEvent[]>(
        STORAGE_KEY_ACTIVITIES,
        DEMO_ACTIVITIES
      );
      const newActivity: ActivityEvent = {
        id: `act-${Date.now().toString(36)}`,
        isDemo: true,
        investigationId: record.id,
        domain: record.targetDomain,
        action: `Created demo passive OSINT investigation (${record.profile.replace(/_/g, ' ')})`,
        actor: record.investigator,
        timestamp: nowIso,
        category: 'investigation',
      };
      saveToStorage(STORAGE_KEY_ACTIVITIES, [newActivity, ...activities]);

      return {
        investigationId: record.id,
        targetDomain: record.targetDomain,
        profile: record.profile,
        status: record.status,
        authorizationStatus: record.authorizationStatus ?? 'verified',
        verificationStatus: 'unverified',
        isDemo: true,
        timestamps: {
          createdAt: record.createdAt,
          updatedAt: record.updatedAt ?? record.completedAt,
        },
        investigation: record,
        message: `Synthesized local DEMO passive OSINT investigation for ${record.targetDomain}.`,
      };
    });
  },

  async getInvestigationStatus(
    request: GetInvestigationStatusRequest
  ): Promise<GetInvestigationStatusResponse> {
    return apiOperationTracker.track('getInvestigationStatus', async () => {
      await delay(120);
      const inv = findDemoInvestigationOrThrow(request.investigationId);
      return {
        investigationId: inv.id,
        targetDomain: inv.targetDomain,
        status: inv.status,
        authorizationStatus: inv.authorizationStatus ?? 'verified',
        verificationStatus: inv.verificationStatus ?? 'unverified',
        isDemo: inv.isDemo,
        progressPercent: 100,
        currentPhase: 'Completed (DEMO Sample)',
        phasesCompleted: [
          'Authorization Verified',
          'Passive DNS Resolution',
          'Certificate Transparency Correlation',
          'Exposure DNA Graph Synthesis',
        ],
        counts: {
          assets: inv.assets.length,
          dnsRecords: inv.dnsRecords.length,
          certificates: inv.certificates.length,
          findings: inv.findings.length,
        },
        timestamps: {
          createdAt: inv.createdAt,
          updatedAt: inv.updatedAt ?? inv.completedAt,
          completedAt: inv.completedAt,
        },
      };
    });
  },

  async getFindings(request: ListFindingsRequest): Promise<ListFindingsResponse> {
    return apiOperationTracker.track('getFindings', async () => {
      await delay(130);
      const inv = findDemoInvestigationOrThrow(request.investigationId);
      const q = (request.search ?? '').trim().toLowerCase();

      const countsBySeverity: Record<SeverityLevel, number> = {
        critical: 0,
        high: 0,
        medium: 0,
        low: 0,
        info: 0,
      };

      const filtered = inv.findings.filter((f) => {
        countsBySeverity[f.severity] += 1;
        if (request.severity && request.severity !== 'all' && f.severity !== request.severity) {
          return false;
        }
        const status = f.remediationStatus ?? 'open';
        if (
          request.remediationStatus &&
          request.remediationStatus !== 'all' &&
          status !== request.remediationStatus
        ) {
          return false;
        }
        if (!q) return true;
        return (
          f.title.toLowerCase().includes(q) ||
          f.affectedAsset.toLowerCase().includes(q) ||
          f.source.toLowerCase().includes(q) ||
          f.summary.toLowerCase().includes(q)
        );
      });

      return {
        investigationId: inv.id,
        targetDomain: inv.targetDomain,
        verificationStatus: inv.verificationStatus ?? 'unverified',
        isDemo: inv.isDemo,
        totalCount: filtered.length,
        countsBySeverity,
        items: filtered.map((f) => toApiFinding(f, inv)),
        retrievedAt: new Date().toISOString(),
      };
    });
  },

  async getAssets(request: ListAssetsRequest): Promise<ListAssetsResponse> {
    return apiOperationTracker.track('getAssets', async () => {
      await delay(130);
      const inv = findDemoInvestigationOrThrow(request.investigationId);
      const q = (request.search ?? '').trim().toLowerCase();

      const filtered = inv.assets.filter((a) => {
        if (request.type && request.type !== 'ALL' && a.type !== request.type) return false;
        if (
          request.exposureLevel &&
          request.exposureLevel !== 'all' &&
          a.exposureLevel !== request.exposureLevel
        ) {
          return false;
        }
        if (!q) return true;
        return (
          a.hostname.toLowerCase().includes(q) ||
          (a.resolvedIp ?? '').toLowerCase().includes(q) ||
          a.source.toLowerCase().includes(q)
        );
      });

      return {
        investigationId: inv.id,
        targetDomain: inv.targetDomain,
        verificationStatus: inv.verificationStatus ?? 'unverified',
        isDemo: inv.isDemo,
        totalCount: filtered.length,
        items: filtered.map((a) => toApiAsset(a, inv)),
        retrievedAt: new Date().toISOString(),
      };
    });
  },

  async getDnsRecords(request: GetDnsRecordsRequest): Promise<GetDnsRecordsResponse> {
    return apiOperationTracker.track('getDnsRecords', async () => {
      await delay(130);
      const inv = findDemoInvestigationOrThrow(request.investigationId);
      const hostFilter = (request.host ?? '').trim().toLowerCase();

      const filtered = inv.dnsRecords.filter((r) => {
        if (request.recordType && request.recordType !== 'ALL' && r.recordType !== request.recordType) {
          return false;
        }
        if (hostFilter && !r.host.toLowerCase().includes(hostFilter)) return false;
        return true;
      });

      return {
        investigationId: inv.id,
        targetDomain: inv.targetDomain,
        verificationStatus: inv.verificationStatus ?? 'unverified',
        isDemo: inv.isDemo,
        totalCount: filtered.length,
        items: filtered.map((r) => toApiDns(r, inv)),
        retrievedAt: new Date().toISOString(),
      };
    });
  },

  async compareInvestigations(
    request: CompareInvestigationsRequest
  ): Promise<CompareInvestigationsResponse> {
    return apiOperationTracker.track('compareInvestigations', async () => {
      const validated = validateCompareRequest(request);
      await delay(200);

      const baseline = findDemoInvestigationOrThrow(validated.baselineInvestigationId);
      const target = findDemoInvestigationOrThrow(validated.targetInvestigationId);

      const baseHosts = new Set(baseline.assets.map((a) => a.hostname.toLowerCase()));
      const targetHosts = new Set(target.assets.map((a) => a.hostname.toLowerCase()));

      const addedAssets = target.assets
        .filter((a) => !baseHosts.has(a.hostname.toLowerCase()))
        .map((a) => toApiAsset(a, target));
      const removedAssets = baseline.assets
        .filter((a) => !targetHosts.has(a.hostname.toLowerCase()))
        .map((a) => toApiAsset(a, baseline));
      const unchangedCount = target.assets.filter((a) =>
        baseHosts.has(a.hostname.toLowerCase())
      ).length;

      const baseFindingKeys = new Set(
        baseline.findings.map((f) => `${f.title}::${f.affectedAsset.toLowerCase()}`)
      );
      const targetFindingKeys = new Set(
        target.findings.map((f) => `${f.title}::${f.affectedAsset.toLowerCase()}`)
      );

      const addedFindings = target.findings
        .filter((f) => !baseFindingKeys.has(`${f.title}::${f.affectedAsset.toLowerCase()}`))
        .map((f) => toApiFinding(f, target));
      const removedFindings = baseline.findings
        .filter((f) => !targetFindingKeys.has(`${f.title}::${f.affectedAsset.toLowerCase()}`))
        .map((f) => toApiFinding(f, baseline));

      const severityDelta: Record<SeverityLevel, number> = {
        critical: 0,
        high: 0,
        medium: 0,
        low: 0,
        info: 0,
      };
      for (const f of target.findings) severityDelta[f.severity] += 1;
      for (const f of baseline.findings) severityDelta[f.severity] -= 1;

      const dnsChanges: DnsChangeItem[] = [];
      const baseDnsMap = new Map(
        baseline.dnsRecords.map((r) => [`${r.host.toLowerCase()}::${r.recordType}`, r])
      );
      const targetDnsMap = new Map(
        target.dnsRecords.map((r) => [`${r.host.toLowerCase()}::${r.recordType}`, r])
      );

      for (const [key, rec] of targetDnsMap.entries()) {
        const prev = baseDnsMap.get(key);
        if (!prev) {
          dnsChanges.push({
            host: rec.host,
            recordType: rec.recordType,
            changeType: 'added',
            afterValue: rec.value,
            severity: rec.flag === 'warning' ? 'medium' : 'info',
            confidence: 'high',
            evidenceSource: rec.source ?? 'Passive DNS Telemetry (Demo)',
            verificationStatus: target.verificationStatus ?? 'unverified',
            observedAt: rec.observedAt,
          });
        } else if (prev.value !== rec.value) {
          dnsChanges.push({
            host: rec.host,
            recordType: rec.recordType,
            changeType: 'modified',
            beforeValue: prev.value,
            afterValue: rec.value,
            severity: rec.flag === 'warning' ? 'medium' : 'low',
            confidence: 'high',
            evidenceSource: rec.source ?? 'Passive DNS Telemetry (Demo)',
            verificationStatus: target.verificationStatus ?? 'unverified',
            observedAt: rec.observedAt,
          });
        }
      }
      for (const [key, rec] of baseDnsMap.entries()) {
        if (!targetDnsMap.has(key)) {
          dnsChanges.push({
            host: rec.host,
            recordType: rec.recordType,
            changeType: 'removed',
            beforeValue: rec.value,
            severity: 'info',
            confidence: 'high',
            evidenceSource: rec.source ?? 'Passive DNS Telemetry (Demo)',
            verificationStatus: baseline.verificationStatus ?? 'unverified',
            observedAt: rec.observedAt,
          });
        }
      }

      const scoreDelta = target.exposureScore - baseline.exposureScore;

      return {
        comparisonId: `cmp-demo-${Date.now().toString(36)}`,
        isDemo: baseline.isDemo || target.isDemo,
        verificationStatus: 'unverified',
        comparedAt: new Date().toISOString(),
        baseline: {
          investigationId: baseline.id,
          targetDomain: baseline.targetDomain,
          exposureScore: baseline.exposureScore,
          completedAt: baseline.completedAt,
          verificationStatus: baseline.verificationStatus ?? 'unverified',
        },
        target: {
          investigationId: target.id,
          targetDomain: target.targetDomain,
          exposureScore: target.exposureScore,
          completedAt: target.completedAt,
          verificationStatus: target.verificationStatus ?? 'unverified',
        },
        scoreDelta,
        assetDiff: {
          added: addedAssets,
          removed: removedAssets,
          unchangedCount,
        },
        findingDiff: {
          added: addedFindings,
          resolvedOrRemoved: removedFindings,
          severityDelta,
        },
        dnsChanges,
        remediationProgress: {
          baselineResolvedCount: baseline.findings.filter(
            (f) => f.remediationStatus === 'resolved'
          ).length,
          targetResolvedCount: target.findings.filter(
            (f) => f.remediationStatus === 'resolved'
          ).length,
        },
        summary: `DEMO comparison: ${target.targetDomain} (${target.exposureScore}) vs ${baseline.targetDomain} (${baseline.exposureScore}) shows a score delta of ${scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta} pts with ${addedAssets.length} new and ${removedAssets.length} removed asset(s).`,
      };
    });
  },

  async generateReport(request: GenerateReportRequest): Promise<GenerateReportResponse> {
    return apiOperationTracker.track('generateReport', async () => {
      const validated = validateGenerateReportRequest(request);
      await delay(150);

      const inv = findDemoInvestigationOrThrow(validated.investigationId);
      const generatedAt = new Date().toISOString();
      const highOrCriticalCount = inv.findings.filter(
        (f) => f.severity === 'critical' || f.severity === 'high'
      ).length;
      const openRemediationCount = inv.findings.filter(
        (f) => (f.remediationStatus ?? 'open') !== 'resolved'
      ).length;

      let content = '';
      let mimeType = 'text/plain;charset=utf-8';
      let ext: string = validated.format;

      if (validated.format === 'json') {
        mimeType = 'application/json;charset=utf-8';
        content = JSON.stringify(
          {
            isDemo: inv.isDemo,
            verificationStatus: inv.verificationStatus ?? 'unverified',
            investigationId: inv.id,
            targetDomain: inv.targetDomain,
            generatedAt,
            exposureScore: inv.exposureScore,
            executiveSummary: maskEmailValue(inv.executiveSummary, validated.redactEmails),
            findings: inv.findings.map((f) => toApiFinding(f, inv)),
            ...(validated.includeAssets
              ? { assets: inv.assets.map((a) => toApiAsset(a, inv)) }
              : {}),
            ...(validated.includeDns
              ? { dnsRecords: inv.dnsRecords.map((r) => toApiDns(r, inv)) }
              : {}),
            ...(validated.includeCerts ? { certificates: inv.certificates } : {}),
          },
          null,
          2
        );
      } else {
        mimeType = 'text/markdown;charset=utf-8';
        ext = validated.format === 'pdf' ? 'md' : 'md';
        content = [
          `# GhostTrace Passive OSINT Report (${inv.isDemo ? 'DEMO' : 'VERIFIED'})`,
          `Target: ${inv.targetDomain} · Investigation ID: ${inv.id} · Score: ${inv.exposureScore}/100`,
          ``,
          maskEmailValue(inv.executiveSummary, validated.redactEmails),
        ].join('\n');
      }

      return {
        reportId: `rpt-demo-${Date.now().toString(36)}`,
        investigationId: inv.id,
        targetDomain: inv.targetDomain,
        format: validated.format,
        filename: `ghosttrace-${inv.isDemo ? 'demo' : 'report'}-${inv.targetDomain}.${ext}`,
        mimeType,
        content,
        verificationStatus: inv.verificationStatus ?? 'unverified',
        isDemo: inv.isDemo,
        generatedAt,
        summaryMetrics: {
          exposureScore: inv.exposureScore,
          findingCount: inv.findings.length,
          highOrCriticalCount,
          openRemediationCount,
        },
      };
    });
  },

  async updateFindingRemediation(
    request: UpdateFindingRemediationRequest
  ): Promise<UpdateFindingRemediationResponse> {
    return apiOperationTracker.track('updateFindingRemediation', async () => {
      const validated = validateFindingRemediationRequest(request);
      await delay(140);

      const nowIso = new Date().toISOString();
      const existing = loadFromStorage<InvestigationRecord[]>(
        STORAGE_KEY_INVESTIGATIONS,
        DEMO_INVESTIGATIONS
      );
      let targetDomain = '';
      let findingTitle = '';
      let isDemo = true;

      const updated = existing.map((item) => {
        if (item.id !== validated.investigationId) return normalizeInvestigationRecord(item);
        targetDomain = item.targetDomain;
        isDemo = item.isDemo;
        const findings = item.findings.map((f) => {
          if (f.id !== validated.findingId) return f;
          findingTitle = f.title;
          return {
            ...f,
            remediationStatus: validated.remediationStatus,
            remediationUpdatedAt: nowIso,
          };
        });
        return normalizeInvestigationRecord({
          ...item,
          updatedAt: nowIso,
          findings,
        });
      });

      if (!targetDomain || !findingTitle) {
        throw new ApiClientError({
          code: 'NOT_FOUND',
          status: 404,
          message: 'Finding or investigation not found for remediation update.',
          retryable: false,
          timestamp: nowIso,
        });
      }

      saveToStorage(STORAGE_KEY_INVESTIGATIONS, updated);

      const statusLabel =
        validated.remediationStatus === 'under_review'
          ? 'Under Review'
          : validated.remediationStatus === 'resolved'
          ? 'Resolved'
          : 'Open';
      const activities = loadFromStorage<ActivityEvent[]>(
        STORAGE_KEY_ACTIVITIES,
        DEMO_ACTIVITIES
      );
      const newEvent: ActivityEvent = {
        id: `act-${Date.now().toString(36)}`,
        isDemo: true,
        investigationId: validated.investigationId,
        domain: targetDomain,
        action: `Marked finding "${findingTitle}" as ${statusLabel}`,
        actor: 'Analyst (Demo)',
        timestamp: nowIso,
        category: 'policy',
      };
      saveToStorage(STORAGE_KEY_ACTIVITIES, [newEvent, ...activities]);

      return {
        investigationId: validated.investigationId,
        findingId: validated.findingId,
        remediationStatus: validated.remediationStatus,
        verificationStatus: isDemo ? 'unverified' : 'verified',
        isDemo,
        updatedAt: nowIso,
      };
    });
  },

  async updateInvestigationStatus(
    id: string,
    status: InvestigationStatus
  ): Promise<InvestigationRecord[]> {
    return apiOperationTracker.track('updateInvestigationStatus', async () => {
      const validatedId = validateIdentifier(id);
      await delay(140);
      const nowIso = new Date().toISOString();
      const existing = loadFromStorage<InvestigationRecord[]>(
        STORAGE_KEY_INVESTIGATIONS,
        DEMO_INVESTIGATIONS
      );
      const updated = existing.map((item) =>
        item.id === validatedId
          ? normalizeInvestigationRecord({ ...item, status, updatedAt: nowIso })
          : normalizeInvestigationRecord(item)
      );
      saveToStorage(STORAGE_KEY_INVESTIGATIONS, updated);
      return updated;
    });
  },

  async deleteInvestigation(id: string): Promise<InvestigationRecord[]> {
    return apiOperationTracker.track('deleteInvestigation', async () => {
      const validatedId = validateIdentifier(id);
      await delay(150);
      const existing = loadFromStorage<InvestigationRecord[]>(
        STORAGE_KEY_INVESTIGATIONS,
        DEMO_INVESTIGATIONS
      );
      const updated = existing.filter((item) => item.id !== validatedId);
      saveToStorage(STORAGE_KEY_INVESTIGATIONS, updated);

      const existingActivities = loadFromStorage<ActivityEvent[]>(
        STORAGE_KEY_ACTIVITIES,
        DEMO_ACTIVITIES
      );
      const updatedActivities = existingActivities.filter(
        (act) => act.investigationId !== validatedId
      );
      saveToStorage(STORAGE_KEY_ACTIVITIES, updatedActivities);

      return updated;
    });
  },

  async getSettings(): Promise<WorkspaceSettings> {
    return apiOperationTracker.track('getSettings', async () => {
      await delay(120);
      const stored = loadFromStorage<WorkspaceSettings>(
        STORAGE_KEY_SETTINGS,
        INITIAL_DEMO_SETTINGS
      );
      const cleanEndpoint = stored.mcpEndpointUrl.includes('.example')
        ? '/api'
        : stored.mcpEndpointUrl;
      return {
        ...INITIAL_DEMO_SETTINGS,
        ...stored,
        mcpEndpointUrl: cleanEndpoint,
      };
    });
  },

  async saveSettings(settings: WorkspaceSettings): Promise<WorkspaceSettings> {
    return apiOperationTracker.track('saveSettings', async () => {
      await delay(180);
      saveToStorage(STORAGE_KEY_SETTINGS, settings);
      return settings;
    });
  },

  async resetDemoWorkspace(): Promise<void> {
    await delay(200);
    saveToStorage(STORAGE_KEY_INVESTIGATIONS, DEMO_INVESTIGATIONS);
    saveToStorage(STORAGE_KEY_ACTIVITIES, DEMO_ACTIVITIES);
    saveToStorage(STORAGE_KEY_SETTINGS, INITIAL_DEMO_SETTINGS);
  },
};

/**
 * Resolves the active GhostTrace backend adapter.
 * Defaults strictly to `demoOsintService` unless live backend proxy mode is explicitly
 * selected AND a valid backend API base URL (`VITE_API_BASE_URL` or proxy path) is configured.
 */
export function resolveOsintService(settings?: WorkspaceSettings): GhostTraceBackendService {
  if (
    settings?.mcpConnectionMode === 'nitrostack_server' &&
    apiClient.isConfigured(settings.mcpEndpointUrl)
  ) {
    return createRemoteOsintAdapter(settings.mcpEndpointUrl);
  }
  return demoOsintService;
}

/**
 * Backward-compatible facade preserving all existing call sites in App.tsx and pages.
 */
export const osintService = {
  ...demoOsintService,

  async createDemoInvestigation(input: CreateInvestigationInput): Promise<InvestigationRecord> {
    const res = await demoOsintService.startInvestigation(input);
    if (!res.investigation) {
      throw new ApiClientError({
        code: 'INTERNAL_ERROR',
        status: 500,
        message: 'Demo investigation response omitted synthesized record.',
        retryable: false,
        timestamp: new Date().toISOString(),
      });
    }
    return res.investigation;
  },

  async updateFindingStatus(
    investigationId: string,
    findingId: string,
    remediationStatus: FindingRemediationStatus
  ): Promise<InvestigationRecord[]> {
    await demoOsintService.updateFindingRemediation({
      investigationId,
      findingId,
      remediationStatus,
    });
    return demoOsintService.listInvestigations();
  },
};

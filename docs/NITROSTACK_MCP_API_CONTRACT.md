# GhostTrace Backend API & NitroStack MCP Integration Contract

## Security & Deployment Boundary

- **Browser Frontend (`VITE_API_BASE_URL`)**: Points strictly to GhostTrace's own same-origin or internal HTTPS backend API proxy (e.g., `/api`). Never point the browser directly to an upstream NitroStack MCP endpoint.
- **Backend Server (`process.env`)**: Stores `NITROSTACK_MCP_URL`, `NITROSTACK_MCP_API_KEY`, `GEMINI_API_KEY`, and any OSINT vendor tokens strictly in server environment variables.
- **Fallback Behavior**: When `mcpConnectionMode === 'demo_mock'` or no backend proxy is configured, GhostTrace routes through `demoOsintService` with every artifact explicitly tagged `isDemo: true` and `verificationStatus: "unverified"`.

---

## Expected Backend Endpoints (`{VITE_API_BASE_URL}`)

All responses for live NitroStack MCP investigations must carry `isDemo: false` and explicit `verificationStatus`, `confidence`, `evidenceSource`, `severity`, `investigationId`, `timestamps`, and `remediation` fields.

### 1. Start Investigation
- **Endpoint:** `POST /api/investigations`
- **Request JSON:**
```json
{
  "targetDomain": "meridian-cloud.example",
  "authorizedEmails": ["security@meridian-cloud.example"],
  "organizationName": "Meridian Cloud Systems",
  "profile": "full_passive_footprint",
  "authorizationRef": "AUTH-SEC-2026-0412",
  "scopeNotes": "Authorized quarterly passive external footprint audit",
  "consentConfirmed": true
}
```
- **Response JSON (`201 Created` / `202 Accepted`):**
```json
{
  "investigationId": "inv-live-8f21c",
  "targetDomain": "meridian-cloud.example",
  "profile": "full_passive_footprint",
  "status": "queued",
  "authorizationStatus": "verified",
  "verificationStatus": "pending_review",
  "isDemo": false,
  "timestamps": {
    "createdAt": "2026-12-07T09:15:00Z",
    "updatedAt": "2026-12-07T09:15:00Z",
    "estimatedCompletionAt": "2026-12-07T09:16:30Z"
  },
  "message": "Investigation queued via NitroStack MCP passive OSINT pipeline."
}
```

### 2. Retrieve Investigation Status
- **Endpoint:** `GET /api/investigations/:investigationId/status`
- **Response JSON (`200 OK`):**
```json
{
  "investigationId": "inv-live-8f21c",
  "targetDomain": "meridian-cloud.example",
  "status": "completed",
  "authorizationStatus": "verified",
  "verificationStatus": "verified",
  "isDemo": false,
  "progressPercent": 100,
  "currentPhase": "Completed",
  "phasesCompleted": [
    "Authorization Verified",
    "Passive DNS Resolution",
    "Certificate Transparency Correlation",
    "Exposure Correlation"
  ],
  "counts": {
    "assets": 7,
    "dnsRecords": 6,
    "certificates": 3,
    "findings": 5
  },
  "timestamps": {
    "createdAt": "2026-12-07T09:15:00Z",
    "updatedAt": "2026-12-07T09:16:12Z",
    "completedAt": "2026-12-07T09:16:12Z"
  }
}
```

### 3. Retrieve Findings
- **Endpoint:** `GET /api/investigations/:investigationId/findings?severity=all&remediationStatus=all&search=`
- **Response JSON (`200 OK`):**
```json
{
  "investigationId": "inv-live-8f21c",
  "targetDomain": "meridian-cloud.example",
  "verificationStatus": "verified",
  "isDemo": false,
  "totalCount": 1,
  "countsBySeverity": {
    "critical": 0,
    "high": 1,
    "medium": 0,
    "low": 0,
    "info": 0
  },
  "items": [
    {
      "id": "fnd-901",
      "investigationId": "inv-live-8f21c",
      "title": "DMARC Policy Set to Monitoring Mode (p=none)",
      "severity": "high",
      "category": "DNS & Mail Security",
      "affectedAsset": "meridian-cloud.example",
      "confidence": "high",
      "evidenceSource": "NitroStack Passive DNS TXT Lookup",
      "evidenceSnippet": "_dmarc.meridian-cloud.example TXT \"v=DMARC1; p=none; rua=mailto:dmarc@meridian-cloud.example\"",
      "summary": "Monitoring-only DMARC enforcement permits external domain spoofing.",
      "verificationStatus": "verified",
      "isDemo": false,
      "remediation": {
        "status": "open",
        "recommendationId": "rec-901",
        "ownerRole": "Messaging & SecOps",
        "effort": "Low",
        "actionSteps": [
          "Audit RUA aggregate reports and transition policy to p=quarantine then p=reject."
        ]
      },
      "timestamps": {
        "detectedAt": "2026-12-07T09:15:40Z"
      }
    }
  ],
  "retrievedAt": "2026-12-07T09:16:20Z"
}
```

### 4. Update Finding Remediation Disposition
- **Endpoint:** `PATCH /api/investigations/:investigationId/findings/:findingId`
- **Request JSON:**
```json
{
  "remediationStatus": "under_review",
  "note": "Assigned to Messaging Ops for SPF/DMARC enforcement rollout."
}
```
- **Response JSON (`200 OK`):**
```json
{
  "investigationId": "inv-live-8f21c",
  "findingId": "fnd-901",
  "remediationStatus": "under_review",
  "verificationStatus": "verified",
  "isDemo": false,
  "updatedAt": "2026-12-07T09:20:00Z"
}
```

### 5. Retrieve Assets
- **Endpoint:** `GET /api/investigations/:investigationId/assets?type=ALL&exposureLevel=all&search=`
- **Response JSON (`200 OK`):**
```json
{
  "investigationId": "inv-live-8f21c",
  "targetDomain": "meridian-cloud.example",
  "verificationStatus": "verified",
  "isDemo": false,
  "totalCount": 1,
  "items": [
    {
      "id": "ast-901",
      "investigationId": "inv-live-8f21c",
      "hostname": "api.meridian-cloud.example",
      "type": "subdomain",
      "resolvedIp": "198.51.100.42",
      "asn": "AS16509",
      "provider": "Cloud Infrastructure East",
      "severity": "medium",
      "confidence": "high",
      "evidenceSource": "NitroStack CT Log SAN Correlator",
      "verificationStatus": "verified",
      "isDemo": false,
      "timestamps": {
        "firstSeen": "2023-08-19",
        "lastObserved": "2026-12-07"
      }
    }
  ],
  "retrievedAt": "2026-12-07T09:16:25Z"
}
```

### 6. Get DNS Records
- **Endpoint:** `GET /api/investigations/:investigationId/dns?recordType=ALL&host=`
- **Response JSON (`200 OK`):**
```json
{
  "investigationId": "inv-live-8f21c",
  "targetDomain": "meridian-cloud.example",
  "verificationStatus": "verified",
  "isDemo": false,
  "totalCount": 1,
  "items": [
    {
      "id": "dns-901",
      "investigationId": "inv-live-8f21c",
      "host": "_dmarc.meridian-cloud.example",
      "recordType": "TXT",
      "value": "v=DMARC1; p=none; rua=mailto:dmarc@meridian-cloud.example",
      "ttl": 3600,
      "severity": "medium",
      "confidence": "high",
      "evidenceSource": "NitroStack Passive DNS TXT Resolver",
      "verificationStatus": "verified",
      "postureNote": "Monitoring-only DMARC policy (p=none)",
      "flag": "warning",
      "remediationNote": "Upgrade policy from p=none to p=quarantine or p=reject.",
      "isDemo": false,
      "timestamps": {
        "observedAt": "2026-12-07T09:15:30Z"
      }
    }
  ],
  "retrievedAt": "2026-12-07T09:16:30Z"
}
```

### 7. Compare Investigations
- **Endpoint:** `POST /api/investigations/compare`
- **Request JSON:**
```json
{
  "baselineInvestigationId": "inv-live-7a10b",
  "targetInvestigationId": "inv-live-8f21c"
}
```
- **Response JSON (`200 OK`):**
```json
{
  "comparisonId": "cmp-live-441",
  "isDemo": false,
  "verificationStatus": "verified",
  "comparedAt": "2026-12-07T09:22:00Z",
  "baseline": {
    "investigationId": "inv-live-7a10b",
    "targetDomain": "meridian-cloud.example",
    "exposureScore": 68,
    "completedAt": "2026-11-05T14:23:18Z",
    "verificationStatus": "verified"
  },
  "target": {
    "investigationId": "inv-live-8f21c",
    "targetDomain": "meridian-cloud.example",
    "exposureScore": 54,
    "completedAt": "2026-12-07T09:16:12Z",
    "verificationStatus": "verified"
  },
  "scoreDelta": -14,
  "assetDiff": {
    "added": [],
    "removed": [],
    "unchangedCount": 7
  },
  "findingDiff": {
    "added": [],
    "resolvedOrRemoved": [],
    "severityDelta": {
      "critical": 0,
      "high": -1,
      "medium": 0,
      "low": 0,
      "info": 0
    }
  },
  "dnsChanges": [
    {
      "host": "_dmarc.meridian-cloud.example",
      "recordType": "TXT",
      "changeType": "modified",
      "beforeValue": "v=DMARC1; p=none;",
      "afterValue": "v=DMARC1; p=quarantine;",
      "severity": "low",
      "confidence": "high",
      "evidenceSource": "NitroStack Passive DNS TXT Resolver",
      "verificationStatus": "verified",
      "observedAt": "2026-12-07T09:15:30Z"
    }
  ],
  "remediationProgress": {
    "baselineResolvedCount": 0,
    "targetResolvedCount": 2
  },
  "summary": "Exposure index improved by 14 pts following legacy staging decommissioning and DMARC enforcement."
}
```

### 8. Generate Report
- **Endpoint:** `POST /api/investigations/:investigationId/reports`
- **Request JSON:**
```json
{
  "investigationId": "inv-live-8f21c",
  "format": "json",
  "includeAssets": true,
  "includeDns": true,
  "includeCerts": true,
  "includeEvidence": true,
  "redactEmails": true
}
```
- **Response JSON (`200 OK`):**
```json
{
  "reportId": "rpt-live-309",
  "investigationId": "inv-live-8f21c",
  "targetDomain": "meridian-cloud.example",
  "format": "json",
  "filename": "ghosttrace-report-meridian-cloud.example.json",
  "mimeType": "application/json;charset=utf-8",
  "content": "{ ... }",
  "verificationStatus": "verified",
  "isDemo": false,
  "generatedAt": "2026-12-07T09:25:00Z",
  "summaryMetrics": {
    "exposureScore": 54,
    "findingCount": 4,
    "highOrCriticalCount": 1,
    "openRemediationCount": 2
  }
}
```

### Standard Error Envelope (`4xx` / `5xx`)
```json
{
  "code": "VALIDATION_ERROR",
  "status": 400,
  "message": "Enter a valid fully qualified domain name (e.g., organization.example).",
  "fieldErrors": {
    "targetDomain": "Invalid FQDN format."
  },
  "retryable": false,
  "requestId": "req-91f2a",
  "timestamp": "2026-12-07T09:15:00Z"
}
```

import {
  ConfidenceLevel,
  ExposureDnaStats,
  ExposureGraphEdge,
  ExposureGraphNode,
  GraphNodeKind,
  InvestigationRecord,
  SeverityLevel,
} from '../types/osint';

export interface ExposureDnaModel {
  nodes: ExposureGraphNode[];
  edges: ExposureGraphEdge[];
  stats: ExposureDnaStats;
}

const SEVERITY_PRIORITY: Record<SeverityLevel, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  info: 1,
};

function maxSeverity(a: SeverityLevel, b: SeverityLevel): SeverityLevel {
  return SEVERITY_PRIORITY[a] >= SEVERITY_PRIORITY[b] ? a : b;
}

function centerRowPositions(count: number, y: number, colWidth = 290, centerX = 560): { x: number; y: number }[] {
  if (count <= 0) return [];
  const totalWidth = (count - 1) * colWidth;
  const startX = centerX - totalWidth / 2;
  return Array.from({ length: count }, (_, idx) => ({
    x: Math.round(startX + idx * colWidth),
    y,
  }));
}

function extractMailtoAddresses(value: string): string[] {
  const matches = value.match(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi);
  if (!matches) return [];
  return Array.from(
    new Set(
      matches.map((m) => m.replace(/^mailto:/i, '').trim().toLowerCase())
    )
  );
}

function extractHostnamesFromDnsValue(value: string, rootDomain: string): string[] {
  const tokens = value
    .toLowerCase()
    .split(/[\s,;"]+/)
    .map((t) => t.replace(/\.$/, ''))
    .filter(Boolean);
  return tokens.filter(
    (t) =>
      !t.includes('@') &&
      (t === rootDomain.toLowerCase() || t.endsWith(`.${rootDomain.toLowerCase()}`))
  );
}

/**
 * Builds the Exposure DNA graph directly from canonical InvestigationRecord artifacts
 * (targetDomain, assets, dnsRecords, certificates, authorizedEmails, findings).
 *
 * Strict rule: Every edge requires explicit verifiable evidence in the underlying data model.
 * Unverified relationships are never inferred or guessed.
 */
export function buildExposureDnaGraph(investigation: InvestigationRecord): ExposureDnaModel {
  const rootDomain = investigation.targetDomain.trim().toLowerCase();
  const rawNodes: ExposureGraphNode[] = [];
  const rawEdges: ExposureGraphEdge[] = [];
  const seenEdgeKeys = new Set<string>();

  const pushEdge = (edge: ExposureGraphEdge) => {
    const key = `${edge.source}::${edge.target}::${edge.relationship}`;
    if (seenEdgeKeys.has(key)) return;
    seenEdgeKeys.add(key);
    rawEdges.push(edge);
  };

  // Index findings by affected asset (lowercase) to enrich severity & evidence counts
  const findingsByAsset = new Map<string, typeof investigation.findings>();
  for (const f of investigation.findings) {
    const key = f.affectedAsset.trim().toLowerCase();
    const list = findingsByAsset.get(key) ?? [];
    list.push(f);
    findingsByAsset.set(key, list);
  }

  // 1. ROOT DOMAIN NODE (`domain`)
  const rootAsset = investigation.assets.find(
    (a) => a.type === 'root_domain' || a.hostname.toLowerCase() === rootDomain
  );
  const rootFindings = findingsByAsset.get(rootDomain) ?? [];
  let rootSeverity: SeverityLevel = rootAsset?.exposureLevel ?? 'info';
  for (const rf of rootFindings) {
    rootSeverity = maxSeverity(rootSeverity, rf.severity);
  }

  const rootNodeId = `dna-domain-${rootDomain}`;
  const hostnameToNodeId = new Map<string, string>();
  hostnameToNodeId.set(rootDomain, rootNodeId);

  const rootMeta: Record<string, string> = {
    Organization: investigation.organizationName,
    Authorization: investigation.authorizationRef,
    Profile: investigation.profile.replace(/_/g, ' '),
  };
  if (rootAsset?.resolvedIp) rootMeta['Resolved IP'] = rootAsset.resolvedIp;
  if (rootAsset?.asn) rootMeta.ASN = rootAsset.asn;
  if (rootAsset?.provider) rootMeta.Provider = rootAsset.provider;

  rawNodes.push({
    id: rootNodeId,
    kind: 'domain',
    label: rootDomain,
    subtitle: rootAsset?.resolvedIp
      ? `Root Domain · ${rootAsset.resolvedIp}`
      : 'Root Domain · Authorized Scope',
    severity: rootSeverity,
    evidenceCount: 1 + rootFindings.length,
    source: rootAsset?.source ?? 'Authorized Engagement Scope',
    discoveredAt: rootAsset?.lastObserved ?? investigation.createdAt,
    confidence: 'high',
    metadata: rootMeta,
    position: { x: 0, y: 0 },
  });

  // 2. SUBDOMAIN / ENDPOINT / MAIL EXCHANGE NODES (`subdomain`)
  const subAssets = investigation.assets.filter(
    (a) => a.hostname.toLowerCase() !== rootDomain
  );
  const subNodes: ExposureGraphNode[] = [];

  for (const asset of subAssets) {
    const hostLower = asset.hostname.toLowerCase();
    const nodeId = `dna-sub-${asset.id}`;
    hostnameToNodeId.set(hostLower, nodeId);

    const matchingFindings = findingsByAsset.get(hostLower) ?? [];
    let sev = asset.exposureLevel;
    for (const mf of matchingFindings) {
      sev = maxSeverity(sev, mf.severity);
    }

    const typeReadable = asset.type.replace(/_/g, ' ');
    const meta: Record<string, string> = {
      'Asset Class': typeReadable,
      'First Seen': asset.firstSeen,
      'Last Observed': asset.lastObserved,
    };
    if (asset.resolvedIp) meta['Resolved IP'] = asset.resolvedIp;
    if (asset.asn) meta.ASN = asset.asn;
    if (asset.provider) meta.Provider = asset.provider;

    subNodes.push({
      id: nodeId,
      kind: 'subdomain',
      label: asset.hostname,
      subtitle: asset.resolvedIp
        ? `${typeReadable} · ${asset.resolvedIp}`
        : typeReadable,
      severity: sev,
      evidenceCount: 1 + matchingFindings.length,
      source: asset.source,
      discoveredAt: asset.lastObserved,
      confidence: 'high',
      metadata: meta,
      position: { x: 0, y: 0 },
    });

    // Evidence-backed edge ONLY when hostname explicitly sits under rootDomain
    if (hostLower.endsWith(`.${rootDomain}`)) {
      pushEdge({
        id: `dna-edge-sub-${asset.id}`,
        source: rootNodeId,
        target: nodeId,
        relationship: 'subdomain_of',
        label: 'subdomain_of',
        evidenceSource: asset.source,
        evidenceDetail: `Explicit zone suffix match (${asset.hostname} under ${rootDomain}) observed in ${asset.source}${
          asset.resolvedIp ? ` resolving to ${asset.resolvedIp}` : ''
        }.`,
        observedAt: asset.lastObserved,
        confidence: 'high',
      });
    }
  }

  // 3. DNS RECORD NODES (`dns_record`)
  const dnsNodes: ExposureGraphNode[] = [];
  const dnsNodeMetaRecords: {
    nodeId: string;
    record: (typeof investigation.dnsRecords)[number];
  }[] = [];

  for (const rec of investigation.dnsRecords) {
    const nodeId = `dna-dns-${rec.id}`;
    const recSource = rec.source ?? 'Passive DNS Telemetry';
    const sev: SeverityLevel =
      rec.flag === 'warning' ? 'medium' : rec.flag === 'advisory' ? 'low' : 'info';

    const meta: Record<string, string> = {
      'Record Type': rec.recordType,
      Host: rec.host,
      Value: rec.value,
      TTL: `${rec.ttl}s`,
    };
    if (rec.postureNote) meta.Posture = rec.postureNote;

    dnsNodes.push({
      id: nodeId,
      kind: 'dns_record',
      label: `${rec.recordType} · ${rec.host}`,
      subtitle: rec.value,
      severity: sev,
      evidenceCount: 1,
      source: recSource,
      discoveredAt: rec.observedAt,
      confidence: 'high',
      metadata: meta,
      position: { x: 0, y: 0 },
    });
    dnsNodeMetaRecords.push({ nodeId, record: rec });

    const hostLower = rec.host.trim().toLowerCase();
    // Exact host match or explicit service prefix (_dmarc., _domainkey.) belonging to root/subdomain
    let ownerNodeId = hostnameToNodeId.get(hostLower);
    let ownerHostLabel = rec.host;
    if (!ownerNodeId && hostLower.startsWith('_') && hostLower.endsWith(`.${rootDomain}`)) {
      const stripped = hostLower.replace(/^_[^.]+\./, '');
      ownerNodeId = hostnameToNodeId.get(stripped);
      if (ownerNodeId) ownerHostLabel = stripped;
    }

    if (ownerNodeId) {
      pushEdge({
        id: `dna-edge-dns-owner-${rec.id}`,
        source: ownerNodeId,
        target: nodeId,
        relationship: 'has_dns_record',
        label: `dns_${rec.recordType.toLowerCase()}`,
        evidenceSource: recSource,
        evidenceDetail: `Authoritative/passive ${rec.recordType} record observed for ${rec.host} referencing ${ownerHostLabel}: "${rec.value}".`,
        observedAt: rec.observedAt,
        confidence: 'high',
      });
    }

    // Check explicit MX / CNAME / NS target hostname match against discovered assets
    if (rec.recordType === 'MX' || rec.recordType === 'CNAME' || rec.recordType === 'NS') {
      const referencedHosts = extractHostnamesFromDnsValue(rec.value, rootDomain);
      for (const refHost of referencedHosts) {
        const targetAssetId = hostnameToNodeId.get(refHost);
        if (targetAssetId && targetAssetId !== ownerNodeId) {
          pushEdge({
            id: `dna-edge-dns-target-${rec.id}-${refHost}`,
            source: nodeId,
            target: targetAssetId,
            relationship: rec.recordType === 'MX' ? 'mx_routes' : 'resolves_to',
            label: rec.recordType === 'MX' ? 'mx_routes' : 'resolves_to',
            evidenceSource: recSource,
            evidenceDetail: `${rec.recordType} record value "${rec.value}" explicitly targets discovered asset ${refHost}.`,
            observedAt: rec.observedAt,
            confidence: 'high',
          });
        }
      }
    }
  }

  // 4. CERTIFICATE NODES (`certificate`)
  const certNodes: ExposureGraphNode[] = [];
  for (const cert of investigation.certificates) {
    const nodeId = `dna-cert-${cert.id}`;
    const certFindings = findingsByAsset.get(cert.commonName.toLowerCase()) ?? [];
    let sev: SeverityLevel =
      cert.status === 'expired'
        ? 'high'
        : cert.status === 'expiring_soon'
        ? 'medium'
        : 'info';
    for (const cf of certFindings) {
      sev = maxSeverity(sev, cf.severity);
    }

    certNodes.push({
      id: nodeId,
      kind: 'certificate',
      label: cert.commonName,
      subtitle: `${cert.issuer} · ${cert.status.replace(/_/g, ' ')}`,
      severity: sev,
      evidenceCount: cert.sanEntries.length + certFindings.length,
      source: cert.ctLogSource,
      discoveredAt: cert.validFrom,
      confidence: 'high',
      metadata: {
        Issuer: cert.issuer,
        Status: cert.status.replace(/_/g, ' '),
        'Valid From': cert.validFrom,
        'Valid To': cert.validTo,
        'Serial Fingerprint': cert.serialFingerprint,
        SANs: cert.sanEntries.join(', '),
      },
      position: { x: 0, y: 0 },
    });

    // Evidence-backed edges ONLY when CN or SAN matches an observed domain/subdomain hostname
    const cnLower = cert.commonName.toLowerCase();
    const sanSet = new Set(cert.sanEntries.map((s) => s.toLowerCase()));

    for (const [hostname, assetNodeId] of hostnameToNodeId.entries()) {
      const exactCn = cnLower === hostname;
      const exactSan = sanSet.has(hostname);
      const wildcardCovers = Array.from(sanSet).some((san) => {
        if (!san.startsWith('*.')) return false;
        const suffix = san.slice(1); // '.example.com'
        return (
          hostname.endsWith(suffix) &&
          hostname.slice(0, hostname.length - suffix.length).indexOf('.') === -1
        );
      });

      if (exactCn || exactSan) {
        pushEdge({
          id: `dna-edge-cert-${cert.id}-${assetNodeId}`,
          source: nodeId,
          target: assetNodeId,
          relationship: exactCn ? 'issued_for' : 'san_covers',
          label: exactCn ? 'issued_for' : 'san_covers',
          evidenceSource: `${cert.ctLogSource} (X.509)`,
          evidenceDetail: exactCn
            ? `Certificate Subject CN (${cert.commonName}, serial ${cert.serialFingerprint}) directly matches ${hostname}.`
            : `Certificate Subject Alternative Name explicitly lists ${hostname} (serial ${cert.serialFingerprint}).`,
          observedAt: cert.validFrom,
          confidence: 'high',
        });
      } else if (wildcardCovers) {
        pushEdge({
          id: `dna-edge-cert-wc-${cert.id}-${assetNodeId}`,
          source: nodeId,
          target: assetNodeId,
          relationship: 'san_covers',
          label: 'wildcard_san',
          evidenceSource: `${cert.ctLogSource} (X.509 Wildcard)`,
          evidenceDetail: `Wildcard SAN entry on certificate (${cert.commonName}) covers single-level host ${hostname}.`,
          observedAt: cert.validFrom,
          confidence: 'medium',
        });
      }
    }
  }

  // 5. EMAIL ASSET NODES (`email`)
  const emailCandidates = new Map<string, { roleHint: string; source: string; discoveredAt: string; confidence: ConfidenceLevel }>();

  for (const rawEmail of investigation.authorizedEmails) {
    const email = rawEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) continue;
    emailCandidates.set(email, {
      roleHint: 'Authorized Scope Email',
      source: `Engagement Authorization (${investigation.authorizationRef})`,
      discoveredAt: investigation.createdAt,
      confidence: 'high',
    });
  }

  for (const { record } of dnsNodeMetaRecords) {
    for (const mailAddr of extractMailtoAddresses(record.value)) {
      const existing = emailCandidates.get(mailAddr);
      emailCandidates.set(mailAddr, {
        roleHint: record.host.startsWith('_dmarc') ? 'DMARC Aggregate RUA Contact' : 'DNS Referenced Contact',
        source: existing ? `${existing.source} + ${record.source ?? 'Passive DNS'}` : (record.source ?? 'Passive DNS TXT'),
        discoveredAt: record.observedAt,
        confidence: 'high',
      });
    }
  }

  for (const finding of investigation.findings) {
    const asset = finding.affectedAsset.trim().toLowerCase();
    if (asset.includes('@')) {
      const existing = emailCandidates.get(asset);
      emailCandidates.set(asset, {
        roleHint: finding.category,
        source: finding.source,
        discoveredAt: finding.detectedAt,
        confidence: finding.confidence,
      });
      if (existing && existing.roleHint.includes('Authorized')) {
        emailCandidates.set(asset, {
          roleHint: `Authorized Email · ${finding.category}`,
          source: finding.source,
          discoveredAt: finding.detectedAt,
          confidence: finding.confidence,
        });
      }
    }
  }

  const emailNodes: ExposureGraphNode[] = [];
  for (const [email, info] of emailCandidates.entries()) {
    const nodeId = `dna-email-${email}`;
    const emailFindings = findingsByAsset.get(email) ?? [];
    let sev: SeverityLevel = 'info';
    for (const ef of emailFindings) {
      sev = maxSeverity(sev, ef.severity);
    }

    const emailMeta: Record<string, string> = {
      Address: email,
      Classification: info.roleHint,
      Scope: investigation.authorizedEmails.map((e) => e.toLowerCase()).includes(email)
        ? 'Authorized Scope'
        : 'Observed in Passive Artifacts',
    };

    emailNodes.push({
      id: nodeId,
      kind: 'email',
      label: email,
      subtitle: info.roleHint,
      severity: sev,
      evidenceCount: Math.max(1, emailFindings.length),
      source: info.source,
      discoveredAt: info.discoveredAt,
      confidence: info.confidence,
      metadata: emailMeta,
      position: { x: 0, y: 0 },
    });

    // Edge 5a: DNS record (e.g. DMARC RUA) explicitly mentions mailto:email
    for (const { nodeId: dnsNodeId, record } of dnsNodeMetaRecords) {
      const mailtos = extractMailtoAddresses(record.value);
      if (mailtos.includes(email)) {
        pushEdge({
          id: `dna-edge-dns-email-${record.id}-${email}`,
          source: dnsNodeId,
          target: nodeId,
          relationship: record.host.startsWith('_dmarc') ? 'dmarc_rua' : 'public_contact',
          label: record.host.startsWith('_dmarc') ? 'dmarc_rua' : 'dns_contact',
          evidenceSource: record.source ?? 'Passive DNS TXT',
          evidenceDetail: `${record.host} ${record.recordType} record explicitly specifies mailto:${email}.`,
          observedAt: record.observedAt,
          confidence: 'high',
        });
      }
    }

    // Edge 5b: Explicit ExposureFinding linking email to root domain (e.g. SOA / metadata registry)
    for (const ef of emailFindings) {
      pushEdge({
        id: `dna-edge-finding-email-${ef.id}`,
        source: rootNodeId,
        target: nodeId,
        relationship: ef.evidenceSnippet.toLowerCase().includes('soa') ? 'soa_contact' : 'public_contact',
        label: ef.evidenceSnippet.toLowerCase().includes('soa') ? 'soa_contact' : 'public_contact',
        evidenceSource: ef.source,
        evidenceDetail: ef.evidenceSnippet,
        observedAt: ef.detectedAt,
        confidence: ef.confidence,
      });
    }
  }

  // Assign deterministic multi-tier layout coordinates so every node type sits on a crisp layer
  const domainPos = centerRowPositions(1, 30, 300, 620);
  rawNodes[0].position = domainPos[0];

  const subPos = centerRowPositions(subNodes.length, 210, 290, 620);
  subNodes.forEach((n, idx) => {
    n.position = subPos[idx];
  });

  const dnsPos = centerRowPositions(dnsNodes.length, 400, 280, 620);
  dnsNodes.forEach((n, idx) => {
    n.position = dnsPos[idx];
  });

  // Bottom tier: Certificates on left-center, Emails on right-center (never colliding)
  const bottomNodes = [...certNodes, ...emailNodes];
  const bottomPos = centerRowPositions(bottomNodes.length, 600, 290, 620);
  bottomNodes.forEach((n, idx) => {
    n.position = bottomPos[idx];
  });

  const allNodes = [rawNodes[0], ...subNodes, ...dnsNodes, ...certNodes, ...emailNodes];

  // Recompute exact evidence count per node from connected verified edges + findings
  const connectedIds = new Set<string>();
  const edgeCountByNode = new Map<string, number>();
  for (const edge of rawEdges) {
    connectedIds.add(edge.source);
    connectedIds.add(edge.target);
    edgeCountByNode.set(edge.source, (edgeCountByNode.get(edge.source) ?? 0) + 1);
    edgeCountByNode.set(edge.target, (edgeCountByNode.get(edge.target) ?? 0) + 1);
  }

  const finalNodes = allNodes.map((n) => ({
    ...n,
    evidenceCount: Math.max(n.evidenceCount, edgeCountByNode.get(n.id) ?? 0),
  }));

  const countsByKind: Record<GraphNodeKind, number> = {
    domain: 1,
    subdomain: subNodes.length,
    dns_record: dnsNodes.length,
    certificate: certNodes.length,
    email: emailNodes.length,
  };

  const stats: ExposureDnaStats = {
    totalNodes: finalNodes.length,
    totalEdges: rawEdges.length,
    countsByKind,
    highConfidenceNodes: finalNodes.filter((n) => (n.confidence ?? 'high') === 'high').length,
    highConfidenceEdges: rawEdges.filter((e) => (e.confidence ?? 'high') === 'high').length,
    unlinkedNodes: finalNodes.filter((n) => !connectedIds.has(n.id)).length,
  };

  return {
    nodes: finalNodes,
    edges: rawEdges,
    stats,
  };
}

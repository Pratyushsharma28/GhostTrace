import React, { useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Edge,
  Handle,
  MarkerType,
  MiniMap,
  Node,
  NodeProps,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react';
import {
  ArrowRight,
  ArrowUpRight,
  Database,
  Globe,
  Lock,
  Mail,
  Maximize2,
  RotateCcw,
  Search,
  Server,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import {
  DemoNoticeStrip,
  EmptyState,
  SeverityTag,
  formatDateTime,
  formatShortDate,
} from '../components/ui/Primitives';
import {
  ConfidenceLevel,
  ExposureGraphEdge,
  ExposureGraphNode,
  GraphNodeKind,
  InvestigationRecord,
} from '../types/osint';
import { buildExposureDnaGraph } from '../utils/exposureDnaBuilder';

interface ExposureGraphPageProps {
  investigation: InvestigationRecord | null;
  investigations: InvestigationRecord[];
  onSelectInvestigation: (id: string) => void;
  onOpenInvestigation: (id: string) => void;
  onNewInvestigation: () => void;
}

type OsintNodeData = {
  entity: ExposureGraphNode;
  isDemo: boolean;
  isSearchMatch: boolean;
};

const ALL_KINDS: GraphNodeKind[] = [
  'domain',
  'subdomain',
  'dns_record',
  'certificate',
  'email',
];

const KIND_META: Record<
  GraphNodeKind,
  {
    label: string;
    shortLabel: string;
    topBarClass: string;
    textAccentClass: string;
    badgeBorderClass: string;
    icon: React.ReactNode;
    miniMapColor: string;
  }
> = {
  domain: {
    label: 'Root Domain',
    shortLabel: 'Domain',
    topBarClass: 'bg-[#C7FF35]',
    textAccentClass: 'text-[#C7FF35]',
    badgeBorderClass: 'border-[#C7FF35]/60',
    icon: <Globe className="w-3.5 h-3.5" />,
    miniMapColor: '#C7FF35',
  },
  subdomain: {
    label: 'Subdomain',
    shortLabel: 'Subdomain',
    topBarClass: 'bg-[#F4F4E9]',
    textAccentClass: 'text-[#F4F4E9]',
    badgeBorderClass: 'border-[#F4F4E9]/45',
    icon: <Server className="w-3.5 h-3.5" />,
    miniMapColor: '#F4F4E9',
  },
  dns_record: {
    label: 'DNS Record',
    shortLabel: 'DNS Record',
    topBarClass: 'bg-[#A5A79B]',
    textAccentClass: 'text-[#A5A79B]',
    badgeBorderClass: 'border-[#A5A79B]/50',
    icon: <Database className="w-3.5 h-3.5" />,
    miniMapColor: '#A5A79B',
  },
  certificate: {
    label: 'Certificate',
    shortLabel: 'Certificate',
    topBarClass: 'bg-[#FFB547]',
    textAccentClass: 'text-[#FFB547]',
    badgeBorderClass: 'border-[#FFB547]/55',
    icon: <Lock className="w-3.5 h-3.5" />,
    miniMapColor: '#FFB547',
  },
  email: {
    label: 'Email Asset',
    shortLabel: 'Email',
    topBarClass: 'bg-[#D6DFB6]',
    textAccentClass: 'text-[#D6DFB6]',
    badgeBorderClass: 'border-[#D6DFB6]/45',
    icon: <Mail className="w-3.5 h-3.5" />,
    miniMapColor: '#D6DFB6',
  },
};

const CONFIDENCE_META: Record<ConfidenceLevel, { label: string; textClass: string }> = {
  high: { label: 'High Confidence', textClass: 'text-[#C7FF35]' },
  medium: { label: 'Medium Confidence', textClass: 'text-[#FFB547]' },
  low: { label: 'Low Confidence', textClass: 'text-[#A5A79B]' },
};

function formatTimestamp(ts?: string): string {
  if (!ts) return 'Not recorded';
  if (/^\d{4}-\d{2}-\d{2}$/.test(ts)) {
    return formatShortDate(ts);
  }
  return formatDateTime(ts);
}

const OsintFlowNode: React.FC<NodeProps<Node<OsintNodeData>>> = ({ data, selected }) => {
  const { entity, isDemo, isSearchMatch } = data;
  const meta = KIND_META[entity.kind];
  const isCriticalWarning = entity.severity === 'critical';
  const isHighWarning = entity.severity === 'high';
  const topBarClass = isCriticalWarning
    ? 'bg-[#FF654F]'
    : isHighWarning
    ? 'bg-[#FFB547]'
    : meta.topBarClass;

  return (
    <div
      className={`min-w-[238px] max-w-[268px] rounded-[4px] border overflow-hidden bg-[#191A16] transition-colors ${
        selected
          ? 'border-[#C7FF35] bg-[#24251F]'
          : isSearchMatch
          ? 'border-[#C7FF35]/80 bg-[#24251F]'
          : isCriticalWarning
          ? 'border-[#FF654F]/60 hover:border-[#FF654F]'
          : 'border-[#383A30] hover:border-[#A5A79B]'
      }`}
    >
      {/* Typed Entity / Warning Top Rule */}
      <div className={`h-[3px] w-full ${topBarClass}`} aria-hidden="true" />

      <Handle
        type="target"
        position={Position.Top}
        className="!w-2 !h-2 !bg-[#C7FF35] !border-[#10110E]"
      />

      <div className="px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] ${
              isCriticalWarning ? 'text-[#FF654F]' : meta.textAccentClass
            }`}
          >
            {meta.icon}
            {meta.shortLabel}
          </span>
          <div className="flex items-center gap-2 font-mono text-[10px] tabular-nums">
            {isCriticalWarning && (
              <span className="text-[#FF654F] font-semibold uppercase tracking-[0.06em]">
                WARN
              </span>
            )}
            {isDemo && <span className="text-[#76786D]">DEMO</span>}
            <span className="text-[#A5A79B]">{entity.evidenceCount} ev</span>
          </div>
        </div>

        <div className="font-mono text-xs font-semibold text-[#F4F4E9] truncate">
          {entity.label}
        </div>
        <div className="text-[11px] text-[#A5A79B] truncate mt-0.5">{entity.subtitle}</div>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-2 !h-2 !bg-[#C7FF35] !border-[#10110E]"
      />
    </div>
  );
};

const nodeTypes = {
  dnaEntity: OsintFlowNode,
};

const DEFAULT_VISIBLE_KINDS: Record<GraphNodeKind, boolean> = {
  domain: true,
  subdomain: true,
  dns_record: true,
  certificate: true,
  email: true,
};

const ExposureGraphCanvas: React.FC<ExposureGraphPageProps> = ({
  investigation,
  investigations,
  onSelectInvestigation,
  onOpenInvestigation,
  onNewInvestigation,
}) => {
  const { fitView, setCenter } = useReactFlow();
  const [visibleKinds, setVisibleKinds] = useState<Record<GraphNodeKind, boolean>>(
    DEFAULT_VISIBLE_KINDS
  );
  const [nodeSearch, setNodeSearch] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const dnaModel = useMemo(
    () => (investigation ? buildExposureDnaGraph(investigation) : null),
    [investigation]
  );

  const selectedNode = useMemo(
    () => dnaModel?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [dnaModel, selectedNodeId]
  );

  const selectedEdge = useMemo(
    () => dnaModel?.edges.find((e) => e.id === selectedEdgeId) ?? null,
    [dnaModel, selectedEdgeId]
  );

  const searchMatchedIds = useMemo(() => {
    if (!dnaModel) return new Set<string>();
    const q = nodeSearch.trim().toLowerCase();
    if (!q) return new Set<string>();
    const matched = new Set<string>();
    for (const gn of dnaModel.nodes) {
      if (!visibleKinds[gn.kind]) continue;
      const inMeta = Object.values(gn.metadata).some((v) => v.toLowerCase().includes(q));
      if (
        gn.label.toLowerCase().includes(q) ||
        gn.subtitle.toLowerCase().includes(q) ||
        (gn.source ?? '').toLowerCase().includes(q) ||
        inMeta
      ) {
        matched.add(gn.id);
      }
    }
    return matched;
  }, [dnaModel, visibleKinds, nodeSearch]);

  const initialElements = useMemo(() => {
    if (!dnaModel || !investigation) return { nodes: [], edges: [] };

    const activeNodeIds = new Set(
      dnaModel.nodes.filter((gn) => visibleKinds[gn.kind]).map((gn) => gn.id)
    );
    const criticalNodeIds = new Set(
      dnaModel.nodes.filter((gn) => gn.severity === 'critical').map((gn) => gn.id)
    );

    const nodes: Node<OsintNodeData>[] = dnaModel.nodes
      .filter((gn) => activeNodeIds.has(gn.id))
      .map((gn) => {
        const isDirectSelected = selectedNodeId === gn.id;
        const isEdgeEndpoint =
          selectedEdge != null &&
          (selectedEdge.source === gn.id || selectedEdge.target === gn.id);
        return {
          id: gn.id,
          type: 'dnaEntity',
          position: gn.position,
          selected: isDirectSelected || isEdgeEndpoint,
          data: {
            entity: gn,
            isDemo: investigation.isDemo,
            isSearchMatch: searchMatchedIds.has(gn.id),
          },
        };
      });

    const edges: Edge[] = dnaModel.edges
      .filter((ge) => activeNodeIds.has(ge.source) && activeNodeIds.has(ge.target))
      .map((ge) => {
        const isHighlighted =
          selectedEdgeId === ge.id ||
          (selectedNodeId != null &&
            (ge.source === selectedNodeId || ge.target === selectedNodeId));
        const touchesCritical =
          criticalNodeIds.has(ge.target) || criticalNodeIds.has(ge.source);
        const strokeColor = isHighlighted
          ? '#C7FF35'
          : touchesCritical
          ? 'rgba(255, 101, 79, 0.55)'
          : 'rgba(165, 167, 155, 0.35)';

        return {
          id: ge.id,
          source: ge.source,
          target: ge.target,
          label: ge.label,
          type: 'smoothstep',
          animated: isHighlighted,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: isHighlighted ? '#C7FF35' : touchesCritical ? '#FF654F' : '#A5A79B',
            width: 14,
            height: 14,
          },
          style: {
            stroke: strokeColor,
            strokeWidth: selectedEdgeId === ge.id ? 2.2 : isHighlighted ? 1.8 : 1.15,
          },
          labelStyle: {
            fill: isHighlighted ? '#C7FF35' : '#A5A79B',
            fontSize: 10,
            fontFamily: 'JetBrains Mono, monospace',
          },
          labelBgStyle: {
            fill: '#10110E',
            fillOpacity: 0.94,
          },
          labelBgPadding: [4, 2],
          data: { edgeRecord: ge },
        };
      });

    return { nodes, edges };
  }, [
    dnaModel,
    investigation,
    visibleKinds,
    selectedNodeId,
    selectedEdgeId,
    selectedEdge,
    searchMatchedIds,
  ]);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<OsintNodeData>>(
    initialElements.nodes
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialElements.edges);

  useEffect(() => {
    setNodes((prevNodes) => {
      const prevPositions = new Map(prevNodes.map((n) => [n.id, n.position]));
      return initialElements.nodes.map((node) => ({
        ...node,
        position: prevPositions.get(node.id) ?? node.position,
      }));
    });
    setEdges(initialElements.edges);
  }, [initialElements, setNodes, setEdges]);

  useEffect(() => {
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setNodeSearch('');
    setVisibleKinds(DEFAULT_VISIBLE_KINDS);
    if (dnaModel && investigation) {
      setNodes(
        dnaModel.nodes.map((gn) => ({
          id: gn.id,
          type: 'dnaEntity',
          position: gn.position,
          selected: false,
          data: { entity: gn, isDemo: investigation.isDemo, isSearchMatch: false },
        }))
      );
      window.setTimeout(() => fitView({ padding: 0.16, duration: 240 }), 60);
    }
  }, [investigation?.id]);

  const toggleKind = (kind: GraphNodeKind) => {
    setVisibleKinds((prev) => ({ ...prev, [kind]: !prev[kind] }));
  };

  const resetFilters = () => {
    setVisibleKinds(DEFAULT_VISIBLE_KINDS);
    setNodeSearch('');
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    if (dnaModel && investigation) {
      setNodes(
        dnaModel.nodes.map((gn) => ({
          id: gn.id,
          type: 'dnaEntity',
          position: gn.position,
          selected: false,
          data: { entity: gn, isDemo: investigation.isDemo, isSearchMatch: false },
        }))
      );
    }
    window.setTimeout(() => fitView({ padding: 0.16, duration: 240 }), 40);
  };

  const handleSearchChange = (value: string) => {
    setNodeSearch(value);
    if (!dnaModel) return;
    const q = value.trim().toLowerCase();
    if (!q) return;
    const match = dnaModel.nodes.find((gn) => {
      if (!visibleKinds[gn.kind]) return false;
      const inMeta = Object.values(gn.metadata).some((v) => v.toLowerCase().includes(q));
      return (
        gn.label.toLowerCase().includes(q) ||
        gn.subtitle.toLowerCase().includes(q) ||
        (gn.source ?? '').toLowerCase().includes(q) ||
        inMeta
      );
    });
    if (match) {
      setSelectedEdgeId(null);
      setSelectedNodeId(match.id);
      setCenter(match.position.x + 125, match.position.y + 42, { zoom: 1.0, duration: 250 });
    }
  };

  const connectedEdgesForSelectedNode = useMemo(() => {
    if (!selectedNode || !dnaModel) return [];
    return dnaModel.edges.filter(
      (e) => e.source === selectedNode.id || e.target === selectedNode.id
    );
  }, [selectedNode, dnaModel]);

  if (!investigation || !dnaModel) {
    return (
      <div className="space-y-6">
        <DemoNoticeStrip />
        <EmptyState
          icon={<Shield className="w-5 h-5" />}
          title="No investigation loaded for Exposure DNA"
          description="Select or create a demo investigation to map domains, subdomains, DNS records, certificates, and emails with verified correlation evidence."
          actionLabel="Start New Investigation"
          onAction={onNewInvestigation}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Editorial Masthead */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-3 border-b border-[#383A30]">
        <div>
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C7FF35]">
            04 · EXPOSURE DNA
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-display font-bold tracking-tight text-[#F4F4E9]">
            Evidence-Backed Relationship Topology
          </h1>
        </div>
        <span className="font-mono text-xs text-[#A5A79B]">
          Target: <strong className="text-[#C7FF35]">{investigation.targetDomain}</strong>
        </span>
      </div>

      {investigation.isDemo ? (
        <DemoNoticeStrip
          context={`EXPOSURE DNA (DEMO) · Interactive entity-relationship model generated from ${investigation.targetDomain} sample artifacts. Relationships reflect explicit DNS, X.509 CT log, and passive metadata evidence only.`}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#C7FF35]/40 border-l-2 border-l-[#C7FF35] bg-[#191A16] px-4 py-2.5 text-xs text-[#F4F4E9]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#C7FF35] shrink-0" />
            <span>
              <strong className="font-mono uppercase tracking-[0.08em] text-[#C7FF35]">
                VERIFIED EXPOSURE DNA
              </strong>{' '}
              · Built from live NitroStack MCP passive OSINT evidence for{' '}
              <span className="font-mono">{investigation.targetDomain}</span>.
            </span>
          </div>
        </div>
      )}

      {/* Graph Statistics Strip */}
      <section
        aria-label="Exposure DNA Graph Statistics"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"
      >
        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] px-3.5 py-2.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#A5A79B]">
            Mapped Entities {investigation.isDemo ? '(Demo)' : ''}
          </div>
          <div className="mt-1 font-display text-xl font-bold text-[#F4F4E9] tabular-nums">
            {nodes.length}
            <span className="text-xs font-mono font-normal text-[#A5A79B]">
              {' '}
              / {dnaModel.stats.totalNodes}
            </span>
          </div>
        </div>

        <div className="rounded-[4px] border border-[#383A30] border-t-2 border-t-[#C7FF35] bg-[#191A16] px-3.5 py-2.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#A5A79B]">
            Evidence Edges
          </div>
          <div className="mt-1 font-display text-xl font-bold text-[#C7FF35] tabular-nums">
            {edges.length}
            <span className="text-xs font-mono font-normal text-[#A5A79B]">
              {' '}
              / {dnaModel.stats.totalEdges}
            </span>
          </div>
        </div>

        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] px-3.5 py-2.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#A5A79B]">
            Subdomains &amp; Hosts
          </div>
          <div className="mt-1 font-display text-xl font-bold text-[#F4F4E9] tabular-nums">
            {dnaModel.stats.countsByKind.subdomain}
          </div>
        </div>

        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] px-3.5 py-2.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#A5A79B]">
            DNS Records
          </div>
          <div className="mt-1 font-display text-xl font-bold text-[#A5A79B] tabular-nums">
            {dnaModel.stats.countsByKind.dns_record}
          </div>
        </div>

        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] px-3.5 py-2.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#A5A79B]">
            Certificates &amp; Mail
          </div>
          <div className="mt-1 font-display text-xl font-bold text-[#FFB547] tabular-nums">
            {dnaModel.stats.countsByKind.certificate + dnaModel.stats.countsByKind.email}
            <span className="text-[11px] font-mono font-normal text-[#A5A79B] ml-1">
              ({dnaModel.stats.countsByKind.certificate}c / {dnaModel.stats.countsByKind.email}e)
            </span>
          </div>
        </div>

        <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] px-3.5 py-2.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#A5A79B]">
            High-Confidence Links
          </div>
          <div className="mt-1 font-display text-xl font-bold text-[#C7FF35] tabular-nums">
            {dnaModel.stats.highConfidenceEdges}
            <span className="text-[11px] font-mono font-normal text-[#A5A79B] ml-1">
              · {dnaModel.stats.unlinkedNodes} unlinked
            </span>
          </div>
        </div>
      </section>

      {/* Exposure DNA Toolbar */}
      <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select investigation for Exposure DNA"
            value={investigation.id}
            onChange={(e) => onSelectInvestigation(e.target.value)}
            className="rounded-[4px] border border-[#383A30] bg-[#10110E] px-2.5 py-1.5 text-xs font-mono text-[#F4F4E9] focus:border-[#C7FF35] focus:outline-none"
          >
            {investigations.map((inv) => (
              <option key={inv.id} value={inv.id} className="bg-[#191A16]">
                {inv.targetDomain} {inv.isDemo ? '(DEMO)' : '(LIVE)'}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-[#A5A79B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={nodeSearch}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search host, DNS, cert, email..."
              aria-label="Search Exposure DNA nodes"
              className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] pl-8 pr-2.5 py-1.5 text-xs text-[#F4F4E9] placeholder:text-[#76786D] focus:border-[#C7FF35] focus:outline-none"
            />
          </div>

          {nodeSearch.trim().length > 0 && (
            <span className="font-mono text-[11px] text-[#C7FF35] tabular-nums">
              {searchMatchedIds.size} match{searchMatchedIds.size === 1 ? '' : 'es'}
            </span>
          )}

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by asset type">
            {ALL_KINDS.map((kind) => {
              const active = visibleKinds[kind];
              const meta = KIND_META[kind];
              const kindCount = dnaModel.stats.countsByKind[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => toggleKind(kind)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? `${meta.badgeBorderClass} bg-[#24251F] ${meta.textAccentClass}`
                      : 'border-[#383A30] bg-[#10110E] text-[#76786D] hover:text-[#F4F4E9]'
                  }`}
                >
                  {meta.icon}
                  <span>{meta.shortLabel}</span>
                  <span className="font-mono text-[11px] opacity-80 tabular-nums">{kindCount}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fitView({ padding: 0.16, duration: 240 })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[#383A30] bg-[#10110E] text-xs text-[#F4F4E9] hover:text-[#10110E] hover:bg-[#C7FF35] hover:border-[#C7FF35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Fit View
          </button>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[#383A30] bg-[#10110E] text-xs text-[#F4F4E9] hover:text-[#10110E] hover:bg-[#C7FF35] hover:border-[#C7FF35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Graph
          </button>
        </div>
      </div>

      {/* Main Graph Canvas + Side Inspector Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 flex flex-col gap-3">
          <div className="h-[580px] rounded-[4px] border border-[#383A30] bg-[#10110E] overflow-hidden relative">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeClick={(_evt, node) => {
                setSelectedEdgeId(null);
                setSelectedNodeId(node.data.entity.id);
              }}
              onEdgeClick={(_evt, edge) => {
                const rec = (edge.data as { edgeRecord?: ExposureGraphEdge } | undefined)?.edgeRecord;
                if (rec) {
                  setSelectedNodeId(null);
                  setSelectedEdgeId(rec.id);
                }
              }}
              onPaneClick={() => {
                setSelectedNodeId(null);
                setSelectedEdgeId(null);
              }}
              fitView
              fitViewOptions={{ padding: 0.16 }}
              proOptions={{ hideAttribution: true }}
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={22}
                size={1}
                color="rgba(165, 167, 155, 0.22)"
              />
              <Controls />
              <MiniMap
                nodeColor={(n) => {
                  const entity = (n.data as OsintNodeData | undefined)?.entity;
                  if (!entity) return '#A5A79B';
                  if (entity.severity === 'critical') return '#FF654F';
                  return KIND_META[entity.kind].miniMapColor;
                }}
                maskColor="rgba(16, 17, 14, 0.78)"
              />

              {/* In-canvas Provenance Banner */}
              <Panel position="top-left">
                <div className="rounded-[3px] border border-[#C7FF35]/50 bg-[#191A16]/95 px-3 py-1.5 text-[10px] font-mono uppercase tracking-[0.12em] text-[#C7FF35] backdrop-blur-sm">
                  {investigation.isDemo
                    ? `EXPOSURE DNA · DEMO VISUALIZATION · ${investigation.targetDomain}`
                    : `EXPOSURE DNA · VERIFIED EVIDENCE · ${investigation.targetDomain}`}
                </div>
              </Panel>
            </ReactFlow>

            {nodes.length === 0 && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#10110E]/90 p-6">
                <div className="text-center space-y-3 max-w-xs">
                  <p className="text-xs text-[#A5A79B]">
                    All asset types are hidden by your active graph filters.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-3.5 py-1.5 rounded-[4px] bg-[#C7FF35] text-[#10110E] text-xs font-semibold hover:bg-[#D7FF6B] transition-colors cursor-pointer"
                  >
                    Show All Asset Types
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Persistent Legend Strip */}
          <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                Legend:
              </span>
              {ALL_KINDS.map((kind) => {
                const meta = KIND_META[kind];
                return (
                  <span key={kind} className="inline-flex items-center gap-1.5 text-[#F4F4E9]">
                    <span className={`w-2 h-2 rounded-[1px] ${meta.topBarClass}`} aria-hidden="true" />
                    <span className={meta.textAccentClass}>{meta.icon}</span>
                    <span>{meta.label}</span>
                  </span>
                );
              })}
              <span className="inline-flex items-center gap-1.5 text-[#FF654F] font-mono text-[11px]">
                <span className="w-2 h-2 rounded-[1px] bg-[#FF654F]" aria-hidden="true" />
                Warning Node
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#A5A79B] font-mono">
              <span className="inline-block w-5 h-0.5 bg-[#C7FF35]" aria-hidden="true" />
              <span>Evidence-backed link (zero inferred edges)</span>
            </div>
          </div>
        </div>

        {/* Right Side Inspector Panel */}
        <aside className="lg:col-span-4 rounded-[4px] border border-[#383A30] border-t-2 border-t-[#C7FF35] bg-[#191A16] p-5 flex flex-col justify-between">
          {selectedNode ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#383A30]">
                <div className="min-w-0">
                  <div
                    className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] ${
                      KIND_META[selectedNode.kind].textAccentClass
                    }`}
                  >
                    {KIND_META[selectedNode.kind].icon}
                    <span>
                      {KIND_META[selectedNode.kind].label}
                      {investigation.isDemo ? ' · DEMO' : ''}
                    </span>
                  </div>
                  <h2 className="text-sm font-mono font-bold text-[#F4F4E9] break-all mt-1">
                    {selectedNode.label}
                  </h2>
                </div>
                <SeverityTag severity={selectedNode.severity} />
              </div>

              <p className="text-xs text-[#A5A79B] leading-relaxed">{selectedNode.subtitle}</p>

              {/* Required Asset Provenance Fields */}
              <div className="rounded-[4px] border border-[#383A30] bg-[#10110E] p-3 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[#A5A79B] shrink-0">Discovery Source</span>
                  <span className="font-medium text-[#F4F4E9] text-right break-words">
                    {selectedNode.source ?? 'Passive OSINT Telemetry'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#A5A79B] shrink-0">Discovery Timestamp</span>
                  <span className="font-mono text-[#F4F4E9] tabular-nums text-right">
                    {formatTimestamp(selectedNode.discoveredAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#A5A79B] shrink-0">Confidence</span>
                  <span
                    className={`font-mono font-semibold text-right ${
                      CONFIDENCE_META[selectedNode.confidence ?? 'high'].textClass
                    }`}
                  >
                    {CONFIDENCE_META[selectedNode.confidence ?? 'high'].label}
                  </span>
                </div>
              </div>

              {/* Structured Asset Details */}
              <div className="space-y-2">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                  Asset Details {investigation.isDemo ? '(Demo)' : ''}
                </div>
                <dl className="divide-y divide-[#383A30] border border-[#383A30] rounded-[4px] bg-[#10110E] px-3">
                  {Object.entries(selectedNode.metadata).map(([k, v]) => (
                    <div key={k} className="py-2 flex items-start justify-between gap-3 text-xs">
                      <dt className="text-[#A5A79B] shrink-0">{k}</dt>
                      <dd className="font-mono text-[#F4F4E9] text-right break-all">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Connected Verified Evidence Edges */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                    Verified Evidence Relationships
                  </span>
                  <span className="font-mono text-[#C7FF35] tabular-nums">
                    {connectedEdgesForSelectedNode.length}
                  </span>
                </div>

                {connectedEdgesForSelectedNode.length === 0 ? (
                  <div className="rounded-[4px] border border-[#383A30] bg-[#10110E] p-3 text-xs text-[#A5A79B] leading-relaxed">
                    No passive DNS, X.509 SAN, or finding evidence links this entity to other nodes.
                    GhostTrace never infers unverified edges.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {connectedEdgesForSelectedNode.map((edge) => {
                      const isOutgoing = edge.source === selectedNode.id;
                      const peerId = isOutgoing ? edge.target : edge.source;
                      const peerNode = dnaModel.nodes.find((n) => n.id === peerId);
                      return (
                        <button
                          key={edge.id}
                          type="button"
                          onClick={() => {
                            setSelectedNodeId(null);
                            setSelectedEdgeId(edge.id);
                          }}
                          className="w-full text-left rounded-[4px] border border-[#383A30] bg-[#10110E] p-2.5 hover:border-[#C7FF35] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-[#C7FF35]">
                              {edge.label}
                            </span>
                            <span className="font-mono text-[10px] text-[#A5A79B] tabular-nums">
                              {formatTimestamp(edge.observedAt)}
                            </span>
                          </div>
                          {peerNode && (
                            <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#F4F4E9] mt-1 truncate">
                              <ArrowRight className="w-3 h-3 text-[#A5A79B] shrink-0" />
                              <span className="truncate">
                                {isOutgoing ? peerNode.label : `${peerNode.label} (source)`}
                              </span>
                            </div>
                          )}
                          <div className="text-[11px] text-[#A5A79B] mt-0.5 truncate">
                            {edge.evidenceSource}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : selectedEdge ? (
            <div className="space-y-4">
              <div className="pb-3 border-b border-[#383A30]">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#C7FF35]">
                  Verified Relationship Evidence {investigation.isDemo ? '· DEMO' : ''}
                </div>
                <h2 className="text-sm font-mono font-bold text-[#F4F4E9] mt-1">
                  {selectedEdge.label}
                </h2>
              </div>

              <dl className="space-y-3 text-xs">
                <div className="flex items-start justify-between gap-3 py-2 border-b border-[#383A30]">
                  <dt className="text-[#A5A79B]">Evidence Source</dt>
                  <dd className="font-medium text-[#F4F4E9] text-right">
                    {selectedEdge.evidenceSource}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2 border-b border-[#383A30]">
                  <dt className="text-[#A5A79B]">Observed Timestamp</dt>
                  <dd className="font-mono text-[#F4F4E9] tabular-nums">
                    {formatTimestamp(selectedEdge.observedAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2 border-b border-[#383A30]">
                  <dt className="text-[#A5A79B]">Confidence</dt>
                  <dd
                    className={`font-mono font-semibold ${
                      CONFIDENCE_META[selectedEdge.confidence ?? 'high'].textClass
                    }`}
                  >
                    {CONFIDENCE_META[selectedEdge.confidence ?? 'high'].label}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#A5A79B] mb-1.5">
                    Evidence Justification
                  </dt>
                  <dd className="rounded-[4px] border border-[#383A30] bg-[#10110E] p-3 text-[#F4F4E9] leading-relaxed">
                    {selectedEdge.evidenceDetail}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2 pt-2 border-t border-[#383A30]">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                  Connected Entities
                </div>
                <div className="space-y-1.5">
                  {[selectedEdge.source, selectedEdge.target].map((nodeId, idx) => {
                    const nodeRec = dnaModel.nodes.find((gn) => gn.id === nodeId);
                    if (!nodeRec) return null;
                    return (
                      <button
                        key={`${nodeRec.id}-${idx}`}
                        type="button"
                        onClick={() => {
                          setSelectedEdgeId(null);
                          setSelectedNodeId(nodeRec.id);
                          setCenter(nodeRec.position.x + 125, nodeRec.position.y + 42, {
                            zoom: 1.0,
                            duration: 240,
                          });
                        }}
                        className="w-full text-left rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-2 hover:border-[#C7FF35] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono text-[#A5A79B]">
                          <span>{idx === 0 ? 'SOURCE ENTITY' : 'TARGET ENTITY'}</span>
                          <span>{KIND_META[nodeRec.kind].shortLabel}</span>
                        </div>
                        <div className="text-xs font-mono text-[#C7FF35] truncate mt-0.5">
                          {nodeRec.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="pb-3 border-b border-[#383A30]">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#C7FF35]">
                  Graph Inspector
                </span>
                <h2 className="text-sm font-display font-bold text-[#F4F4E9] mt-1">
                  Exposure DNA Inspector {investigation.isDemo ? '(Demo)' : ''}
                </h2>
                <p className="text-xs text-[#A5A79B] mt-1 leading-relaxed">
                  Click any node (domain, subdomain, DNS record, certificate, or email) or connecting
                  edge on the canvas to examine asset provenance, discovery timestamp, confidence, and
                  supporting passive OSINT evidence.
                </p>
              </div>

              <div className="rounded-[4px] border border-[#383A30] bg-[#10110E] p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-[#A5A79B]">
                  <span>Target Domain</span>
                  <span className="font-mono font-semibold text-[#F4F4E9]">
                    {investigation.targetDomain}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#A5A79B]">
                  <span>Dataset Provenance</span>
                  <span className="font-mono font-semibold text-[#C7FF35]">
                    {investigation.isDemo ? 'DEMO SAMPLE' : 'LIVE VERIFIED'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#A5A79B]">
                  <span>Authorization Ref</span>
                  <span className="font-mono text-[#F4F4E9]">{investigation.authorizationRef}</span>
                </div>
                <div className="flex items-center justify-between text-[#A5A79B]">
                  <span>Evidence Integrity</span>
                  <span className="font-mono text-[#C7FF35]">100% Evidence-Backed</span>
                </div>
              </div>

              <div className="pt-1 space-y-2">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B]">
                  Entity Distribution
                </div>
                <div className="divide-y divide-[#383A30] border border-[#383A30] rounded-[4px] bg-[#10110E] px-3 text-xs">
                  {ALL_KINDS.map((kind) => {
                    const meta = KIND_META[kind];
                    return (
                      <div key={kind} className="py-2 flex items-center justify-between">
                        <span className="inline-flex items-center gap-2 text-[#F4F4E9]">
                          <span className={meta.textAccentClass}>{meta.icon}</span>
                          <span>{meta.label}</span>
                        </span>
                        <span className="font-mono text-[#F4F4E9] tabular-nums">
                          {dnaModel.stats.countsByKind[kind]}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="pt-4 mt-4 border-t border-[#383A30] space-y-2.5">
            <button
              type="button"
              onClick={() => onOpenInvestigation(investigation.id)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[4px] border border-[#383A30] bg-[#10110E] text-xs font-semibold text-[#F4F4E9] hover:border-[#C7FF35] hover:bg-[#C7FF35] hover:text-[#10110E] transition-colors cursor-pointer"
            >
              Inspect Full Investigation Details
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#A5A79B] text-center">
              {investigation.isDemo
                ? 'DEMO visualization · Drag nodes · Scroll to zoom'
                : 'Live verified graph · Drag nodes · Scroll to zoom'}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export const ExposureGraphPage: React.FC<ExposureGraphPageProps> = (props) => {
  return (
    <ReactFlowProvider>
      <ExposureGraphCanvas {...props} />
    </ReactFlowProvider>
  );
};

import React, { useMemo, useRef, useState } from 'react';
import {
  Link2,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  RELATION_META,
  STATUS_META,
  TRACK_META,
  formatTimeAgo,
  type EdgeRelation,
  type MapEdge,
  type MapNode,
  type TrackId,
} from '../types';

const NODE_W = 248;
const NODE_H = 148;

interface StrategyMapCanvasProps {
  nodes: MapNode[];
  edges: MapEdge[];
  selectedNodeId: string | null;
  trackFilter: TrackId | 'all';
  onTrackFilterChange: (track: TrackId | 'all') => void;
  onSelectNode: (nodeId: string) => void;
  onMoveNode: (nodeId: string, x: number, y: number) => void;
  onCreateNode: (initial?: { track?: TrackId; x?: number; y?: number }) => void;
  onCreateEdge: (fromId: string, toId: string, relation: EdgeRelation, label: string) => Promise<void>;
  onDeleteEdge: (edgeId: string) => Promise<void>;
}

export function StrategyMapCanvas({
  nodes,
  edges,
  selectedNodeId,
  trackFilter,
  onTrackFilterChange,
  onSelectNode,
  onMoveNode,
  onCreateNode,
  onCreateEdge,
  onDeleteEdge,
}: StrategyMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState({ x: 36, y: 28 });
  const [zoom, setZoom] = useState(0.95);
  const [draftPositions, setDraftPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [isLinking, setIsLinking] = useState(false);
  const [linkFromId, setLinkFromId] = useState<string | null>(null);
  const [linkRelation, setLinkRelation] = useState<EdgeRelation>('leverage');
  const [linkLabel, setLinkLabel] = useState('');
  const [pendingToId, setPendingToId] = useState<string | null>(null);
  const [edgeError, setEdgeError] = useState('');
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);

  const dragState = useRef<{
    type: 'pan' | 'node';
    nodeId?: string;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const visibleNodes = useMemo(() => {
    if (trackFilter === 'all') return nodes;
    return nodes.filter((n) => n.track === trackFilter);
  }, [nodes, trackFilter]);

  const visibleNodeIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleEdges = useMemo(() => {
    return edges.filter((e) => visibleNodeIds.has(e.fromId) && visibleNodeIds.has(e.toId));
  }, [edges, visibleNodeIds]);

  const connectedToSelected = useMemo(() => {
    if (!selectedNodeId) return null;
    const nodeIds = new Set<string>([selectedNodeId]);
    const edgeIds = new Set<string>();
    for (const e of edges) {
      if (e.fromId === selectedNodeId || e.toId === selectedNodeId) {
        edgeIds.add(e.id);
        nodeIds.add(e.fromId);
        nodeIds.add(e.toId);
      }
    }
    return { nodeIds, edgeIds };
  }, [edges, selectedNodeId]);

  const getPos = (n: MapNode) => draftPositions[n.id] ?? { x: n.x, y: n.y };

  const nodeMap = useMemo(() => {
    const map = new Map<string, MapNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-map-node="true"]')) return;
    if ((e.target as HTMLElement).closest('[data-map-control="true"]')) return;
    dragState.current = {
      type: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragState.current;
    if (!ds) return;
    const dx = e.clientX - ds.startClientX;
    const dy = e.clientY - ds.startClientY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) ds.moved = true;

    if (ds.type === 'pan') {
      setPan({ x: ds.originX + dx, y: ds.originY + dy });
    } else if (ds.type === 'node' && ds.nodeId) {
      setDraftPositions((prev) => ({
        ...prev,
        [ds.nodeId!]: {
          x: Math.round(ds.originX + dx / zoom),
          y: Math.round(ds.originY + dy / zoom),
        },
      }));
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragState.current;
    if (!ds) return;
    dragState.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if not captured
    }

    if (ds.type === 'node' && ds.nodeId) {
      const finalPos = draftPositions[ds.nodeId];
      if (ds.moved && finalPos) {
        onMoveNode(ds.nodeId, finalPos.x, finalPos.y);
      } else if (!ds.moved) {
        handleNodeClick(ds.nodeId);
      }
      setDraftPositions((prev) => {
        const next = { ...prev };
        delete next[ds.nodeId!];
        return next;
      });
    }
  };

  const handleNodePointerDown = (e: React.PointerEvent<HTMLDivElement>, node: MapNode) => {
    e.stopPropagation();
    if (isLinking) {
      handleNodeClick(node.id);
      return;
    }
    const pos = getPos(node);
    dragState.current = {
      type: 'node',
      nodeId: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      moved: false,
    };
    containerRef.current?.setPointerCapture(e.pointerId);
  };

  const handleNodeClick = (nodeId: string) => {
    if (!isLinking) {
      onSelectNode(nodeId);
      return;
    }
    if (!linkFromId) {
      setLinkFromId(nodeId);
      setEdgeError('');
      return;
    }
    if (linkFromId === nodeId) {
      setLinkFromId(null);
      return;
    }
    setPendingToId(nodeId);
    setLinkLabel(RELATION_META[linkRelation].label);
  };

  const confirmLink = async () => {
    if (!linkFromId || !pendingToId) return;
    try {
      setEdgeError('');
      await onCreateEdge(linkFromId, pendingToId, linkRelation, linkLabel.trim() || RELATION_META[linkRelation].label);
      setIsLinking(false);
      setLinkFromId(null);
      setPendingToId(null);
      setLinkLabel('');
    } catch (err) {
      setEdgeError(err instanceof Error ? err.message : '创建连线失败');
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-map-control="true"]')) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.07 : 0.93;
    setZoom((z) => Math.max(0.5, Math.min(1.6, Number((z * factor).toFixed(2)))));
  };

  const resetView = () => {
    setPan({ x: 36, y: 28 });
    setZoom(0.95);
  };

  const trackFilters: Array<{ id: TrackId | 'all'; label: string }> = [
    { id: 'all', label: '全部战线' },
    { id: 'assets', label: '个人底牌' },
    { id: 'ecommerce', label: '国内电商' },
    { id: 'title', label: '副高职称' },
    { id: 'law', label: '法考律师' },
    { id: 'stock', label: '股票投资' },
  ];

  const computeEdgeGeometry = (from: MapNode, to: MapNode) => {
    const fp = getPos(from);
    const tp = getPos(to);
    const fcx = fp.x + NODE_W / 2;
    const fcy = fp.y + NODE_H / 2;
    const tcx = tp.x + NODE_W / 2;
    const tcy = tp.y + NODE_H / 2;
    const dx = tcx - fcx;
    const dy = tcy - fcy;

    let x1 = fcx;
    let y1 = fcy;
    let x2 = tcx;
    let y2 = tcy;

    if (Math.abs(dx) >= Math.abs(dy)) {
      x1 = dx > 0 ? fp.x + NODE_W : fp.x;
      x2 = dx > 0 ? tp.x : tp.x + NODE_W;
      y1 = fcy;
      y2 = tcy;
      const mx = (x1 + x2) / 2;
      return {
        path: `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`,
        lx: mx,
        ly: (y1 + y2) / 2,
      };
    }

    y1 = dy > 0 ? fp.y + NODE_H : fp.y;
    y2 = dy > 0 ? tp.y : tp.y + NODE_H;
    x1 = fcx;
    x2 = tcx;
    const my = (y1 + y2) / 2;
    return {
      path: `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`,
      lx: (x1 + x2) / 2,
      ly: my,
    };
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-white border-b border-[#E5E7EB] shrink-0">
        <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg overflow-x-auto max-w-full">
          {trackFilters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onTrackFilterChange(f.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                trackFilter === f.id
                  ? 'bg-white text-[#111827] shadow-sm'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsLinking((prev) => !prev);
              setLinkFromId(null);
              setPendingToId(null);
              setEdgeError('');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              isLinking
                ? 'bg-[#EEF2FF] border-[#4338CA] text-[#4338CA]'
                : 'bg-white border-[#E5E7EB] text-[#374151] hover:bg-[#F9FAFB]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            {isLinking ? '取消连线' : '添加连线'}
          </button>
          <button
            type="button"
            onClick={() =>
              onCreateNode({
                track: trackFilter === 'all' ? 'ecommerce' : trackFilter,
                x: Math.round((120 - pan.x) / zoom),
                y: Math.round((120 - pan.y) / zoom),
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            新增节点
          </button>
          <div className="flex items-center border border-[#E5E7EB] rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
              className="p-1.5 text-[#4B5563] hover:bg-[#F3F4F6] transition-colors"
              aria-label="缩小画布"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-mono tabular-nums text-[#374151] select-none">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))))}
              className="p-1.5 text-[#4B5563] hover:bg-[#F3F4F6] transition-colors"
              aria-label="放大画布"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              className="p-1.5 text-[#4B5563] border-l border-[#E5E7EB] hover:bg-[#F3F4F6] transition-colors"
              aria-label="复位视角"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Linking mode hint */}
      {isLinking && (
        <div className="flex items-center justify-between px-5 py-2 bg-[#EEF2FF] border-b border-[#C7D2FE] text-xs text-[#312E81]">
          <span>
            {!linkFromId
              ? '连线模式：请先点击起点节点（例如「已有底牌」）。'
              : !pendingToId
                ? `已选起点「${nodeMap.get(linkFromId)?.title || ''}」，请再点击终点节点。`
                : '请确认连线关系与说明。'}
          </span>
          <button
            type="button"
            onClick={() => {
              setIsLinking(false);
              setLinkFromId(null);
              setPendingToId(null);
            }}
            className="font-medium underline hover:text-[#1E1B4B]"
          >
            退出
          </button>
        </div>
      )}

      {/* Main Canvas */}
      <div
        ref={containerRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onWheel={handleWheel}
        className="relative flex-1 overflow-hidden map-canvas-bg cursor-grab active:cursor-grabbing select-none touch-none"
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
          className="absolute inset-0 will-change-transform"
        >
          {/* SVG Edges Layer */}
          <svg
            className="absolute overflow-visible pointer-events-none"
            width={1600}
            height={1200}
            style={{ left: 0, top: 0 }}
          >
            <defs>
              {Object.entries(RELATION_META).map(([key, meta]) => (
                <marker
                  key={key}
                  id={`arrow-${key}`}
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 8 5 L 0 9 z" fill={meta.stroke} />
                </marker>
              ))}
            </defs>
            {visibleEdges.map((edge) => {
              const from = nodeMap.get(edge.fromId);
              const to = nodeMap.get(edge.toId);
              if (!from || !to) return null;
              const geom = computeEdgeGeometry(from, to);
              const rel = RELATION_META[edge.relation];
              const isHighlighted = connectedToSelected ? connectedToSelected.edgeIds.has(edge.id) : true;
              const isHovered = hoveredEdgeId === edge.id;

              return (
                <g
                  key={edge.id}
                  style={{ opacity: isHighlighted || isHovered ? 0.92 : 0.2 }}
                  className="transition-opacity duration-150"
                >
                  <path
                    d={geom.path}
                    fill="none"
                    stroke={rel.stroke}
                    strokeWidth={isHovered || (connectedToSelected && connectedToSelected.edgeIds.has(edge.id)) ? 2.2 : 1.5}
                    strokeDasharray={rel.dash || undefined}
                    markerEnd={`url(#arrow-${edge.relation})`}
                  />
                </g>
              );
            })}
          </svg>

          {/* Edge labels & quick delete overlay */}
          {visibleEdges.map((edge) => {
            const from = nodeMap.get(edge.fromId);
            const to = nodeMap.get(edge.toId);
            if (!from || !to) return null;
            const geom = computeEdgeGeometry(from, to);
            const rel = RELATION_META[edge.relation];
            const isHighlighted = connectedToSelected ? connectedToSelected.edgeIds.has(edge.id) : true;
            const isHovered = hoveredEdgeId === edge.id;

            return (
              <div
                key={`label-${edge.id}`}
                data-map-control="true"
                onMouseEnter={() => setHoveredEdgeId(edge.id)}
                onMouseLeave={() => setHoveredEdgeId(null)}
                style={{
                  left: geom.lx,
                  top: geom.ly,
                  transform: 'translate(-50%, -50%)',
                  opacity: isHighlighted || isHovered ? 1 : 0.18,
                }}
                className="absolute flex items-center gap-1 px-2 py-0.5 bg-white/95 border border-[#E5E7EB] rounded text-[11px] text-[#4B5563] whitespace-nowrap transition-opacity"
              >
                <span style={{ color: rel.stroke }} className="font-medium">
                  {edge.label || rel.label}
                </span>
                {isHovered && (
                  <button
                    type="button"
                    onClick={() => onDeleteEdge(edge.id)}
                    className="ml-0.5 text-[#9CA3AF] hover:text-[#B91C1C]"
                    title="删除此连线"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}

          {/* Nodes Layer */}
          {visibleNodes.map((node) => {
            const pos = getPos(node);
            const track = TRACK_META[node.track];
            const status = STATUS_META[node.status];
            const isSelected = node.id === selectedNodeId;
            const isLinkSource = node.id === linkFromId;
            const isDimmed = connectedToSelected && !isLinking ? !connectedToSelected.nodeIds.has(node.id) : false;

            return (
              <div
                key={node.id}
                data-map-node="true"
                onPointerDown={(e) => handleNodePointerDown(e, node)}
                style={{
                  left: pos.x,
                  top: pos.y,
                  width: NODE_W,
                  minHeight: NODE_H,
                  opacity: isDimmed ? 0.35 : 1,
                }}
                className={`absolute flex flex-col justify-between p-4 bg-white rounded-xl border transition-all duration-150 cursor-pointer ${
                  isLinkSource
                    ? 'border-[#4338CA] ring-2 ring-[#4338CA]/25 shadow-md'
                    : isSelected
                      ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/15 shadow-md'
                      : 'border-[#E5E7EB] hover:border-[#9CA3AF] shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                    <span className="text-[#6B7280] truncate">
                      <span className="font-medium" style={{ color: track.accent }}>
                        {track.label}
                      </span>
                      <span className="mx-1 text-[#D1D5DB]">·</span>
                      <span>{node.roleLabel}</span>
                    </span>
                    <span
                      className="font-medium whitespace-nowrap shrink-0"
                      style={{ color: status.color }}
                    >
                      {status.label}
                    </span>
                  </div>

                  <h3 className="text-[14px] font-semibold text-[#111827] leading-snug mb-2 line-clamp-2">
                    {node.title}
                  </h3>

                  <p className="text-[12px] text-[#4B5563] leading-relaxed line-clamp-2">
                    {node.status === 'blocked' && node.blocker
                      ? `卡点：${node.blocker}`
                      : node.nextAction || node.summary || '点击查看详情或问 AI 破局'}
                  </p>
                </div>

                <div className="pt-3 mt-3 border-t border-[#F3F4F6] space-y-1.5">
                  <div className="w-full h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.max(0, Math.min(100, node.progress))}%`,
                        backgroundColor: node.status === 'blocked' ? '#B91C1C' : track.accent,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                    <span className="font-mono tabular-nums text-[#374151]">
                      {node.progress}%
                    </span>
                    <span className="truncate">
                      {node.isFocus ? '今日主攻 · ' : ''}
                      {formatTimeAgo(node.updatedAt)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Empty filter state */}
        {visibleNodes.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="bg-white border border-[#E5E7EB] rounded-xl px-6 py-5 text-center pointer-events-auto">
              <p className="text-sm text-[#4B5563] mb-3">当前战线还没有规划节点</p>
              <button
                type="button"
                onClick={() => onCreateNode({ track: trackFilter === 'all' ? 'ecommerce' : trackFilter, x: 180, y: 120 })}
                className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                新建第一个节点
              </button>
            </div>
          </div>
        )}

        {/* Bottom-left concise legend */}
        <div
          data-map-control="true"
          className="absolute bottom-4 left-4 hidden sm:flex items-center gap-4 px-3.5 py-2 bg-white/95 border border-[#E5E7EB] rounded-lg text-[11px] text-[#4B5563]"
        >
          <span>拖拽卡片调位置</span>
          <span className="text-[#D1D5DB]">·</span>
          <span>点击节点看详情与问 AI</span>
          <span className="text-[#D1D5DB]">·</span>
          <span>滚轮缩放画布</span>
        </div>

        {/* Confirm new link modal inside canvas */}
        {pendingToId && linkFromId && (
          <div
            data-map-control="true"
            className="absolute inset-0 bg-[#111827]/20 flex items-center justify-center p-4 z-20"
          >
            <div className="w-full max-w-sm bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 shadow-lg">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-[#111827]">确认跨节点连线</h4>
                <button
                  type="button"
                  onClick={() => {
                    setPendingToId(null);
                    setLinkFromId(null);
                  }}
                  className="text-[#9CA3AF] hover:text-[#111827]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#4B5563]">
                {nodeMap.get(linkFromId)?.title} → {nodeMap.get(pendingToId)?.title}
              </p>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">关系类型</label>
                  <select
                    value={linkRelation}
                    onChange={(e) => {
                      const next = e.target.value as EdgeRelation;
                      setLinkRelation(next);
                      setLinkLabel(RELATION_META[next].label);
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg bg-white text-[#111827]"
                  >
                    {Object.entries(RELATION_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">连线说明（简短）</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    placeholder="如：利润支撑备考"
                    className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg text-[#111827]"
                  />
                </div>
                {edgeError && <p className="text-xs text-[#B91C1C]">{edgeError}</p>}
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPendingToId(null);
                    setLinkFromId(null);
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-[#4B5563] hover:bg-[#F3F4F6] rounded-lg"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={confirmLink}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
                >
                  确认连线
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

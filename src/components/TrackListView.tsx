import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import {
  PRIORITY_META,
  STATUS_META,
  TRACK_META,
  formatTimeAgo,
  type MapNode,
  type NodeStatus,
  type TrackId,
} from '../types';

interface TrackListViewProps {
  nodes: MapNode[];
  onSelectNode: (nodeId: string, tab?: 'detail' | 'ai') => void;
  onCreateNode: (initial?: { track?: TrackId }) => void;
}

export function TrackListView({ nodes, onSelectNode, onCreateNode }: TrackListViewProps) {
  const [keyword, setKeyword] = useState('');
  const [trackFilter, setTrackFilter] = useState<TrackId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<NodeStatus | 'all'>('all');

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return nodes.filter((n) => {
      if (trackFilter !== 'all' && n.track !== trackFilter) return false;
      if (statusFilter !== 'all' && n.status !== statusFilter) return false;
      if (kw) {
        const hay = `${n.title} ${n.summary} ${n.blocker} ${n.nextAction} ${n.roleLabel}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [nodes, keyword, trackFilter, statusFilter]);

  return (
    <div className="h-full overflow-y-auto px-6 py-6 md:px-8">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#111827]">战线清单与周复盘</h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              按战线、状态快速盘点每一项推进到哪、卡在哪、下一步是什么。
            </p>
          </div>
          <button
            type="button"
            onClick={() => onCreateNode({ track: trackFilter === 'all' ? 'ecommerce' : trackFilter })}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            新增节点
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索节点标题、卡点或下一步..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E5E7EB] rounded-lg text-[#111827]"
            />
          </div>

          <select
            value={trackFilter}
            onChange={(e) => setTrackFilter(e.target.value as TrackId | 'all')}
            className="px-3 py-2 text-xs bg-white border border-[#E5E7EB] rounded-lg text-[#374151]"
          >
            <option value="all">全部战线</option>
            {Object.entries(TRACK_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as NodeStatus | 'all')}
            className="px-3 py-2 text-xs bg-white border border-[#E5E7EB] rounded-lg text-[#374151]"
          >
            <option value="all">全部状态</option>
            {Object.entries(STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        {/* Compact table */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-medium text-[#6B7280]">
                <th className="py-3 px-4">节点与战线</th>
                <th className="py-3 px-3">状态</th>
                <th className="py-3 px-3 text-right">进度</th>
                <th className="py-3 px-3">优先级</th>
                <th className="py-3 px-4">当前卡点 / 下一步</th>
                <th className="py-3 px-4 text-right">最近更新</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#6B7280]">
                    没有符合筛选条件的节点
                  </td>
                </tr>
              ) : (
                filtered.map((node) => {
                  const track = TRACK_META[node.track];
                  const status = STATUS_META[node.status];
                  return (
                    <tr
                      key={node.id}
                      onClick={() => onSelectNode(node.id, 'detail')}
                      className="hover:bg-[#F9FAFB] cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#111827]">{node.title}</div>
                        <div className="text-[11px] text-[#6B7280] mt-0.5">
                          <span style={{ color: track.accent }}>{track.label}</span>
                          <span className="mx-1 text-[#D1D5DB]">·</span>
                          <span>{node.roleLabel}</span>
                          {node.isFocus && (
                            <>
                              <span className="mx-1 text-[#D1D5DB]">·</span>
                              <span className="text-[#1D4ED8]">今日主攻</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap" style={{ color: status.color }}>
                        {status.label}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#111827]">
                        {node.progress}%
                      </td>
                      <td className="py-3.5 px-3 text-[#4B5563] whitespace-nowrap">
                        {PRIORITY_META[node.priority].label}
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="text-[#374151] line-clamp-1">
                          {node.status === 'blocked' && node.blocker
                            ? `卡点：${node.blocker}`
                            : node.nextAction || node.summary || '—'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#6B7280] whitespace-nowrap">
                        {formatTimeAgo(node.updatedAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

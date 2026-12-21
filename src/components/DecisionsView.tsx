import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  STANCE_META,
  TRACK_META,
  type DecisionRecord,
  type DecisionStance,
  type MapNode,
  type TrackId,
} from '../types';

interface DecisionsViewProps {
  decisions: DecisionRecord[];
  nodes: MapNode[];
  onSaveDecision: (input: {
    id?: string;
    nodeId: string;
    track: TrackId;
    topic: string;
    stance: DecisionStance;
    reasons: string;
    risks: string;
    reviewDate: string;
  }) => Promise<void>;
  onDeleteDecision: (decisionId: string) => Promise<void>;
  onSelectNode: (nodeId: string) => void;
}

export function DecisionsView({
  decisions,
  nodes,
  onSaveDecision,
  onDeleteDecision,
  onSelectNode,
}: DecisionsViewProps) {
  const [stanceFilter, setStanceFilter] = useState<DecisionStance | 'all'>('all');
  const [editing, setEditing] = useState<DecisionRecord | 'new' | null>(null);
  const [form, setForm] = useState({
    nodeId: '',
    track: 'title' as TrackId,
    topic: '',
    stance: 'hold' as DecisionStance,
    reasons: '',
    risks: '',
    reviewDate: '',
  });
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setForm({
      nodeId: nodes[0]?.id || '',
      track: 'title',
      topic: '',
      stance: 'hold',
      reasons: '',
      risks: '',
      reviewDate: '',
    });
    setEditing('new');
  };

  const openEdit = (d: DecisionRecord) => {
    setForm({
      nodeId: d.nodeId,
      track: d.track,
      topic: d.topic,
      stance: d.stance,
      reasons: d.reasons,
      risks: d.risks,
      reviewDate: d.reviewDate,
    });
    setEditing(d);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.topic.trim() || saving) return;
    setSaving(true);
    try {
      await onSaveDecision({
        id: editing && editing !== 'new' ? editing.id : undefined,
        ...form,
      });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    if (stanceFilter === 'all') return decisions;
    return decisions.filter((d) => d.stance === stanceFilter);
  }, [decisions, stanceFilter]);

  const nodeTitle = (id: string) => nodes.find((n) => n.id === id)?.title || '';

  return (
    <div className="h-full overflow-y-auto px-6 py-6 md:px-8">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#111827]">关键决策档案</h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              记下当初为什么报/不报副高、为什么砍某款品、仓位红线在哪——防止隔几个月又反复纠结。
            </p>
          </div>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            记录新决策
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg w-fit">
          {(
            [
              { id: 'all', label: '全部决策' },
              { id: 'proceed', label: '坚定推进' },
              { id: 'hold', label: '继续评估' },
              { id: 'drop', label: '果断放弃' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStanceFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                stanceFilter === tab.id
                  ? 'bg-white text-[#111827] shadow-sm'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-8 text-center text-xs text-[#6B7280]">
            当前分类下还没有记录决策。把纠结的问题写下来，定好复盘日期。
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((dec) => {
              const track = TRACK_META[dec.track];
              const stance = STANCE_META[dec.stance];
              const linkedTitle = nodeTitle(dec.nodeId);
              return (
                <div
                  key={dec.id}
                  className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#6B7280]">
                        <span className="font-medium" style={{ color: track.accent }}>
                          {track.label}
                        </span>
                        {dec.reviewDate && (
                          <>
                            <span className="mx-1 text-[#D1D5DB]">·</span>
                            <span className="font-mono tabular-nums">复盘 {dec.reviewDate}</span>
                          </>
                        )}
                      </span>
                      <span className="font-medium whitespace-nowrap" style={{ color: stance.color }}>
                        {stance.label}
                      </span>
                    </div>

                    <h3 className="text-[15px] font-semibold text-[#111827] leading-snug">
                      {dec.topic}
                    </h3>

                    {dec.reasons && (
                      <p className="text-xs text-[#374151] leading-relaxed">
                        <span className="font-medium text-[#111827]">理由：</span>
                        {dec.reasons}
                      </p>
                    )}

                    {dec.risks && (
                      <p className="text-xs text-[#4B5563] leading-relaxed">
                        <span className="font-medium text-[#111827]">代价/风险：</span>
                        {dec.risks}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#F3F4F6] text-xs">
                    {linkedTitle ? (
                      <button
                        type="button"
                        onClick={() => onSelectNode(dec.nodeId)}
                        className="text-[#1D4ED8] hover:underline truncate max-w-[200px]"
                      >
                        关联：{linkedTitle}
                      </button>
                    ) : (
                      <span className="text-[#9CA3AF]">全局判断</span>
                    )}
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(dec)}
                        className="text-[#4B5563] hover:text-[#111827]"
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDecision(dec.id)}
                        className="text-[#9CA3AF] hover:text-[#B91C1C]"
                        aria-label="删除决策"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Decision Editor Modal */}
        {editing && (
          <div className="fixed inset-0 z-50 bg-[#111827]/35 flex items-center justify-center p-4">
            <form
              onSubmit={handleSubmit}
              className="w-full max-w-lg bg-white border border-[#E5E7EB] rounded-2xl shadow-xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#111827]">
                  {editing === 'new' ? '记录新决策' : '编辑决策备忘'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="text-[#9CA3AF] hover:text-[#111827]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="px-6 py-4 space-y-3.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">决策主题</label>
                  <input
                    required
                    type="text"
                    maxLength={120}
                    value={form.topic}
                    onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))}
                    placeholder="如：是否今年投入精力申报副高？"
                    className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg text-[#111827]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B7280] mb-1">战线</label>
                    <select
                      value={form.track}
                      onChange={(e) => setForm((f) => ({ ...f, track: e.target.value as TrackId }))}
                      className="w-full px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                    >
                      {Object.entries(TRACK_META).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B7280] mb-1">当前倾向</label>
                    <select
                      value={form.stance}
                      onChange={(e) => setForm((f) => ({ ...f, stance: e.target.value as DecisionStance }))}
                      className="w-full px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                    >
                      {Object.entries(STANCE_META).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B7280] mb-1">复盘日期</label>
                    <input
                      type="date"
                      value={form.reviewDate}
                      onChange={(e) => setForm((f) => ({ ...f, reviewDate: e.target.value }))}
                      className="w-full px-2 py-2 text-xs border border-[#E5E7EB] rounded-lg font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">关联节点（可选）</label>
                  <select
                    value={form.nodeId}
                    onChange={(e) => setForm((f) => ({ ...f, nodeId: e.target.value }))}
                    className="w-full px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white"
                  >
                    <option value="">不绑定特定节点</option>
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        [{TRACK_META[n.track].label}] {n.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">支持理由 / 收益</label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={form.reasons}
                    onChange={(e) => setForm((f) => ({ ...f, reasons: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">代价与风险底线</label>
                  <textarea
                    rows={2}
                    maxLength={800}
                    value={form.risks}
                    onChange={(e) => setForm((f) => ({ ...f, risks: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
                  />
                </div>
              </div>
              <div className="px-6 py-3.5 border-t border-[#E5E7EB] bg-[#F9FAFB] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-xs text-[#4B5563] hover:text-[#111827]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg disabled:opacity-60"
                >
                  {saving ? '保存中...' : '保存决策'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

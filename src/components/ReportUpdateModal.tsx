import React, { useState } from 'react';
import { ArrowRight, Check, Loader2, X } from 'lucide-react';
import { requestParseUpdate } from '../lib/aiClient';
import {
  STATUS_META,
  TRACK_META,
  type MapNode,
  type NodeStatus,
  type ParsedUpdateDraft,
  type TrackId,
  type UserProfile,
} from '../types';

interface ReportUpdateModalProps {
  profile: UserProfile | null;
  nodes: MapNode[];
  onClose: () => void;
  onConfirmArchive: (draft: ParsedUpdateDraft, rawInput: string, selectedTodos: string[]) => Promise<void>;
}

const EXAMPLE_SNIPPETS = [
  '今天问了一位做职称代办的朋友，我们省机电副高要2篇独著论文加3个中大型项目业绩，我目前手头只有一个项目完整材料，今年仓促报可能比较悬。',
  '把店铺近30天利润表拉出来了，发现有两款产品退货率超过28%一直在亏钱，另外一款五金配件复购挺稳，准备下周砍掉亏损款集中投流。',
  '昨晚试着学了1.5小时法考民法总则，发现下班后直接听音频容易走神，配合思维导图刷真题效率明显高一些。',
];

export function ReportUpdateModal({
  profile,
  nodes,
  onClose,
  onConfirmArchive,
}: ReportUpdateModalProps) {
  const [rawInput, setRawInput] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState('');
  const [draft, setDraft] = useState<ParsedUpdateDraft | null>(null);
  const [checkedTodos, setCheckedTodos] = useState<Record<number, boolean>>({});
  const [saving, setSaving] = useState(false);

  const handleParse = async () => {
    if (!rawInput.trim() || parsing) return;
    setParsing(true);
    setParseError('');
    try {
      const result = await requestParseUpdate({
        userInput: rawInput.trim(),
        profile,
        nodes,
      });
      setDraft(result);
      const initialChecks: Record<number, boolean> = {};
      result.newTodos.forEach((_, idx) => {
        initialChecks[idx] = true;
      });
      setCheckedTodos(initialChecks);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'AI 解析失败，请重试。');
    } finally {
      setParsing(false);
    }
  };

  const handleConfirm = async () => {
    if (!draft || saving) return;
    setSaving(true);
    setParseError('');
    try {
      const pickedTodos = draft.newTodos.filter((_, idx) => checkedTodos[idx]);
      await onConfirmArchive(draft, rawInput.trim(), pickedTodos);
      onClose();
    } catch (err) {
      setParseError(err instanceof Error ? err.message : '写入图谱失败，请重试。');
    } finally {
      setSaving(false);
    }
  };

  const matchedNode = draft && !draft.isNewNode
    ? nodes.find((n) => n.id === draft.matchedNodeId)
    : undefined;

  return (
    <div className="fixed inset-0 z-50 bg-[#111827]/35 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white border border-[#E5E7EB] rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#111827]">汇报进展 · 自动归档到图谱</h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              输入大白话或粘贴别处的 AI 对话，我先提取更新草稿，你确认后再写入。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#6B7280] hover:text-[#111827] rounded-lg hover:bg-[#F3F4F6]"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {!draft ? (
            <>
              <textarea
                rows={6}
                maxLength={5000}
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                placeholder="例如：今天盘点了电商后台数据，发现…… 或者直接粘贴你跟其他 AI 聊完的一段总结。"
                className="w-full px-3.5 py-3 text-sm border border-[#E5E7EB] rounded-xl text-[#111827] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              />

              <div className="space-y-2">
                <p className="text-[11px] text-[#6B7280]">也可以点击填入一段示例试试：</p>
                <div className="space-y-1.5">
                  {EXAMPLE_SNIPPETS.map((snippet, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setRawInput(snippet)}
                      className="block w-full text-left px-3 py-2 text-xs text-[#4B5563] bg-[#F9FAFB] hover:bg-[#F3F4F6] rounded-lg transition-colors line-clamp-2"
                    >
                      {snippet}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="px-4 py-3 bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl text-xs text-[#4B5563] leading-relaxed">
                <span className="font-medium text-[#111827]">归类依据：</span>
                {draft.reasoning}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">归入节点</label>
                  <select
                    value={draft.isNewNode ? '__new__' : draft.matchedNodeId}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__new__') {
                        setDraft((d) => (d ? { ...d, isNewNode: true } : d));
                      } else {
                        setDraft((d) => (d ? { ...d, isNewNode: false, matchedNodeId: val } : d));
                      }
                    }}
                    className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white text-[#111827]"
                  >
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        [{TRACK_META[n.track].label}] {n.title}
                      </option>
                    ))}
                    <option value="__new__">+ 新建规划节点</option>
                  </select>
                </div>

                {draft.isNewNode ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-[#6B7280] mb-1">所属战线</label>
                      <select
                        value={draft.suggestedNewTrack}
                        onChange={(e) =>
                          setDraft((d) => (d ? { ...d, suggestedNewTrack: e.target.value as TrackId } : d))
                        }
                        className="w-full px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white text-[#111827]"
                      >
                        {Object.entries(TRACK_META).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#6B7280] mb-1">新节点名</label>
                      <input
                        type="text"
                        maxLength={60}
                        value={draft.suggestedNewTitle}
                        onChange={(e) =>
                          setDraft((d) => (d ? { ...d, suggestedNewTitle: e.target.value } : d))
                        }
                        className="w-full px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg text-[#111827]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-[#6B7280] mb-1">建议状态</label>
                      <select
                        value={draft.suggestedStatus}
                        onChange={(e) =>
                          setDraft((d) => (d ? { ...d, suggestedStatus: e.target.value as NodeStatus } : d))
                        }
                        className="w-full px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white text-[#111827]"
                      >
                        {Object.entries(STATUS_META).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                        进度（原 {matchedNode?.progress ?? 0}%）
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={draft.suggestedProgress}
                        onChange={(e) =>
                          setDraft((d) => (d ? { ...d, suggestedProgress: Number(e.target.value) } : d))
                        }
                        className="w-full px-2.5 py-2 text-xs font-mono tabular-nums border border-[#E5E7EB] rounded-lg text-[#111827]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">本次进展摘要（写入时间线）</label>
                <textarea
                  rows={2}
                  maxLength={800}
                  value={draft.logSummary}
                  onChange={(e) => setDraft((d) => (d ? { ...d, logSummary: e.target.value } : d))}
                  className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg text-[#111827]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">沉淀的关键结论</label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={draft.conclusion}
                    onChange={(e) => setDraft((d) => (d ? { ...d, conclusion: e.target.value } : d))}
                    className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg text-[#111827]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">识别出的卡点（无则留空）</label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={draft.blocker}
                    onChange={(e) => setDraft((d) => (d ? { ...d, blocker: e.target.value } : d))}
                    className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg text-[#111827]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">推荐下一步动作</label>
                <input
                  type="text"
                  maxLength={300}
                  value={draft.nextAction}
                  onChange={(e) => setDraft((d) => (d ? { ...d, nextAction: e.target.value } : d))}
                  className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg text-[#111827]"
                />
              </div>

              {draft.newTodos.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#6B7280]">勾选要同步加入节点待办的事项：</p>
                  {draft.newTodos.map((todo, idx) => (
                    <label
                      key={idx}
                      className="flex items-center gap-2.5 px-3 py-2 bg-[#F9FAFB] rounded-lg text-xs text-[#374151] cursor-pointer"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setCheckedTodos((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          checkedTodos[idx]
                            ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                            : 'border-[#D1D5DB] bg-white'
                        }`}
                      >
                        {checkedTodos[idx] && <Check className="w-3 h-3" />}
                      </button>
                      <span>{todo}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {parseError && (
            <div className="px-3.5 py-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#B91C1C]">
              {parseError}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#E5E7EB] bg-[#F9FAFB] flex items-center justify-between gap-3">
          {draft ? (
            <>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="px-4 py-2 text-xs font-medium text-[#4B5563] hover:text-[#111827]"
              >
                返回重改原文
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                确认写入图谱
              </button>
            </>
          ) : (
            <>
              <span className="text-[11px] text-[#6B7280]">先预览确认，不会误改你的历史结论</span>
              <button
                type="button"
                onClick={handleParse}
                disabled={parsing || !rawInput.trim()}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors disabled:opacity-50"
              >
                {parsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                {parsing ? 'AI 归类解析中...' : 'AI 解析并预览更新'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

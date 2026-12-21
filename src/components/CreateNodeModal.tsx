import React, { useState } from 'react';
import { X } from 'lucide-react';
import { TRACK_META, type NodePriority, type TrackId } from '../types';

interface CreateNodeModalProps {
  initialTrack?: TrackId;
  initialX?: number;
  initialY?: number;
  onClose: () => void;
  onCreate: (input: {
    title: string;
    track: TrackId;
    roleLabel: string;
    summary: string;
    nextAction: string;
    priority: NodePriority;
    isFocus: boolean;
    x: number;
    y: number;
  }) => Promise<void>;
}

export function CreateNodeModal({
  initialTrack = 'ecommerce',
  initialX = 360,
  initialY = 180,
  onClose,
  onCreate,
}: CreateNodeModalProps) {
  const [form, setForm] = useState({
    title: '',
    track: initialTrack,
    roleLabel: TRACK_META[initialTrack].roleDefault,
    summary: '',
    nextAction: '',
    priority: 'medium' as NodePriority,
    isFocus: false,
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || saving) return;
    setSaving(true);
    try {
      await onCreate({ ...form, x: initialX, y: initialY });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#111827]/35 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-2xl shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#111827]">新增规划节点</h3>
          <button type="button" onClick={onClose} className="text-[#9CA3AF] hover:text-[#111827]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-4 space-y-3.5">
          <div>
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">节点名称</label>
            <input
              required
              type="text"
              maxLength={60}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="如：闲鱼/抖音小店测款测试"
              className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">所属战线</label>
              <select
                value={form.track}
                onChange={(e) => {
                  const nextTrack = e.target.value as TrackId;
                  setForm((f) => ({
                    ...f,
                    track: nextTrack,
                    roleLabel: TRACK_META[nextTrack].roleDefault,
                  }));
                }}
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
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">角色定位</label>
              <input
                type="text"
                maxLength={30}
                value={form.roleLabel}
                onChange={(e) => setForm((f) => ({ ...f, roleLabel: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">简要说明（可选）</label>
            <textarea
              rows={2}
              maxLength={1000}
              value={form.summary}
              onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
              className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">明确下一步动作</label>
            <input
              type="text"
              maxLength={300}
              value={form.nextAction}
              onChange={(e) => setForm((f) => ({ ...f, nextAction: e.target.value }))}
              placeholder="本周就能迈出的第一步"
              className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 text-xs text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isFocus}
                onChange={(e) => setForm((f) => ({ ...f, isFocus: e.target.checked }))}
                className="rounded accent-[#1D4ED8]"
              />
              同时钉选为今日主攻
            </label>
            <select
              value={form.priority}
              onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value as NodePriority }))}
              className="px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
            >
              <option value="high">高优先</option>
              <option value="medium">常规</option>
              <option value="low">暂缓</option>
            </select>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-[#E5E7EB] bg-[#F9FAFB] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs text-[#4B5563]">
            取消
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg disabled:opacity-60"
          >
            {saving ? '创建中...' : '创建节点'}
          </button>
        </div>
      </form>
    </div>
  );
}

import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { UserProfile } from '../types';

interface ProfileModalProps {
  profile: UserProfile;
  onClose: () => void;
  onSave: (
    updates: Partial<
      Pick<
        UserProfile,
        'displayName' | 'ageStage' | 'coreGoal' | 'existingAssets' | 'weeklyHours' | 'principles'
      >
    >,
  ) => Promise<void>;
}

export function ProfileModal({ profile, onClose, onSave }: ProfileModalProps) {
  const [form, setForm] = useState({
    displayName: profile.displayName,
    ageStage: profile.ageStage,
    coreGoal: profile.coreGoal,
    existingAssets: profile.existingAssets,
    weeklyHours: profile.weeklyHours,
    principles: profile.principles,
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#111827]/35 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white border border-[#E5E7EB] rounded-2xl shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#111827]">个人底牌与行事原则</h3>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              每次呼叫 AI 军师或自动归档时，都会自动携带这份背景上下文。
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-[#9CA3AF] hover:text-[#111827]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-4 space-y-3.5 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">称呼</label>
              <input
                type="text"
                maxLength={80}
                value={form.displayName}
                onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">每周可投入小时</label>
              <input
                type="number"
                min={1}
                max={120}
                value={form.weeklyHours}
                onChange={(e) => setForm((f) => ({ ...f, weeklyHours: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-[#E5E7EB] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">当前阶段定位</label>
            <input
              type="text"
              maxLength={80}
              value={form.ageStage}
              onChange={(e) => setForm((f) => ({ ...f, ageStage: e.target.value }))}
              className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">核心目标</label>
            <textarea
              rows={2}
              maxLength={300}
              value={form.coreGoal}
              onChange={(e) => setForm((f) => ({ ...f, coreGoal: e.target.value }))}
              className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">已有底牌（学历/证书/行业经验）</label>
            <textarea
              rows={3}
              maxLength={600}
              value={form.existingAssets}
              onChange={(e) => setForm((f) => ({ ...f, existingAssets: e.target.value }))}
              className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">决策原则与红线</label>
            <textarea
              rows={3}
              maxLength={600}
              value={form.principles}
              onChange={(e) => setForm((f) => ({ ...f, principles: e.target.value }))}
              className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
            />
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
            {saving ? '保存中...' : '保存底牌档案'}
          </button>
        </div>
      </form>
    </div>
  );
}

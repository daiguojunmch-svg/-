import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, Loader2, MessageSquarePlus } from 'lucide-react';
import { requestDailyBrief } from '../lib/aiClient';
import {
  STATUS_META,
  TRACK_META,
  formatTimeAgo,
  type DailyBriefResult,
  type MapNode,
  type ProgressLog,
  type UserProfile,
} from '../types';

interface TodayRelayViewProps {
  profile: UserProfile | null;
  nodes: MapNode[];
  logs: ProgressLog[];
  onSelectNode: (nodeId: string, tab?: 'detail' | 'ai') => void;
  onOpenReportModal: () => void;
  onSwitchToMap: () => void;
  onToggleFocus: (node: MapNode) => Promise<void>;
}

export function TodayRelayView({
  profile,
  nodes,
  logs,
  onSelectNode,
  onOpenReportModal,
  onSwitchToMap,
  onToggleFocus,
}: TodayRelayViewProps) {
  const [brief, setBrief] = useState<DailyBriefResult | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState('');

  const focusNodes = useMemo(() => nodes.filter((n) => n.isFocus), [nodes]);
  const blockedNodes = useMemo(() => nodes.filter((n) => n.status === 'blocked'), [nodes]);
  const recentLogs = useMemo(() => logs.slice(0, 5), [logs]);

  const metrics = useMemo(() => {
    const activeNodes = nodes.filter((n) => n.track !== 'assets');
    const avgProgress = activeNodes.length
      ? Math.round(activeNodes.reduce((sum, n) => sum + n.progress, 0) / activeNodes.length)
      : 0;
    const inProgressCount = nodes.filter((n) => n.status === 'in_progress').length;
    const blockedCount = blockedNodes.length;
    return { avgProgress, inProgressCount, blockedCount, logCount: logs.length };
  }, [nodes, blockedNodes.length, logs.length]);

  const handleGenerateBrief = async () => {
    setBriefLoading(true);
    setBriefError('');
    try {
      const result = await requestDailyBrief({
        profile,
        nodes,
        recentLogs: logs.slice(0, 8),
      });
      setBrief(result);
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : '生成简报失败，请重试。');
    } finally {
      setBriefLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6 md:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Intro Strip */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E5E7EB]">
          <div className="space-y-1.5">
            <p className="text-xs text-[#6B7280]">
              {profile?.ageStage || '42岁 · 务实破局阶段'} · 每周约{' '}
              <span className="font-mono tabular-nums text-[#374151]">{profile?.weeklyHours ?? 25}</span> 小时
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-[#111827] text-balance">
              先看今天推进哪件事，再看全景图谱
            </h2>
            <p className="text-sm text-[#4B5563] max-w-2xl">
              {profile?.coreGoal || '用 AI 提效赚钱，守住当下现金流，同时构建越老越吃香的复合壁垒。'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGenerateBrief}
              disabled={briefLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#111827] bg-white border border-[#E5E7EB] hover:bg-[#F9FAFB] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {briefLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Compass className="w-3.5 h-3.5" />}
              {brief ? '刷新参谋简报' : 'AI 今日参谋简报'}
            </button>
            <button
              type="button"
              onClick={onSwitchToMap}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap"
            >
              查看全景图谱
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 4-column single-elevation summary metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <p className="text-xs text-[#6B7280] mb-1">四条战线平均进度</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-[#111827]">
              {metrics.avgProgress}%
            </p>
          </div>
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <p className="text-xs text-[#6B7280] mb-1">推进中节点</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-[#1D4ED8]">
              {metrics.inProgressCount}
            </p>
          </div>
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <p className="text-xs text-[#6B7280] mb-1">卡住待拍板</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-[#B91C1C]">
              {metrics.blockedCount}
            </p>
          </div>
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
            <p className="text-xs text-[#6B7280] mb-1">累计沉淀进展</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-[#111827]">
              {metrics.logCount}
            </p>
          </div>
        </div>

        {/* AI Daily Brief Panel (when generated or error) */}
        {(brief || briefError) && (
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
            {briefError ? (
              <p className="text-sm text-[#B91C1C]">{briefError}</p>
            ) : (
              brief && (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F3F4F6]">
                    <div>
                      <p className="text-xs text-[#6B7280] mb-0.5">AI 参谋今日定调</p>
                      <h3 className="text-base font-semibold text-[#111827]">{brief.headline}</h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {brief.focusAdvice.map((item, idx) => (
                      <button
                        key={`${item.nodeId}-${idx}`}
                        type="button"
                        onClick={() => item.nodeId && onSelectNode(item.nodeId, 'detail')}
                        className="text-left p-3.5 rounded-lg bg-[#F9FAFB] hover:bg-[#F3F4F6] transition-colors space-y-1.5"
                      >
                        <p className="text-xs font-mono tabular-nums text-[#1D4ED8]">0{idx + 1}</p>
                        <p className="text-sm font-medium text-[#111827] leading-snug">{item.action}</p>
                        <p className="text-xs text-[#4B5563] leading-relaxed">{item.reason}</p>
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#F3F4F6] text-xs leading-relaxed">
                    <div>
                      <span className="font-medium text-[#111827]">跨战线借力：</span>
                      <span className="text-[#4B5563]">{brief.synergyTip}</span>
                    </div>
                    <div>
                      <span className="font-medium text-[#B45309]">防踩坑提醒：</span>
                      <span className="text-[#4B5563]">{brief.watchout}</span>
                    </div>
                  </div>
                </>
              )
            )}
          </div>
        )}

        {/* Two-column workspace body */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          {/* Left: Today's Top Focus (3 cols) */}
          <div className="lg:col-span-3 space-y-6">
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#111827]">当前主攻节点（防平均用力）</h3>
                <span className="text-xs text-[#6B7280] font-mono tabular-nums">
                  已钉选 {focusNodes.length} 个
                </span>
              </div>

              {focusNodes.length === 0 ? (
                <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 text-center space-y-2">
                  <p className="text-sm text-[#4B5563]">还没有钉选今日主攻节点</p>
                  <p className="text-xs text-[#6B7280]">在全景图谱或节点详情里打开「钉选今日主攻」，每天只盯最值钱的 2~3 件事。</p>
                </div>
              ) : (
                <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#F3F4F6]">
                  {focusNodes.map((node) => {
                    const track = TRACK_META[node.track];
                    const status = STATUS_META[node.status];
                    return (
                      <div key={node.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-[#F9FAFB]/70 transition-colors">
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs text-[#6B7280]">
                            <span className="font-medium" style={{ color: track.accent }}>
                              {track.label}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span style={{ color: status.color }}>{status.label}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{node.progress}%</span>
                          </div>
                          <h4 className="text-[15px] font-semibold text-[#111827]">{node.title}</h4>
                          <p className="text-xs text-[#4B5563] leading-relaxed">
                            下一步：{node.nextAction || node.summary || '暂未填写下一步动作'}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onSelectNode(node.id, 'ai')}
                            className="px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap"
                          >
                            问军师
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectNode(node.id, 'detail')}
                            className="px-3 py-1.5 text-xs font-medium text-[#374151] border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] rounded-lg transition-colors whitespace-nowrap"
                          >
                            继续推进
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleFocus(node)}
                            className="p-1.5 text-[#9CA3AF] hover:text-[#111827] transition-colors"
                            title="移出今日主攻"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Blocked nodes needing resolution */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-[#111827]">卡住 / 待拍板节点</h3>
              {blockedNodes.length === 0 ? (
                <div className="bg-white border border-[#E5E7EB] rounded-xl px-5 py-4 text-xs text-[#6B7280]">
                  目前没有标记为「卡住」的节点，各战线状态清晰。
                </div>
              ) : (
                <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#F3F4F6]">
                  {blockedNodes.map((node) => (
                    <div key={node.id} className="p-4 flex items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <p className="text-xs text-[#B91C1C] font-medium">
                          {TRACK_META[node.track].label} · 需要破局
                        </p>
                        <h4 className="text-sm font-semibold text-[#111827]">{node.title}</h4>
                        <p className="text-xs text-[#4B5563] leading-relaxed">
                          {node.blocker || '暂未写明卡点原因，点击找 AI 一起排查。'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectNode(node.id, 'ai')}
                        className="px-3 py-1.5 text-xs font-medium text-[#B91C1C] border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        找 AI 破局
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right: Recent Progress Relay (2 cols) */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#111827]">随手汇报，自动续接图谱</h3>
              <p className="text-xs text-[#4B5563] leading-relaxed">
                刚联系完中介、刷完两节法考课，或者在别的 AI 里聊完一轮？直接把大白话或聊天记录扔进来，我帮你归档到对应节点并更新下一步。
              </p>
              <button
                type="button"
                onClick={onOpenReportModal}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                <MessageSquarePlus className="w-4 h-4" />
                汇报进展 / 粘贴对话归档
              </button>
            </div>

            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-[#111827]">上次做到哪了</h3>
              <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#F3F4F6]">
                {recentLogs.length === 0 ? (
                  <p className="p-4 text-xs text-[#6B7280]">还没有进展日志。汇报一次后这里会自动记录时间线。</p>
                ) : (
                  recentLogs.map((log) => (
                    <button
                      key={log.id}
                      type="button"
                      onClick={() => onSelectNode(log.nodeId, 'detail')}
                      className="w-full text-left p-4 hover:bg-[#F9FAFB] transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                        <span className="truncate font-medium text-[#374151]">
                          {log.nodeTitle}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {formatTimeAgo(log.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#111827] leading-relaxed line-clamp-2">
                        {log.summary}
                      </p>
                      {log.conclusion && (
                        <p className="text-[11px] text-[#4B5563] line-clamp-1">
                          结论：{log.conclusion}
                        </p>
                      )}
                    </button>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { buildRelayPrompt, requestNodeAdvice } from '../lib/aiClient';
import {
  appendChatMessage,
  loadNodeChats,
  makeId,
} from '../lib/dataService';
import {
  RELATION_META,
  STATUS_META,
  TRACK_META,
  formatTimeAgo,
  type ChatMessage,
  type MapEdge,
  type MapNode,
  type NodePriority,
  type NodeStatus,
  type ProgressLog,
  type TodoItem,
  type TrackId,
  type UserProfile,
} from '../types';

interface NodeDrawerProps {
  uid: string;
  node: MapNode;
  initialTab: 'detail' | 'ai';
  profile: UserProfile | null;
  allNodes: MapNode[];
  edges: MapEdge[];
  logs: ProgressLog[];
  onClose: () => void;
  onSaveNode: (
    nodeId: string,
    patch: Partial<
      Pick<
        MapNode,
        | 'title'
        | 'track'
        | 'roleLabel'
        | 'status'
        | 'progress'
        | 'summary'
        | 'blocker'
        | 'nextAction'
        | 'todos'
        | 'priority'
        | 'isFocus'
      >
    >,
  ) => Promise<void>;
  onDeleteNode: (nodeId: string) => Promise<void>;
  onDeleteEdge: (edgeId: string) => Promise<void>;
  onAddManualLog: (node: MapNode, summary: string, conclusion: string) => Promise<void>;
  onSelectNode: (nodeId: string) => void;
}

const STARTER_PROMPTS: Record<TrackId, string[]> = {
  assets: ['怎么把机械和一建优势变成可复制的顾问收入？', '帮我梳理适合挂钩的工程法务方向'],
  ecommerce: ['如何用最低成本测出高毛利主推款？', '帮我写一套用 AI 拆解竞品差评的流程'],
  title: ['帮我查一下今年工程机械副高申报常见硬条件，算算值不值得报', '业绩和论文不全的情况下有哪些合规补救思路？'],
  law: ['在职 42 岁每天只有 1.5 小时，怎么排法考最不掉队？', '查一下法考最新报名条件与客观题高频科目权重'],
  stock: ['帮我定一份适合上班/经商者的仓位与止损纪律模板', '如何用我的机械和基建行业认知做研究清单？'],
};

export function NodeDrawer({
  uid,
  node,
  initialTab,
  profile,
  allNodes,
  edges,
  logs,
  onClose,
  onSaveNode,
  onDeleteNode,
  onDeleteEdge,
  onAddManualLog,
  onSelectNode,
}: NodeDrawerProps) {
  const [tab, setTab] = useState<'detail' | 'ai'>(initialTab);
  const [form, setForm] = useState({
    title: node.title,
    track: node.track,
    roleLabel: node.roleLabel,
    status: node.status,
    progress: node.progress,
    summary: node.summary,
    blocker: node.blocker,
    nextAction: node.nextAction,
    priority: node.priority,
    isFocus: node.isFocus,
  });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [newTodoText, setNewTodoText] = useState('');
  const [manualLogText, setManualLogText] = useState('');
  const [manualLogConclusion, setManualLogConclusion] = useState('');
  const [addingLog, setAddingLog] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // AI chat state
  const [chats, setChats] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [useSearch, setUseSearch] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, node.id]);

  useEffect(() => {
    setForm({
      title: node.title,
      track: node.track,
      roleLabel: node.roleLabel,
      status: node.status,
      progress: node.progress,
      summary: node.summary,
      blocker: node.blocker,
      nextAction: node.nextAction,
      priority: node.priority,
      isFocus: node.isFocus,
    });
    setConfirmDelete(false);
    setSaveMessage('');
  }, [node]);

  useEffect(() => {
    let active = true;
    setChatLoading(true);
    setChatError('');
    loadNodeChats(uid, node.id)
      .then((list) => {
        if (active) setChats(list);
      })
      .catch((err) => {
        if (active) setChatError(err instanceof Error ? err.message : '加载对话记录失败');
      })
      .finally(() => {
        if (active) setChatLoading(false);
      });
    return () => {
      active = false;
    };
  }, [uid, node.id]);

  useEffect(() => {
    if (tab === 'ai') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chats.length, tab]);

  const nodeLogs = useMemo(() => logs.filter((l) => l.nodeId === node.id), [logs, node.id]);
  const relatedEdges = useMemo(
    () => edges.filter((e) => e.fromId === node.id || e.toId === node.id),
    [edges, node.id],
  );
  const nodeNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const n of allNodes) map.set(n.id, n.title);
    return map;
  }, [allNodes]);

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage('');
    try {
      await onSaveNode(node.id, form);
      setSaveMessage('已保存');
      window.setTimeout(() => setSaveMessage(''), 1800);
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTodo = async (todoId: string) => {
    const updated: TodoItem[] = node.todos.map((t) =>
      t.id === todoId ? { ...t, done: !t.done } : t,
    );
    await onSaveNode(node.id, { todos: updated });
  };

  const handleAddTodo = async (textToAdd?: string) => {
    const val = (textToAdd ?? newTodoText).trim();
    if (!val || node.todos.length >= 20) return;
    const updated: TodoItem[] = [
      ...node.todos,
      { id: makeId('t'), text: val.slice(0, 200), done: false },
    ];
    await onSaveNode(node.id, { todos: updated });
    if (!textToAdd) setNewTodoText('');
  };

  const handleRemoveTodo = async (todoId: string) => {
    const updated = node.todos.filter((t) => t.id !== todoId);
    await onSaveNode(node.id, { todos: updated });
  };

  const handleManualLog = async () => {
    if (!manualLogText.trim()) return;
    setAddingLog(true);
    try {
      await onAddManualLog(node, manualLogText.trim(), manualLogConclusion.trim());
      setManualLogText('');
      setManualLogConclusion('');
    } finally {
      setAddingLog(false);
    }
  };

  const handleCopyPrompt = async () => {
    const prompt = buildRelayPrompt(profile, node, nodeLogs);
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleSendChat = async (preset?: string) => {
    const msg = (preset ?? chatInput).trim();
    if (!msg || chatSending) return;
    setChatSending(true);
    setChatError('');
    if (!preset) setChatInput('');

    const tempUserMsg: ChatMessage = {
      id: `temp-${Date.now()}`,
      ownerId: uid,
      nodeId: node.id,
      role: 'user',
      text: msg,
      suggestions: [],
      sources: [],
    };
    setChats((prev) => [...prev, tempUserMsg]);

    try {
      const savedUserId = await appendChatMessage(uid, {
        nodeId: node.id,
        role: 'user',
        text: msg,
      });

      const result = await requestNodeAdvice({
        message: msg,
        node,
        profile,
        allNodes,
        recentLogs: nodeLogs,
        chatHistory: chats,
        useSearch,
      });

      const savedAiId = await appendChatMessage(uid, {
        nodeId: node.id,
        role: 'assistant',
        text: result.reply,
        suggestions: result.suggestions,
        sources: result.sources,
      });

      setChats((prev) => [
        ...prev.map((m) => (m.id === tempUserMsg.id ? { ...m, id: savedUserId } : m)),
        {
          id: savedAiId,
          ownerId: uid,
          nodeId: node.id,
          role: 'assistant',
          text: result.reply,
          suggestions: result.suggestions,
          sources: result.sources,
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'AI 回复失败，请重试');
      setChats((prev) => prev.filter((m) => m.id !== tempUserMsg.id));
    } finally {
      setChatSending(false);
    }
  };

  const handleAdoptSummary = async (text: string) => {
    const snippet = text.replace(/\s+/g, ' ').slice(0, 260);
    await onSaveNode(node.id, { summary: snippet });
    await onAddManualLog(node, '采纳 AI 军师建议并沉淀为节点结论', snippet);
  };

  return (
    <aside className="fixed inset-y-0 right-0 z-30 w-full sm:w-[440px] bg-white border-l border-[#E5E7EB] flex flex-col shadow-xl">
      {/* Header */}
      <div className="px-5 pt-4 pb-3 border-b border-[#E5E7EB] shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-[#6B7280] mb-0.5">
              <span className="font-medium" style={{ color: TRACK_META[node.track].accent }}>
                {TRACK_META[node.track].label}
              </span>
              <span className="mx-1 text-[#D1D5DB]">·</span>
              <span>{node.roleLabel}</span>
            </p>
            <h2 className="text-base font-semibold text-[#111827] truncate">{node.title}</h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#374151] border border-[#E5E7EB] hover:bg-[#F9FAFB] rounded-md transition-colors whitespace-nowrap"
              title="复制节点上下文提示词，粘贴到其他 AI 工具续接对话"
            >
              {copied ? <Check className="w-3 h-3 text-[#0F766E]" /> : <Copy className="w-3 h-3" />}
              {copied ? '已复制' : '接力提示词'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#6B7280] hover:text-[#111827] rounded-md hover:bg-[#F3F4F6]"
              aria-label="关闭面板"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Two-tab switch */}
        <div className="flex items-center gap-1 p-1 mt-3 bg-[#F3F4F6] rounded-lg">
          <button
            type="button"
            onClick={() => setTab('detail')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'detail' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            节点档案与进展
          </button>
          <button
            type="button"
            onClick={() => setTab('ai')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'ai' ? 'bg-white text-[#1D4ED8] shadow-sm' : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            AI 军师（带上下文）
          </button>
        </div>
      </div>

      {/* Tab 1: Detail */}
      {tab === 'detail' ? (
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          <section className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">节点标题</label>
                <input
                  type="text"
                  maxLength={60}
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg text-[#111827]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">角色定位</label>
                <input
                  type="text"
                  maxLength={30}
                  value={form.roleLabel}
                  onChange={(e) => setForm((f) => ({ ...f, roleLabel: e.target.value }))}
                  className="w-full px-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg text-[#111827]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">所属战线</label>
                <select
                  value={form.track}
                  onChange={(e) => setForm((f) => ({ ...f, track: e.target.value as TrackId }))}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white text-[#111827]"
                >
                  {Object.entries(TRACK_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">当前状态</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as NodeStatus }))}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white text-[#111827]"
                >
                  {Object.entries(STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">优先级</label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value as NodePriority }))}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white text-[#111827]"
                >
                  <option value="high">高优先</option>
                  <option value="medium">常规</option>
                  <option value="low">暂缓</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <label className="font-medium text-[#6B7280]">推进进度</label>
                <span className="font-mono tabular-nums text-[#111827]">{form.progress}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={form.progress}
                onChange={(e) => setForm((f) => ({ ...f, progress: Number(e.target.value) }))}
                className="w-full accent-[#1D4ED8]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#374151] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.isFocus}
                onChange={(e) => setForm((f) => ({ ...f, isFocus: e.target.checked }))}
                className="rounded border-[#D1D5DB] accent-[#1D4ED8]"
              />
              钉选到「今日接力」主攻区
            </label>

            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">当前结论与现状</label>
              <textarea
                rows={3}
                maxLength={1000}
                value={form.summary}
                onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg text-[#111827] leading-relaxed"
                placeholder="目前摸清了什么情况、达成了什么判断"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">当前卡点（无则留空）</label>
              <textarea
                rows={2}
                maxLength={400}
                value={form.blocker}
                onChange={(e) => setForm((f) => ({ ...f, blocker: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg text-[#111827] leading-relaxed"
                placeholder="哪里拿不准或推进不动"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">明确下一步动作</label>
              <textarea
                rows={2}
                maxLength={300}
                value={form.nextAction}
                onChange={(e) => setForm((f) => ({ ...f, nextAction: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg text-[#111827] leading-relaxed"
                placeholder="本周具体能做完的 1 件事"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors disabled:opacity-60"
              >
                {saving ? '保存中...' : '保存节点变更'}
              </button>
              {saveMessage && (
                <span className="text-xs text-[#0F766E]">{saveMessage}</span>
              )}
            </div>
          </section>

          {/* Todos */}
          <section className="pt-4 border-t border-[#E5E7EB] space-y-2.5">
            <h3 className="text-xs font-semibold text-[#111827]">
              拆解待办 <span className="font-mono tabular-nums text-[#6B7280]">({node.todos.length})</span>
            </h3>
            <div className="space-y-1.5">
              {node.todos.map((todo) => (
                <div key={todo.id} className="flex items-start gap-2 group py-1">
                  <button
                    type="button"
                    onClick={() => handleToggleTodo(todo.id)}
                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                      todo.done
                        ? 'bg-[#0F766E] border-[#0F766E] text-white'
                        : 'border-[#D1D5DB] hover:border-[#1D4ED8]'
                    }`}
                  >
                    {todo.done && <Check className="w-3 h-3" />}
                  </button>
                  <span
                    className={`text-xs leading-relaxed flex-1 ${
                      todo.done ? 'line-through text-[#9CA3AF]' : 'text-[#374151]'
                    }`}
                  >
                    {todo.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTodo(todo.id)}
                    className="opacity-0 group-hover:opacity-100 text-[#9CA3AF] hover:text-[#B91C1C] transition-opacity"
                    aria-label="删除待办"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={200}
                value={newTodoText}
                onChange={(e) => setNewTodoText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddTodo()}
                placeholder="新增一条待办动作，回车添加"
                className="flex-1 px-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg text-[#111827]"
              />
              <button
                type="button"
                onClick={() => handleAddTodo()}
                className="p-1.5 text-[#374151] border border-[#E5E7EB] hover:bg-[#F9FAFB] rounded-lg"
                aria-label="添加待办"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </section>

          {/* Connected Edges */}
          {relatedEdges.length > 0 && (
            <section className="pt-4 border-t border-[#E5E7EB] space-y-2">
              <h3 className="text-xs font-semibold text-[#111827]">跨战线关联</h3>
              <div className="space-y-1.5">
                {relatedEdges.map((edge) => {
                  const isOutgoing = edge.fromId === node.id;
                  const otherId = isOutgoing ? edge.toId : edge.fromId;
                  return (
                    <div
                      key={edge.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F9FAFB] rounded-lg text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectNode(otherId)}
                        className="text-left text-[#374151] hover:text-[#1D4ED8] truncate"
                      >
                        {isOutgoing ? '→ 支撑/供给：' : '← 承接自：'}
                        <span className="font-medium">{nodeNameById.get(otherId) || '未知节点'}</span>
                        <span className="text-[#6B7280] ml-1.5">
                          ({edge.label || RELATION_META[edge.relation].label})
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEdge(edge.id)}
                        className="text-[#9CA3AF] hover:text-[#B91C1C] shrink-0"
                        title="断开关联"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Manual Progress Log & History Timeline */}
          <section className="pt-4 border-t border-[#E5E7EB] space-y-3">
            <h3 className="text-xs font-semibold text-[#111827]">进展时间线</h3>
            <div className="space-y-2 p-3 bg-[#F9FAFB] rounded-lg">
              <textarea
                rows={2}
                maxLength={800}
                value={manualLogText}
                onChange={(e) => setManualLogText(e.target.value)}
                placeholder="手动记一笔刚刚做了什么..."
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E5E7EB] rounded-md text-[#111827]"
              />
              <input
                type="text"
                maxLength={500}
                value={manualLogConclusion}
                onChange={(e) => setManualLogConclusion(e.target.value)}
                placeholder="得出的结论（可选）"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E5E7EB] rounded-md text-[#111827]"
              />
              <button
                type="button"
                onClick={handleManualLog}
                disabled={addingLog || !manualLogText.trim()}
                className="px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#E5E7EB] hover:bg-[#F3F4F6] rounded-md disabled:opacity-50"
              >
                {addingLog ? '记录中...' : '追加日志'}
              </button>
            </div>

            <div className="space-y-3">
              {nodeLogs.length === 0 ? (
                <p className="text-xs text-[#6B7280]">本节点还没有历史日志。</p>
              ) : (
                nodeLogs.map((log) => (
                  <div key={log.id} className="pb-3 border-b border-[#F3F4F6] last:border-b-0 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                      <span>
                        {log.source === 'ai_archive'
                          ? 'AI 自动归档'
                          : log.source === 'ai_chat'
                            ? '军师沉淀'
                            : '手动记录'}
                      </span>
                      <span className="font-mono tabular-nums">{formatTimeAgo(log.createdAt)}</span>
                    </div>
                    <p className="text-xs text-[#111827] leading-relaxed">{log.summary}</p>
                    {log.conclusion && (
                      <p className="text-[11px] text-[#4B5563]">结论：{log.conclusion}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Delete node */}
          <div className="pt-4 border-t border-[#E5E7EB]">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="text-xs text-[#6B7280] hover:text-[#B91C1C]"
              >
                删除此节点
              </button>
            ) : (
              <div className="flex items-center gap-3 text-xs">
                <span className="text-[#B91C1C]">确认删除节点及相关连线？</span>
                <button
                  type="button"
                  onClick={() => onDeleteNode(node.id)}
                  className="px-2.5 py-1 bg-[#B91C1C] text-white rounded-md font-medium"
                >
                  确认删除
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-[#6B7280]"
                >
                  取消
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Tab 2: Node-scoped AI Strategist */
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            <div className="text-[11px] text-[#6B7280] leading-relaxed bg-[#F9FAFB] rounded-lg px-3 py-2.5">
              已自动挂载你的底牌（机械/一建/42岁原则）、本节点最新进展和跨战线全景。聊出来的行动项可一键加入待办。
            </div>

            {chatLoading ? (
              <div className="flex items-center justify-center py-8 text-xs text-[#6B7280] gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                加载历史上下文...
              </div>
            ) : chats.length === 0 ? (
              <div className="space-y-2.5 pt-2">
                <p className="text-xs text-[#6B7280]">可以直接问我：</p>
                {(STARTER_PROMPTS[node.track] ?? STARTER_PROMPTS.assets).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleSendChat(p)}
                    className="block w-full text-left px-3 py-2.5 text-xs text-[#374151] bg-white border border-[#E5E7EB] hover:border-[#1D4ED8] hover:text-[#1D4ED8] rounded-lg transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>
            ) : (
              chats.map((msg) => (
                <div
                  key={msg.id}
                  className={`space-y-2 ${
                    msg.role === 'user' ? 'flex flex-col items-end' : 'flex flex-col items-start'
                  }`}
                >
                  <div
                    className={`max-w-[92%] px-3.5 py-2.5 rounded-xl text-xs leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-[#F3F4F6] text-[#111827]'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {msg.role === 'assistant' && msg.suggestions.length > 0 && (
                    <div className="w-full space-y-1.5 pl-1">
                      <p className="text-[11px] text-[#6B7280]">推荐加入待办：</p>
                      {msg.suggestions.map((s) => (
                        <div
                          key={s}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white border border-[#E5E7EB] rounded-lg text-[11px]"
                        >
                          <span className="text-[#374151] flex-1">{s}</span>
                          <button
                            type="button"
                            onClick={() => handleAddTodo(s)}
                            className="text-[#1D4ED8] font-medium hover:underline whitespace-nowrap shrink-0"
                          >
                            + 加入待办
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.role === 'assistant' && msg.sources.length > 0 && (
                    <div className="w-full pl-1 space-y-1">
                      <p className="text-[11px] text-[#6B7280]">参考来源：</p>
                      <div className="flex flex-col gap-1">
                        {msg.sources.map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[#1D4ED8] hover:underline truncate"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate">{src.title}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => handleAdoptSummary(msg.text)}
                      className="text-[11px] text-[#6B7280] hover:text-[#111827] underline pl-1"
                    >
                      沉淀这段判断为节点结论
                    </button>
                  )}
                </div>
              ))
            )}

            {chatSending && (
              <div className="flex items-center gap-2 text-xs text-[#6B7280]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {useSearch ? '正在联网检索最新政策与办法...' : '正在结合你的图谱思考...'}
              </div>
            )}
            {chatError && (
              <div className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {chatError}
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="p-4 border-t border-[#E5E7EB] bg-white space-y-2 shrink-0">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setUseSearch((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                  useSearch
                    ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]'
                    : 'bg-white border-[#E5E7EB] text-[#4B5563]'
                }`}
              >
                <Globe className="w-3 h-3" />
                联网查最新政策/方法 {useSearch ? '（已开启）' : ''}
              </button>
              <span className="text-[11px] text-[#9CA3AF]">Enter 发送</span>
            </div>
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendChat();
                  }
                }}
                placeholder="说说你现在的卡点、想法或查证结果..."
                className="flex-1 px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg text-[#111827] resize-none"
              />
              <button
                type="button"
                onClick={() => handleSendChat()}
                disabled={chatSending || !chatInput.trim()}
                className="p-2.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-lg transition-colors disabled:opacity-50 shrink-0"
                aria-label="发送"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

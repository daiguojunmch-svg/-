import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Compass,
  FileText,
  GitBranch,
  ListChecks,
  Loader2,
  LogOut,
  Menu,
  MessageSquarePlus,
  UserCheck,
  X,
} from 'lucide-react';
import { CreateNodeModal } from './components/CreateNodeModal';
import { DecisionsView } from './components/DecisionsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NodeDrawer } from './components/NodeDrawer';
import { ProfileModal } from './components/ProfileModal';
import { ReportUpdateModal } from './components/ReportUpdateModal';
import { StrategyMapCanvas } from './components/StrategyMapCanvas';
import { TodayRelayView } from './components/TodayRelayView';
import { TrackListView } from './components/TrackListView';
import {
  addProgressLog,
  createMapEdge,
  createMapNode,
  deleteMapEdge,
  deleteMapNode,
  initializeStarterWorkspace,
  loadUserWorkspace,
  makeId,
  removeDecision,
  saveDecision,
  updateNodeContent,
  updateNodePosition,
  updateUserProfile,
} from './lib/dataService';
import { auth, signInWithGoogle, signOutUser, testConnection } from './lib/firebase';
import {
  TRACK_META,
  type DecisionRecord,
  type DecisionStance,
  type EdgeRelation,
  type MapEdge,
  type MapNode,
  type NodePriority,
  type ParsedUpdateDraft,
  type ProgressLog,
  type TrackId,
  type UserProfile,
  type ViewTab,
} from './types';

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [nodes, setNodes] = useState<MapNode[]>([]);
  const [edges, setEdges] = useState<MapEdge[]>([]);
  const [logs, setLogs] = useState<ProgressLog[]>([]);
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);

  const [view, setView] = useState<ViewTab>('relay');
  const [trackFilter, setTrackFilter] = useState<TrackId | 'all'>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<'detail' | 'ai'>('detail');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [showReportModal, setShowReportModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [createNodeConfig, setCreateNodeConfig] = useState<{
    track?: TrackId;
    x?: number;
    y?: number;
  } | null>(null);
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 2600);
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshWorkspace = useCallback(async (uid: string) => {
    setLoadingData(true);
    setLoadError('');
    try {
      const data = await loadUserWorkspace(uid);
      setProfile(data.profile);
      setNodes(data.nodes);
      setEdges(data.edges);
      setLogs(data.logs);
      setDecisions(data.decisions);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '读取云端数据失败');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setProfile(null);
      setNodes([]);
      setEdges([]);
      setLogs([]);
      setDecisions([]);
      setSelectedNodeId(null);
      return;
    }
    refreshWorkspace(user.uid);
  }, [authReady, user, refreshWorkspace]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '登录失败，请重试。');
    } finally {
      setSigningIn(false);
    }
  };

  const handleInitBlueprint = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    setLoadError('');
    try {
      await initializeStarterWorkspace(user.uid, user.displayName || '破局者');
      await refreshWorkspace(user.uid);
      showToast('已生成你的五维破局图谱');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '初始化图谱失败');
    } finally {
      setSeeding(false);
    }
  };

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const handleSelectNode = (nodeId: string, tab: 'detail' | 'ai' = 'detail') => {
    setSelectedNodeId(nodeId);
    setDrawerTab(tab);
  };

  const handleMoveNode = async (nodeId: string, x: number, y: number) => {
    if (!user) return;
    setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, x, y } : n)));
    try {
      await updateNodePosition(user.uid, nodeId, x, y);
    } catch (err) {
      showToast('保存节点位置失败');
      console.error(err);
    }
  };

  const handleSaveNode = async (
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
  ) => {
    if (!user) return;
    await updateNodeContent(user.uid, nodeId, patch);
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, ...patch, updatedAt: new Date() } : n)),
    );
  };

  const handleToggleFocus = async (node: MapNode) => {
    await handleSaveNode(node.id, { isFocus: !node.isFocus });
    showToast(node.isFocus ? '已移出今日主攻' : '已钉选到今日主攻');
  };

  const handleCreateNode = async (input: {
    title: string;
    track: TrackId;
    roleLabel: string;
    summary: string;
    nextAction: string;
    priority: NodePriority;
    isFocus: boolean;
    x: number;
    y: number;
  }) => {
    if (!user) return;
    const id = await createMapNode(user.uid, input);
    const created: MapNode = {
      id,
      ownerId: user.uid,
      title: input.title,
      track: input.track,
      roleLabel: input.roleLabel,
      status: 'not_started',
      progress: 0,
      summary: input.summary,
      blocker: '',
      nextAction: input.nextAction,
      todos: [],
      x: input.x,
      y: input.y,
      priority: input.priority,
      isFocus: input.isFocus,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    setNodes((prev) => [...prev, created]);
    setSelectedNodeId(id);
    setDrawerTab('detail');
    showToast('已创建新节点');
  };

  const handleDeleteNode = async (nodeId: string) => {
    if (!user) return;
    const relatedEdgeIds = edges
      .filter((e) => e.fromId === nodeId || e.toId === nodeId)
      .map((e) => e.id);
    await deleteMapNode(user.uid, nodeId, relatedEdgeIds);
    setNodes((prev) => prev.filter((n) => n.id !== nodeId));
    setEdges((prev) => prev.filter((e) => !relatedEdgeIds.includes(e.id)));
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
    showToast('已删除节点');
  };

  const handleCreateEdge = async (
    fromId: string,
    toId: string,
    relation: EdgeRelation,
    label: string,
  ) => {
    if (!user) return;
    const id = await createMapEdge(user.uid, { fromId, toId, relation, label });
    setEdges((prev) => [
      ...prev,
      {
        id,
        ownerId: user.uid,
        fromId,
        toId,
        relation,
        label,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    showToast('已添加跨节点连线');
  };

  const handleDeleteEdge = async (edgeId: string) => {
    if (!user) return;
    await deleteMapEdge(user.uid, edgeId);
    setEdges((prev) => prev.filter((e) => e.id !== edgeId));
    showToast('已断开连线');
  };

  const handleAddManualLog = async (node: MapNode, summary: string, conclusion: string) => {
    if (!user) return;
    const id = await addProgressLog(user.uid, {
      nodeId: node.id,
      nodeTitle: node.title,
      track: node.track,
      source: 'manual',
      summary,
      conclusion,
      rawInput: summary,
    });
    setLogs((prev) => [
      {
        id,
        ownerId: user.uid,
        nodeId: node.id,
        nodeTitle: node.title,
        track: node.track,
        source: 'manual',
        summary,
        conclusion,
        rawInput: summary,
        createdAt: new Date(),
      },
      ...prev,
    ]);
    showToast('进展已记录');
  };

  const handleConfirmArchive = async (
    draft: ParsedUpdateDraft,
    rawInput: string,
    selectedTodos: string[],
  ) => {
    if (!user) return;
    let targetNodeId = draft.matchedNodeId;
    let targetTitle = draft.suggestedNewTitle || '未命名节点';
    let targetTrack: TrackId = draft.suggestedNewTrack;

    if (draft.isNewNode) {
      const newTodos = selectedTodos.map((text) => ({ id: makeId('t'), text, done: false }));
      const newId = await createMapNode(user.uid, {
        title: targetTitle,
        track: targetTrack,
        roleLabel: draft.suggestedRoleLabel || TRACK_META[targetTrack].roleDefault,
        status: draft.suggestedStatus,
        progress: draft.suggestedProgress,
        summary: draft.conclusion || draft.logSummary,
        blocker: draft.blocker,
        nextAction: draft.nextAction,
        todos: newTodos,
        x: 340 + Math.round(Math.random() * 140),
        y: 120 + Math.round(Math.random() * 140),
        priority: 'medium',
        isFocus: false,
      });
      targetNodeId = newId;
      setNodes((prev) => [
        ...prev,
        {
          id: newId,
          ownerId: user.uid,
          title: targetTitle,
          track: targetTrack,
          roleLabel: draft.suggestedRoleLabel || TRACK_META[targetTrack].roleDefault,
          status: draft.suggestedStatus,
          progress: draft.suggestedProgress,
          summary: draft.conclusion || draft.logSummary,
          blocker: draft.blocker,
          nextAction: draft.nextAction,
          todos: newTodos,
          x: 380,
          y: 160,
          priority: 'medium',
          isFocus: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);
    } else {
      const existing = nodes.find((n) => n.id === draft.matchedNodeId);
      if (!existing) throw new Error('未找到对应的目标节点');
      targetTitle = existing.title;
      targetTrack = existing.track;
      const mergedTodos = [
        ...existing.todos,
        ...selectedTodos.map((text) => ({ id: makeId('t'), text, done: false })),
      ].slice(0, 20);
      const patch = {
        status: draft.suggestedStatus,
        progress: draft.suggestedProgress,
        summary: draft.conclusion || draft.logSummary || existing.summary,
        blocker: draft.blocker,
        nextAction: draft.nextAction || existing.nextAction,
        todos: mergedTodos,
      };
      await updateNodeContent(user.uid, existing.id, patch);
      setNodes((prev) =>
        prev.map((n) => (n.id === existing.id ? { ...n, ...patch, updatedAt: new Date() } : n)),
      );
    }

    const logId = await addProgressLog(user.uid, {
      nodeId: targetNodeId,
      nodeTitle: targetTitle,
      track: targetTrack,
      source: 'ai_archive',
      summary: draft.logSummary,
      conclusion: draft.conclusion,
      rawInput,
    });
    setLogs((prev) => [
      {
        id: logId,
        ownerId: user.uid,
        nodeId: targetNodeId,
        nodeTitle: targetTitle,
        track: targetTrack,
        source: 'ai_archive',
        summary: draft.logSummary,
        conclusion: draft.conclusion,
        rawInput,
        createdAt: new Date(),
      },
      ...prev,
    ]);
    setSelectedNodeId(targetNodeId);
    setDrawerTab('detail');
    showToast(`已归档更新到「${targetTitle}」`);
  };

  const handleSaveDecision = async (input: {
    id?: string;
    nodeId: string;
    track: TrackId;
    topic: string;
    stance: DecisionStance;
    reasons: string;
    risks: string;
    reviewDate: string;
  }) => {
    if (!user) return;
    const id = await saveDecision(user.uid, input);
    if (input.id) {
      setDecisions((prev) =>
        prev.map((d) => (d.id === id ? { ...d, ...input, updatedAt: new Date() } : d)),
      );
    } else {
      setDecisions((prev) => [
        {
          id,
          ownerId: user.uid,
          ...input,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        ...prev,
      ]);
    }
    showToast('决策已保存');
  };

  const handleDeleteDecision = async (decisionId: string) => {
    if (!user) return;
    await removeDecision(user.uid, decisionId);
    setDecisions((prev) => prev.filter((d) => d.id !== decisionId));
    showToast('已删除决策');
  };

  const handleSaveProfile = async (
    updates: Partial<
      Pick<
        UserProfile,
        'displayName' | 'ageStage' | 'coreGoal' | 'existingAssets' | 'weeklyHours' | 'principles'
      >
    >,
  ) => {
    if (!user || !profile) return;
    await updateUserProfile(user.uid, updates);
    setProfile({ ...profile, ...updates, updatedAt: new Date() });
    showToast('个人底牌档案已更新');
  };

  // --- Gate 1: Auth loading ---
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-[#4B5563]">
          <Loader2 className="w-4 h-4 animate-spin" />
          正在准备破局图谱...
        </div>
      </div>
    );
  }

  // --- Gate 2: Clean sign-in landing ---
  if (!user) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
        <header className="px-6 md:px-10 py-5 border-b border-[#E5E7EB] bg-white flex items-center justify-between">
          <span className="text-lg font-semibold tracking-tight text-[#111827] whitespace-nowrap">
            破局图谱
          </span>
          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            {signingIn ? '登录中...' : 'Google 登录进入工作台'}
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center px-6 py-12">
          <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-5">
              <p className="text-xs text-[#6B7280]">个人整体规划图 · 不间断 AI 参谋室</p>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#111827] leading-tight text-balance">
                把你的底牌和多条战线连成一张活图谱，每次做了啥自动接续
              </h1>
              <p className="text-sm sm:text-base text-[#4B5563] leading-relaxed max-w-xl">
                专为多线并行推进者设计：连接你的已有资产（机械专业、一级建造师），统筹国内电商、副高职称评估、法考律师与股票投资，随时汇报进展自动归档，告别“做到哪一步忘了、换个对话又断片”。
              </p>
              <div className="pt-2 space-y-2.5">
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors disabled:opacity-60"
                >
                  {signingIn && <Loader2 className="w-4 h-4 animate-spin" />}
                  使用 Google 账号登录并启用云端保存
                </button>
                {authError && <p className="text-xs text-[#B91C1C]">{authError}</p>}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-4">
              <h2 className="text-sm font-semibold text-[#111827] pb-3 border-b border-[#F3F4F6]">
                登录后为你预置的五维结构
              </h2>
              <div className="space-y-3.5 text-xs">
                {Object.entries(TRACK_META).map(([key, meta]) => (
                  <div key={key} className="space-y-0.5">
                    <p className="font-medium text-[#111827]">
                      <span style={{ color: meta.accent }}>{meta.label}</span>
                      <span className="mx-1.5 text-[#D1D5DB]">·</span>
                      <span className="text-[#6B7280] font-normal">{meta.roleDefault}</span>
                    </p>
                    <p className="text-[#4B5563]">{meta.shortDesc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // --- Gate 3: Loading workspace or First-time starter seeding ---
  if (loadingData && !profile) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-[#4B5563]">
          <Loader2 className="w-4 h-4 animate-spin" />
          正在同步你的图谱数据...
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-[#E5E7EB] rounded-2xl p-8 space-y-5">
          <div className="space-y-2">
            <p className="text-xs text-[#6B7280]">首次初始化</p>
            <h1 className="text-2xl font-semibold text-[#111827]">生成你的专属破局图谱</h1>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              我已按你的实际情况准备好「已有底牌（机械 + 一建）+ 国内电商 + 副高职称评估 + 法考与工程法务 + 股票风控」五维初始节点和跨战线连线。之后所有内容都可以随时增删改。
            </p>
          </div>
          {loadError && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#B91C1C]">
              {loadError}
            </div>
          )}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={signOutUser}
              className="text-xs text-[#6B7280] hover:text-[#111827]"
            >
              切换账号
            </button>
            <button
              type="button"
              onClick={handleInitBlueprint}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors disabled:opacity-60"
            >
              {seeding && <Loader2 className="w-4 h-4 animate-spin" />}
              {seeding ? '正在生成图谱...' : '一键载入五维蓝图'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: ViewTab; label: string; icon: typeof Compass }> = [
    { id: 'relay', label: '今日接力', icon: Compass },
    { id: 'map', label: '全景图谱', icon: GitBranch },
    { id: 'list', label: '战线清单', icon: ListChecks },
    { id: 'decisions', label: '决策档案', icon: FileText },
  ];

  const viewTitle: Record<ViewTab, string> = {
    relay: '今日接力',
    map: '全景作战图谱',
    list: '战线清单',
    decisions: '关键决策档案',
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#F7F8FA]">
      {/* Mobile sidebar backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#111827]/30 md:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar (240px desktop) */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-[240px] bg-white border-r border-[#E5E7EB] flex flex-col justify-between shrink-0 transition-transform duration-200 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="flex flex-col overflow-y-auto">
          <div className="px-5 h-14 border-b border-[#E5E7EB] flex items-center justify-between shrink-0">
            <span className="text-[15px] font-semibold tracking-tight text-[#111827] whitespace-nowrap">
              破局图谱
            </span>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="md:hidden text-[#6B7280] p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="px-4 pt-4 pb-2 mt-2 border-t border-[#F3F4F6]">
            <p className="text-[11px] font-medium text-[#9CA3AF] px-2 mb-2">快捷定位战线</p>
            <div className="space-y-1">
              {Object.entries(TRACK_META).map(([key, meta]) => {
                const trackId = key as TrackId;
                const count = nodes.filter((n) => n.track === trackId).length;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setTrackFilter(trackId);
                      setView('map');
                      setMobileNavOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2 py-1.5 text-xs text-[#374151] hover:bg-[#F3F4F6] rounded-md transition-colors"
                  >
                    <span className="truncate">{meta.label}</span>
                    <span className="text-[11px] font-mono tabular-nums text-[#9CA3AF]">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-3 border-t border-[#E5E7EB] space-y-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowProfileModal(true);
              setMobileNavOpen(false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#374151] hover:bg-[#F3F4F6] rounded-lg transition-colors"
          >
            <UserCheck className="w-4 h-4 text-[#6B7280] shrink-0" />
            <span className="truncate">底牌档案 · {profile.displayName}</span>
          </button>
          <button
            type="button"
            onClick={signOutUser}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            退出登录
          </button>
        </div>
      </aside>

      {/* Right Main Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Bar (Clean single-line header) */}
        <header className="h-14 px-5 bg-white border-b border-[#E5E7EB] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden p-1.5 text-[#4B5563] hover:bg-[#F3F4F6] rounded-lg"
              aria-label="打开导航"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-sm font-semibold text-[#111827] whitespace-nowrap truncate">
              {viewTitle[view]}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            汇报进展 / 自动归档
          </button>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 overflow-hidden relative">
          {view === 'relay' && (
            <TodayRelayView
              profile={profile}
              nodes={nodes}
              logs={logs}
              onSelectNode={handleSelectNode}
              onOpenReportModal={() => setShowReportModal(true)}
              onSwitchToMap={() => {
                setTrackFilter('all');
                setView('map');
              }}
              onToggleFocus={handleToggleFocus}
            />
          )}

          {view === 'map' && (
            <StrategyMapCanvas
              nodes={nodes}
              edges={edges}
              selectedNodeId={selectedNodeId}
              trackFilter={trackFilter}
              onTrackFilterChange={setTrackFilter}
              onSelectNode={(id) => handleSelectNode(id, 'detail')}
              onMoveNode={handleMoveNode}
              onCreateNode={(init) => setCreateNodeConfig(init ?? {})}
              onCreateEdge={handleCreateEdge}
              onDeleteEdge={handleDeleteEdge}
            />
          )}

          {view === 'list' && (
            <TrackListView
              nodes={nodes}
              onSelectNode={handleSelectNode}
              onCreateNode={(init) => setCreateNodeConfig(init ?? {})}
            />
          )}

          {view === 'decisions' && (
            <DecisionsView
              decisions={decisions}
              nodes={nodes}
              onSaveDecision={handleSaveDecision}
              onDeleteDecision={handleDeleteDecision}
              onSelectNode={(id) => handleSelectNode(id, 'detail')}
            />
          )}

          {/* Node Detail & AI Drawer */}
          {selectedNode && (
            <NodeDrawer
              uid={user.uid}
              node={selectedNode}
              initialTab={drawerTab}
              profile={profile}
              allNodes={nodes}
              edges={edges}
              logs={logs}
              onClose={() => setSelectedNodeId(null)}
              onSaveNode={handleSaveNode}
              onDeleteNode={handleDeleteNode}
              onDeleteEdge={handleDeleteEdge}
              onAddManualLog={handleAddManualLog}
              onSelectNode={(id) => handleSelectNode(id, 'detail')}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {showReportModal && (
        <ReportUpdateModal
          profile={profile}
          nodes={nodes}
          onClose={() => setShowReportModal(false)}
          onConfirmArchive={handleConfirmArchive}
        />
      )}

      {showProfileModal && (
        <ProfileModal
          profile={profile}
          onClose={() => setShowProfileModal(false)}
          onSave={handleSaveProfile}
        />
      )}

      {createNodeConfig && (
        <CreateNodeModal
          initialTrack={createNodeConfig.track}
          initialX={createNodeConfig.x}
          initialY={createNodeConfig.y}
          onClose={() => setCreateNodeConfig(null)}
          onCreate={handleCreateNode}
        />
      )}

      {/* Subtle Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#111827] text-white text-xs font-medium rounded-lg shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}

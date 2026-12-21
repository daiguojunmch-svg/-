import type {
  ChatMessage,
  DailyBriefResult,
  MapNode,
  ParsedUpdateDraft,
  ProgressLog,
  UserProfile,
} from '../types';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `请求失败 (${resp.status})`);
  }
  return data as T;
}

export function requestParseUpdate(payload: {
  userInput: string;
  profile: UserProfile | null;
  nodes: MapNode[];
}): Promise<ParsedUpdateDraft> {
  return postJson<ParsedUpdateDraft>('/api/ai/parse-update', {
    userInput: payload.userInput,
    profile: payload.profile,
    nodes: payload.nodes.map((n) => ({
      id: n.id,
      title: n.title,
      track: n.track,
      status: n.status,
      progress: n.progress,
      summary: n.summary,
      blocker: n.blocker,
    })),
  });
}

export function requestNodeAdvice(payload: {
  message: string;
  node: MapNode;
  profile: UserProfile | null;
  allNodes: MapNode[];
  recentLogs: ProgressLog[];
  chatHistory: ChatMessage[];
  useSearch: boolean;
}): Promise<{
  reply: string;
  suggestions: string[];
  sources: Array<{ title: string; url: string }>;
}> {
  return postJson('/api/ai/advise', {
    message: payload.message,
    node: payload.node,
    profile: payload.profile,
    allNodes: payload.allNodes.map((n) => ({
      id: n.id,
      title: n.title,
      track: n.track,
      status: n.status,
      progress: n.progress,
    })),
    recentLogs: payload.recentLogs.slice(0, 6).map((l) => ({
      summary: l.summary,
      conclusion: l.conclusion,
    })),
    chatHistory: payload.chatHistory.slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
    })),
    useSearch: payload.useSearch,
  });
}

export function requestDailyBrief(payload: {
  profile: UserProfile | null;
  nodes: MapNode[];
  recentLogs: ProgressLog[];
}): Promise<DailyBriefResult> {
  return postJson<DailyBriefResult>('/api/ai/daily-brief', {
    profile: payload.profile,
    nodes: payload.nodes.map((n) => ({
      id: n.id,
      title: n.title,
      track: n.track,
      status: n.status,
      progress: n.progress,
      blocker: n.blocker,
      nextAction: n.nextAction,
      isFocus: n.isFocus,
    })),
    recentLogs: payload.recentLogs.slice(0, 8).map((l) => ({
      nodeTitle: l.nodeTitle,
      summary: l.summary,
    })),
  });
}

export function buildRelayPrompt(
  profile: UserProfile | null,
  node: MapNode,
  recentLogs: ProgressLog[],
): string {
  const logsBlock = recentLogs
    .slice(0, 5)
    .map((l, idx) => `${idx + 1}. ${l.summary}${l.conclusion ? `（结论：${l.conclusion}）` : ''}`)
    .join('\n');

  const todoBlock = node.todos
    .map((t) => `- [${t.done ? '已完成' : '待办'}] ${t.text}`)
    .join('\n');

  return `你现在接手我「破局图谱」里的一个推进节点，请直接从现有进展往后帮我想办法，不要重复科普基础概念。

【我的背景与底牌】
${profile?.ageStage || '42岁 · 务实破局阶段'}
核心目标：${profile?.coreGoal || '用AI提效赚钱与长期增值'}
已有底牌：${profile?.existingAssets || '机械工程背景 + 一级建造师证书'}
行事原则：${profile?.principles || '算投入产出比，抓主线不平均用力'}

【当前接力节点】
名称：${node.title}（${node.roleLabel}）
进度：${node.progress}%
当前结论：${node.summary || '暂无'}
卡点：${node.blocker || '暂无'}
下一步动作：${node.nextAction || '暂无'}

【待办清单】
${todoBlock || '暂无'}

【最近进展】
${logsBlock || '暂无'}

请你基于以上上下文，直接给我：1）现在最该先做的1件事；2）具体的执行办法或避坑提醒。`;
}

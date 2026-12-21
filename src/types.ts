export type TrackId = 'assets' | 'ecommerce' | 'title' | 'law' | 'stock';
export type NodeStatus = 'not_started' | 'in_progress' | 'blocked' | 'completed';
export type NodePriority = 'high' | 'medium' | 'low';
export type EdgeRelation = 'support' | 'cashflow' | 'leverage' | 'dependency';
export type DecisionStance = 'proceed' | 'hold' | 'drop';
export type LogSource = 'manual' | 'ai_archive' | 'ai_chat';
export type ViewTab = 'relay' | 'map' | 'list' | 'decisions';

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}

export interface UserProfile {
  ownerId: string;
  displayName: string;
  ageStage: string;
  coreGoal: string;
  existingAssets: string;
  weeklyHours: number;
  principles: string;
  seeded: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MapNode {
  id: string;
  ownerId: string;
  title: string;
  track: TrackId;
  roleLabel: string;
  status: NodeStatus;
  progress: number;
  summary: string;
  blocker: string;
  nextAction: string;
  todos: TodoItem[];
  x: number;
  y: number;
  priority: NodePriority;
  isFocus: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MapEdge {
  id: string;
  ownerId: string;
  fromId: string;
  toId: string;
  relation: EdgeRelation;
  label: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProgressLog {
  id: string;
  ownerId: string;
  nodeId: string;
  nodeTitle: string;
  track: TrackId;
  source: LogSource;
  summary: string;
  conclusion: string;
  rawInput: string;
  createdAt?: unknown;
}

export interface DecisionRecord {
  id: string;
  ownerId: string;
  nodeId: string;
  track: TrackId;
  topic: string;
  stance: DecisionStance;
  reasons: string;
  risks: string;
  reviewDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  nodeId: string;
  role: 'user' | 'assistant';
  text: string;
  suggestions: string[];
  sources: GroundingSource[];
  createdAt?: unknown;
}

export interface ParsedUpdateDraft {
  isNewNode: boolean;
  matchedNodeId: string;
  suggestedNewTrack: TrackId;
  suggestedNewTitle: string;
  suggestedRoleLabel: string;
  suggestedStatus: NodeStatus;
  suggestedProgress: number;
  logSummary: string;
  conclusion: string;
  blocker: string;
  nextAction: string;
  newTodos: string[];
  reasoning: string;
}

export interface DailyBriefResult {
  headline: string;
  focusAdvice: Array<{ nodeId: string; action: string; reason: string }>;
  synergyTip: string;
  watchout: string;
}

export const FIELD_LIMITS = {
  displayName: 80,
  ageStage: 80,
  coreGoal: 300,
  existingAssets: 600,
  principles: 600,
  nodeTitle: 60,
  roleLabel: 30,
  summary: 1000,
  blocker: 400,
  nextAction: 300,
  todoText: 200,
  maxTodos: 20,
  edgeLabel: 40,
  logSummary: 800,
  logConclusion: 500,
  logRawInput: 2000,
  decisionTopic: 120,
  decisionReasons: 1000,
  decisionRisks: 800,
  reviewDate: 20,
  chatText: 4000,
} as const;

export const TRACK_META: Record<
  TrackId,
  {
    label: string;
    roleDefault: string;
    shortDesc: string;
    accent: string;
    softBg: string;
    border: string;
  }
> = {
  assets: {
    label: '个人底牌',
    roleDefault: '已有护城河',
    shortDesc: '机械专业、一级建造师、成熟阅历',
    accent: '#111827',
    softBg: '#F3F4F6',
    border: '#D1D5DB',
  },
  ecommerce: {
    label: '国内电商',
    roleDefault: '现金流引擎',
    shortDesc: '选品测款、投流利润、AI提效',
    accent: '#0F766E',
    softBg: '#F0FDFA',
    border: '#99F6E4',
  },
  title: {
    label: '副高职称',
    roleDefault: '资质杠杆',
    shortDesc: '条件盘点、投入产出比决策',
    accent: '#B45309',
    softBg: '#FFFBEB',
    border: '#FDE68A',
  },
  law: {
    label: '法考律师',
    roleDefault: '长期壁垒',
    shortDesc: '在职备考、工程与商事法务跃迁',
    accent: '#4338CA',
    softBg: '#EEF2FF',
    border: '#C7D2FE',
  },
  stock: {
    label: '股票投资',
    roleDefault: '纪律增值',
    shortDesc: '产业研究、仓位风控、复盘体系',
    accent: '#334155',
    softBg: '#F8FAFC',
    border: '#CBD5E1',
  },
};

export const STATUS_META: Record<NodeStatus, { label: string; color: string }> = {
  not_started: { label: '未启动', color: '#6B7280' },
  in_progress: { label: '推进中', color: '#1D4ED8' },
  blocked: { label: '卡住待破局', color: '#B91C1C' },
  completed: { label: '已完成', color: '#0F766E' },
};

export const PRIORITY_META: Record<NodePriority, { label: string }> = {
  high: { label: '高优先' },
  medium: { label: '常规' },
  low: { label: '暂缓' },
};

export const RELATION_META: Record<EdgeRelation, { label: string; stroke: string; dash: string }> = {
  support: { label: '能力支撑', stroke: '#4B5563', dash: '' },
  cashflow: { label: '现金流供给', stroke: '#0F766E', dash: '6 4' },
  leverage: { label: '跨界叠加', stroke: '#4338CA', dash: '4 4' },
  dependency: { label: '前提依赖', stroke: '#B45309', dash: '2 3' },
};

export const STANCE_META: Record<DecisionStance, { label: string; color: string }> = {
  proceed: { label: '坚定推进', color: '#0F766E' },
  hold: { label: '继续评估', color: '#B45309' },
  drop: { label: '果断放弃', color: '#6B7280' },
};

export function formatTimeAgo(val: unknown): string {
  if (!val) return '刚刚';
  let ms = 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    ms = (val as { toMillis: () => number }).toMillis();
  } else if (val instanceof Date) {
    ms = val.getTime();
  } else if (typeof val === 'number') {
    ms = val;
  } else if (typeof val === 'string') {
    ms = Date.parse(val);
  }
  if (!ms || Number.isNaN(ms)) return '刚刚';
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  const diffDays = Math.floor(diffSec / 86400);
  if (diffDays < 30) return `${diffDays} 天前`;
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

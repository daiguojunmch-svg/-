import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  FIELD_LIMITS,
  type ChatMessage,
  type DecisionRecord,
  type DecisionStance,
  type EdgeRelation,
  type GroundingSource,
  type LogSource,
  type MapEdge,
  type MapNode,
  type NodePriority,
  type NodeStatus,
  type ProgressLog,
  type TodoItem,
  type TrackId,
  type UserProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  buildDefaultProfile,
  buildStarterDecisions,
  buildStarterEdges,
  buildStarterNodes,
} from './starterBlueprint';

function clampStr(value: string | undefined | null, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function sanitizeTodos(todos: TodoItem[]): TodoItem[] {
  return todos
    .slice(0, FIELD_LIMITS.maxTodos)
    .map((t) => ({
      id: clampStr(t.id || makeId('t'), 64),
      text: clampStr(t.text, FIELD_LIMITS.todoText),
      done: Boolean(t.done),
    }))
    .filter((t) => t.text.length > 0);
}

function sanitizeSources(sources: GroundingSource[]): GroundingSource[] {
  return sources
    .slice(0, 8)
    .filter((s) => s && typeof s.url === 'string' && s.url.startsWith('http'))
    .map((s) => ({
      title: clampStr(s.title || s.url, 200),
      url: clampStr(s.url, 600),
    }));
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export async function loadUserWorkspace(uid: string): Promise<{
  profile: UserProfile | null;
  nodes: MapNode[];
  edges: MapEdge[];
  logs: ProgressLog[];
  decisions: DecisionRecord[];
}> {
  const profilePath = `users/${uid}/meta/profile`;
  let profile: UserProfile | null = null;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'meta', 'profile'));
    if (snap.exists()) {
      profile = snap.data() as UserProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  if (!profile) {
    return { profile: null, nodes: [], edges: [], logs: [], decisions: [] };
  }

  const [nodesSnap, edgesSnap, logsSnap, decisionsSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, 'users', uid, 'nodes'),
        where('ownerId', '==', uid),
        limit(60),
      ),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/nodes`)),
    getDocs(
      query(
        collection(db, 'users', uid, 'edges'),
        where('ownerId', '==', uid),
        limit(80),
      ),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/edges`)),
    getDocs(
      query(
        collection(db, 'users', uid, 'logs'),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/logs`)),
    getDocs(
      query(
        collection(db, 'users', uid, 'decisions'),
        where('ownerId', '==', uid),
        orderBy('updatedAt', 'desc'),
        limit(40),
      ),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/decisions`)),
  ]);

  return {
    profile,
    nodes: nodesSnap.docs.map((d) => ({ ...(d.data() as Omit<MapNode, 'id'>), id: d.id })),
    edges: edgesSnap.docs.map((d) => ({ ...(d.data() as Omit<MapEdge, 'id'>), id: d.id })),
    logs: logsSnap.docs.map((d) => ({ ...(d.data() as Omit<ProgressLog, 'id'>), id: d.id })),
    decisions: decisionsSnap.docs.map((d) => ({ ...(d.data() as Omit<DecisionRecord, 'id'>), id: d.id })),
  };
}

export async function initializeStarterWorkspace(uid: string, displayName: string): Promise<void> {
  const path = `users/${uid}/meta/profile`;
  try {
    const batch = writeBatch(db);
    const profile = buildDefaultProfile(uid, displayName);
    batch.set(doc(db, 'users', uid, 'meta', 'profile'), {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const node of buildStarterNodes(uid)) {
      const { id, ...rest } = node;
      batch.set(doc(db, 'users', uid, 'nodes', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const edge of buildStarterEdges(uid)) {
      const { id, ...rest } = edge;
      batch.set(doc(db, 'users', uid, 'edges', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const dec of buildStarterDecisions(uid)) {
      const { id, ...rest } = dec;
      batch.set(doc(db, 'users', uid, 'decisions', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'users', uid, 'logs', 'log-init-1'), {
      ownerId: uid,
      nodeId: 'node-assets-core',
      nodeTitle: '已有底牌：机械 + 一建',
      track: 'assets',
      source: 'manual',
      summary: '建立个人五维破局图谱：连接已有底牌与国内电商、副高评估、法考律师、股票投资四条战线。',
      conclusion: '核心思路不是四线平均用力，而是守住电商现金流，评估副高ROI，长期打通“工程+法务”复合壁垒。',
      rawInput: '初始化个人整体规划蓝图',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'ageStage' | 'coreGoal' | 'existingAssets' | 'weeklyHours' | 'principles'>>,
): Promise<void> {
  const path = `users/${uid}/meta/profile`;
  try {
    await updateDoc(doc(db, 'users', uid, 'meta', 'profile'), {
      ...(updates.displayName !== undefined ? { displayName: clampStr(updates.displayName, FIELD_LIMITS.displayName) || '破局者' } : {}),
      ...(updates.ageStage !== undefined ? { ageStage: clampStr(updates.ageStage, FIELD_LIMITS.ageStage) || '42岁阶段' } : {}),
      ...(updates.coreGoal !== undefined ? { coreGoal: clampStr(updates.coreGoal, FIELD_LIMITS.coreGoal) || '持续增长现金流' } : {}),
      ...(updates.existingAssets !== undefined ? { existingAssets: clampStr(updates.existingAssets, FIELD_LIMITS.existingAssets) || '待补充' } : {}),
      ...(updates.weeklyHours !== undefined ? { weeklyHours: clampNum(updates.weeklyHours, 1, 120) } : {}),
      ...(updates.principles !== undefined ? { principles: clampStr(updates.principles, FIELD_LIMITS.principles) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createMapNode(
  uid: string,
  input: {
    id?: string;
    title: string;
    track: TrackId;
    roleLabel: string;
    status?: NodeStatus;
    progress?: number;
    summary?: string;
    blocker?: string;
    nextAction?: string;
    todos?: TodoItem[];
    x: number;
    y: number;
    priority?: NodePriority;
    isFocus?: boolean;
  },
): Promise<string> {
  const id = input.id && /^[a-zA-Z0-9_\-]+$/.test(input.id) ? input.id : makeId('node');
  const path = `users/${uid}/nodes/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'nodes', id), {
      ownerId: uid,
      title: clampStr(input.title, FIELD_LIMITS.nodeTitle) || '未命名节点',
      track: input.track,
      roleLabel: clampStr(input.roleLabel, FIELD_LIMITS.roleLabel) || '推进节点',
      status: input.status ?? 'not_started',
      progress: clampNum(input.progress ?? 0, 0, 100),
      summary: clampStr(input.summary, FIELD_LIMITS.summary),
      blocker: clampStr(input.blocker, FIELD_LIMITS.blocker),
      nextAction: clampStr(input.nextAction, FIELD_LIMITS.nextAction),
      todos: sanitizeTodos(input.todos ?? []),
      x: clampNum(input.x, -2000, 4000),
      y: clampNum(input.y, -2000, 4000),
      priority: input.priority ?? 'medium',
      isFocus: Boolean(input.isFocus),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateNodePosition(uid: string, nodeId: string, x: number, y: number): Promise<void> {
  const path = `users/${uid}/nodes/${nodeId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'nodes', nodeId), {
      x: clampNum(x, -2000, 4000),
      y: clampNum(y, -2000, 4000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateNodeContent(
  uid: string,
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
): Promise<void> {
  const path = `users/${uid}/nodes/${nodeId}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.title !== undefined) clean.title = clampStr(patch.title, FIELD_LIMITS.nodeTitle) || '未命名节点';
  if (patch.track !== undefined) clean.track = patch.track;
  if (patch.roleLabel !== undefined) clean.roleLabel = clampStr(patch.roleLabel, FIELD_LIMITS.roleLabel) || '推进节点';
  if (patch.status !== undefined) clean.status = patch.status;
  if (patch.progress !== undefined) clean.progress = clampNum(patch.progress, 0, 100);
  if (patch.summary !== undefined) clean.summary = clampStr(patch.summary, FIELD_LIMITS.summary);
  if (patch.blocker !== undefined) clean.blocker = clampStr(patch.blocker, FIELD_LIMITS.blocker);
  if (patch.nextAction !== undefined) clean.nextAction = clampStr(patch.nextAction, FIELD_LIMITS.nextAction);
  if (patch.todos !== undefined) clean.todos = sanitizeTodos(patch.todos);
  if (patch.priority !== undefined) clean.priority = patch.priority;
  if (patch.isFocus !== undefined) clean.isFocus = Boolean(patch.isFocus);

  try {
    await updateDoc(doc(db, 'users', uid, 'nodes', nodeId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMapNode(uid: string, nodeId: string, relatedEdgeIds: string[]): Promise<void> {
  const path = `users/${uid}/nodes/${nodeId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'nodes', nodeId));
    for (const eid of relatedEdgeIds) {
      batch.delete(doc(db, 'users', uid, 'edges', eid));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createMapEdge(
  uid: string,
  input: { fromId: string; toId: string; relation: EdgeRelation; label: string },
): Promise<string> {
  const id = makeId('edge');
  const path = `users/${uid}/edges/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'edges', id), {
      ownerId: uid,
      fromId: input.fromId,
      toId: input.toId,
      relation: input.relation,
      label: clampStr(input.label, FIELD_LIMITS.edgeLabel),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteMapEdge(uid: string, edgeId: string): Promise<void> {
  const path = `users/${uid}/edges/${edgeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'edges', edgeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addProgressLog(
  uid: string,
  input: {
    nodeId: string;
    nodeTitle: string;
    track: TrackId;
    source: LogSource;
    summary: string;
    conclusion?: string;
    rawInput?: string;
  },
): Promise<string> {
  const id = makeId('log');
  const path = `users/${uid}/logs/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'logs', id), {
      ownerId: uid,
      nodeId: input.nodeId,
      nodeTitle: clampStr(input.nodeTitle, FIELD_LIMITS.nodeTitle) || '未命名节点',
      track: input.track,
      source: input.source,
      summary: clampStr(input.summary, FIELD_LIMITS.logSummary) || '记录一次推进',
      conclusion: clampStr(input.conclusion, FIELD_LIMITS.logConclusion),
      rawInput: clampStr(input.rawInput, FIELD_LIMITS.logRawInput),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveDecision(
  uid: string,
  input: {
    id?: string;
    nodeId: string;
    track: TrackId;
    topic: string;
    stance: DecisionStance;
    reasons: string;
    risks: string;
    reviewDate: string;
  },
): Promise<string> {
  const isEdit = Boolean(input.id);
  const id = input.id || makeId('dec');
  const path = `users/${uid}/decisions/${id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'users', uid, 'decisions', id), {
        nodeId: clampStr(input.nodeId, 128),
        track: input.track,
        topic: clampStr(input.topic, FIELD_LIMITS.decisionTopic) || '待定决策',
        stance: input.stance,
        reasons: clampStr(input.reasons, FIELD_LIMITS.decisionReasons),
        risks: clampStr(input.risks, FIELD_LIMITS.decisionRisks),
        reviewDate: clampStr(input.reviewDate, FIELD_LIMITS.reviewDate),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'decisions', id), {
        ownerId: uid,
        nodeId: clampStr(input.nodeId, 128),
        track: input.track,
        topic: clampStr(input.topic, FIELD_LIMITS.decisionTopic) || '待定决策',
        stance: input.stance,
        reasons: clampStr(input.reasons, FIELD_LIMITS.decisionReasons),
        risks: clampStr(input.risks, FIELD_LIMITS.decisionRisks),
        reviewDate: clampStr(input.reviewDate, FIELD_LIMITS.reviewDate),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeDecision(uid: string, decisionId: string): Promise<void> {
  const path = `users/${uid}/decisions/${decisionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'decisions', decisionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadNodeChats(uid: string, nodeId: string): Promise<ChatMessage[]> {
  const path = `users/${uid}/chats`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'chats'),
        where('ownerId', '==', uid),
        where('nodeId', '==', nodeId),
        orderBy('createdAt', 'asc'),
        limit(40),
      ),
    );
    return snap.docs.map((d) => ({ ...(d.data() as Omit<ChatMessage, 'id'>), id: d.id }));
  } catch (err) {
    // Fallback without orderBy if composite index is still building in Firestore
    try {
      const snap = await getDocs(
        query(
          collection(db, 'users', uid, 'chats'),
          where('ownerId', '==', uid),
          where('nodeId', '==', nodeId),
          limit(40),
        ),
      );
      return snap.docs
        .map((d) => ({ ...(d.data() as Omit<ChatMessage, 'id'>), id: d.id }))
        .sort((a, b) => {
          const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          return am - bm;
        });
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

export async function appendChatMessage(
  uid: string,
  input: {
    nodeId: string;
    role: 'user' | 'assistant';
    text: string;
    suggestions?: string[];
    sources?: GroundingSource[];
  },
): Promise<string> {
  const id = makeId('msg');
  const path = `users/${uid}/chats/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chats', id), {
      ownerId: uid,
      nodeId: input.nodeId,
      role: input.role,
      text: clampStr(input.text, FIELD_LIMITS.chatText) || '...',
      suggestions: (input.suggestions ?? []).slice(0, 8).map((s) => clampStr(s, 220)).filter(Boolean),
      sources: sanitizeSources(input.sources ?? []),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

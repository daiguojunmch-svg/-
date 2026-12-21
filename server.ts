import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL_ID = 'gemini-helium';

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return { status: 403, message: 'AI 服务密钥无效或无权限，请在 Settings > Secrets 面板检查配置。' };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return { status: 429, message: '当前 AI 请求频率已达上限，请稍后再试。' };
  }
  return { status: 500, message: `AI 服务暂时不可用：${raw.slice(0, 180)}` };
}

function buildProfileContext(profile: Record<string, unknown> | undefined): string {
  if (!profile) {
    return '用户是一位42岁男性，机械专业背景，持有一级建造师证书，目标是通过AI提效赚钱与长期增值，正在并行推进国内电商、副高职称评估、法考/律师转型、股票投资。';
  }
  return [
    `阶段定位：${String(profile.ageStage || '42岁 · 务实破局阶段')}`,
    `核心目标：${String(profile.coreGoal || '用AI赚钱，提升现金流与长期护城河')}`,
    `已有底牌：${String(profile.existingAssets || '机械工程专业 + 一级建造师证书')}`,
    `每周可投入精力：约 ${Number(profile.weeklyHours || 20)} 小时`,
    `行事原则：${String(profile.principles || '算投入产出比，抓主线不平均用力，绝不赌身家')}`,
  ].join('\n');
}

function parseSuggestionsBlock(rawText: string): { cleanReply: string; suggestions: string[] } {
  const marker = '<<<ACTION_ITEMS>>>';
  const idx = rawText.indexOf(marker);
  if (idx === -1) {
    return { cleanReply: rawText.trim(), suggestions: [] };
  }
  const cleanReply = rawText.slice(0, idx).trim();
  const tail = rawText.slice(idx + marker.length).trim();
  const suggestions = tail
    .split('\n')
    .map((line) => line.replace(/^[\-\*\d\.、\s\[\]xX]+/, '').trim())
    .filter((line) => line.length >= 2 && line.length <= 160)
    .slice(0, 5);
  return { cleanReply, suggestions };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // 1. Auto-parse user's casual report / pasted AI chat into structured map update preview
  app.post('/api/ai/parse-update', async (req, res) => {
    try {
      const { userInput, profile, nodes } = req.body ?? {};
      const text = typeof userInput === 'string' ? userInput.trim() : '';
      if (!text) {
        res.status(400).json({ error: '请输入你刚做的事情或粘贴对话内容。' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: '未检测到 GEMINI_API_KEY，请在 Settings > Secrets 中配置后再试。' });
        return;
      }

      const nodeList = Array.isArray(nodes)
        ? nodes.slice(0, 40).map((n: Record<string, unknown>) => ({
            id: String(n.id || ''),
            title: String(n.title || ''),
            track: String(n.track || ''),
            status: String(n.status || ''),
            progress: Number(n.progress || 0),
            summary: String(n.summary || '').slice(0, 200),
            blocker: String(n.blocker || '').slice(0, 120),
          }))
        : [];

      const systemInstruction = `你是用户的私人战略参谋与图谱归档助手。你的任务是把用户随手输入的进展汇报、思考碎碎念或粘贴的外部AI聊天记录，精准归类到他现有的个人规划图谱节点中，并提取可以直接更新到节点里的结构化字段。

用户背景：
${buildProfileContext(profile)}

规则：
1. 尽量匹配最相关的已有节点（填写 matchedNodeId）；只有当内容完全属于新开辟的子课题时，才将 isNewNode 设为 true 并给出 suggestedNewTrack 与 suggestedNewTitle。
2. 语气冷静务实、一针见血、不说空话。
3. progress 给出合理的更新后进度（0~100），若原输入没有明确推进，保持与原节点相近或略微上调。
4. summary 写“本次发生了什么/最新状态”（100字以内），conclusion 写“沉淀下来的关键判断或结论”（100字以内，无则空字符串）。
5. blocker 只写真实卡点（无卡点填 ""）。
6. nextAction 只写一个最具体、本周就能干的下一步动作。
7. newTodos 最多提取 3 条可执行待办，没有则返回空数组。`;

      const prompt = `现有图谱节点列表：\n${JSON.stringify(nodeList, null, 2)}\n\n用户本次输入：\n"""\n${text.slice(0, 5000)}\n"""`;

      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        input: prompt,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              isNewNode: { type: 'boolean' },
              matchedNodeId: { type: 'string' },
              suggestedNewTrack: {
                type: 'string',
                enum: ['assets', 'ecommerce', 'title', 'law', 'stock'],
              },
              suggestedNewTitle: { type: 'string' },
              suggestedRoleLabel: { type: 'string' },
              suggestedStatus: {
                type: 'string',
                enum: ['not_started', 'in_progress', 'blocked', 'completed'],
              },
              suggestedProgress: { type: 'number' },
              logSummary: { type: 'string' },
              conclusion: { type: 'string' },
              blocker: { type: 'string' },
              nextAction: { type: 'string' },
              newTodos: {
                type: 'array',
                items: { type: 'string' },
              },
              reasoning: { type: 'string' },
            },
            required: [
              'isNewNode',
              'matchedNodeId',
              'suggestedNewTrack',
              'suggestedNewTitle',
              'suggestedRoleLabel',
              'suggestedStatus',
              'suggestedProgress',
              'logSummary',
              'conclusion',
              'blocker',
              'nextAction',
              'newTodos',
              'reasoning',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'AI 未返回有效解析结果，请重试。' });
        return;
      }

      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      const mapped = formatApiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 2. Node-scoped AI strategist chat (optionally grounded with Google Search for fresh policies/rules)
  app.post('/api/ai/advise', async (req, res) => {
    try {
      const { message, node, profile, allNodes, recentLogs, chatHistory, useSearch } = req.body ?? {};
      const userMsg = typeof message === 'string' ? message.trim() : '';
      if (!userMsg) {
        res.status(400).json({ error: '请输入你的问题或卡点。' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: '未检测到 GEMINI_API_KEY，请在 Settings > Secrets 中配置后再试。' });
        return;
      }

      const historyText = Array.isArray(chatHistory)
        ? chatHistory
            .slice(-10)
            .map((m: Record<string, unknown>) => `${m.role === 'user' ? '用户' : '军师'}：${String(m.text || '').slice(0, 800)}`)
            .join('\n')
        : '';

      const logsText = Array.isArray(recentLogs)
        ? recentLogs
            .slice(0, 6)
            .map((l: Record<string, unknown>) => `- ${String(l.summary || '')}${l.conclusion ? `（结论：${String(l.conclusion)}）` : ''}`)
            .join('\n')
        : '';

      const overviewText = Array.isArray(allNodes)
        ? allNodes
            .slice(0, 20)
            .map((n: Record<string, unknown>) => `- [${String(n.track)}] ${String(n.title)}：${String(n.status)} (${Number(n.progress || 0)}%)`)
            .join('\n')
        : '';

      const systemInstruction = `你是一位冷静、犀利、极度务实的个人商业与职业破局军师，长期陪跑这位42岁的用户。
你必须始终记住他的真实处境，给出“算清投入产出比、可执行到本周、能跨战线借力”的方案，绝不灌鸡汤、不讲宏大空话。

【用户底牌与全局原则】
${buildProfileContext(profile)}

【当前聚焦节点】
标题：${String(node?.title || '全局规划')}
所属战线：${String(node?.track || 'assets')} / 定位：${String(node?.roleLabel || '')}
状态：${String(node?.status || 'in_progress')} / 进度：${Number(node?.progress || 0)}%
已有结论：${String(node?.summary || '暂无')}
当前卡点：${String(node?.blocker || '暂无')}
当前下一步：${String(node?.nextAction || '暂无')}

【本节点最近进展日志】
${logsText || '暂无日志'}

【全局其他战线概览（用来发现跨界联动机会）】
${overviewText || '暂无'}

输出要求：
1. 直接给结论和具体破局办法，控制在 250~550 字以内，条理清晰。
2. 适时提醒“精力分配”和“跨界优势”（如：机械+一建+副高+法考在工程法务领域的组合壁垒，电商现金流与股票风险隔离）。
3. 涉及投资/炒股时只谈体系、风控、纪律和研究方法，绝不推荐具体个股买卖点。
4. 在回答末尾，务必另起一行输出分隔符 <<<ACTION_ITEMS>>>，然后列出 2~3 条可直接加入本节点待办的具体短行动项（每行一条，每条 30 字以内，不要多余解释）。`;

      const input = historyText
        ? `【此前对话上下文】\n${historyText}\n\n【用户最新提问】\n${userMsg}`
        : userMsg;

      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        input,
        system_instruction: systemInstruction,
        store: false,
        ...(useSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
      });

      const rawText = interaction.output_text || '';
      const { cleanReply, suggestions } = parseSuggestionsBlock(rawText);

      // Extract grounded search citations when available
      const sourcesMap = new Map<string, { title: string; url: string }>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && !sourcesMap.has(ann.url)) {
                  sourcesMap.set(ann.url, {
                    title: (ann.title || ann.url).slice(0, 180),
                    url: ann.url.slice(0, 580),
                  });
                }
              }
            }
          }
        }
      }

      res.json({
        reply: cleanReply || '暂时没能生成建议，请换个更具体的问法再试。',
        suggestions,
        sources: Array.from(sourcesMap.values()).slice(0, 6),
      });
    } catch (err) {
      const mapped = formatApiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 3. Generate pragmatic daily relay brief (prevent context loss & scatter)
  app.post('/api/ai/daily-brief', async (req, res) => {
    try {
      const { profile, nodes, recentLogs } = req.body ?? {};
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: '未检测到 GEMINI_API_KEY，请在 Settings > Secrets 中配置后再试。' });
        return;
      }

      const compactNodes = Array.isArray(nodes)
        ? nodes.slice(0, 30).map((n: Record<string, unknown>) => ({
            id: String(n.id || ''),
            title: String(n.title || ''),
            track: String(n.track || ''),
            status: String(n.status || ''),
            progress: Number(n.progress || 0),
            blocker: String(n.blocker || '').slice(0, 100),
            nextAction: String(n.nextAction || '').slice(0, 100),
            isFocus: Boolean(n.isFocus),
          }))
        : [];

      const compactLogs = Array.isArray(recentLogs)
        ? recentLogs.slice(0, 8).map((l: Record<string, unknown>) => ({
            nodeTitle: String(l.nodeTitle || ''),
            summary: String(l.summary || '').slice(0, 120),
          }))
        : [];

      const systemInstruction = `你是用户的私人战略参谋。根据他当前的全局图谱状态和最近进展，帮他做一次防散焦、防断片的“今日接力简报”。

用户底牌：
${buildProfileContext(profile)}

规则：
- headline: 一句话点破当前全局重心（35字以内，务实有判断力）。
- focusAdvice: 针对他多线并行的提醒，最多 3 条，告诉他今天只抓哪几件事以及为什么先放一放另一些事。
- synergyTip: 1 条把“机械/一建/副高/电商/法考/炒股”串起来借力的具体启发（80字以内）。
- watchout: 1 条当前最容易踩坑或精力分散的风险提醒（60字以内）。`;

      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        input: `当前图谱节点：\n${JSON.stringify(compactNodes, null, 2)}\n\n最近进展：\n${JSON.stringify(compactLogs, null, 2)}`,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              focusAdvice: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    nodeId: { type: 'string' },
                    action: { type: 'string' },
                    reason: { type: 'string' },
                  },
                  required: ['nodeId', 'action', 'reason'],
                },
              },
              synergyTip: { type: 'string' },
              watchout: { type: 'string' },
            },
            required: ['headline', 'focusAdvice', 'synergyTip', 'watchout'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: '简报生成失败，请重试。' });
        return;
      }
      res.json(JSON.parse(raw));
    } catch (err) {
      const mapped = formatApiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

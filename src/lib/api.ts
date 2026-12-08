import { computeSummary, createMockSeedData, type MockStoreData } from '../mocks/seedData';
import type {
  CandidateResume,
  InterviewInvitation,
  InterviewQuestion,
  InterviewSession,
  JDVersionSnapshot,
  JobDescription,
  PortalSummary,
  QuestionAnswerRecord,
  QuestionGroup,
  QuestionSourceType,
  ResumeBatch,
  SessionQuestionPlan,
  SessionQuestionPlanItem,
  SuspiciousHint,
  TranscriptStatus,
} from '../types/interview';

export interface BootstrapResponse {
  summary: PortalSummary;
  jds: JobDescription[];
  batches: ResumeBatch[];
  candidates: CandidateResume[];
  invitations: InterviewInvitation[];
  sessions: InterviewSession[];
}

export interface PublicPlanQuestion {
  id: string;
  order: number;
  category: string;
  prompt: string;
  suggestedDurationSec: number;
  sourceType: QuestionSourceType;
  groupId?: string;
  groupTitle?: string;
  groupOrder?: number;
  groupSize?: number;
}

const STORAGE_KEY = 'ai_interview_mock_store_v3';
let memoryStore: MockStoreData | null = null;

function delay(ms = 140): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36).slice(-4);
  return `${prefix}-${ts}${rand}`;
}

function makeToken(): string {
  const partA = Math.random().toString(36).slice(2, 12);
  const partB = Math.random().toString(36).slice(2, 12);
  return `iv_${partA}${partB}`;
}

function makePlanId(): string {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `QP-${ymd}-${suffix}`;
}

function nextVersionString(current: string): string {
  const match = /^v(\d+)\.(\d+)$/.exec(current.trim());
  if (!match) return 'v1.1';
  const major = Number(match[1]);
  const minor = Number(match[2]) + 1;
  return `v${major}.${minor}`;
}

function cloneData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function shuffleArray<T>(input: T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function loadStore(): MockStoreData {
  if (memoryStore) {
    return memoryStore;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockStoreData;
      if (parsed && Array.isArray(parsed.jds) && Array.isArray(parsed.candidates)) {
        memoryStore = parsed;
        return memoryStore;
      }
    }
  } catch {
    // Ignore storage read errors and fall back to seed data
  }
  memoryStore = createMockSeedData();
  saveStore(memoryStore);
  return memoryStore;
}

function saveStore(data: MockStoreData): void {
  memoryStore = data;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Quota exceeded or private browsing — keep working in memory
  }
}

function base64ToBlobUrl(base64Data: string, mimeType: string): string | undefined {
  try {
    const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim();
    const binary = window.atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: cleanMime });
    return URL.createObjectURL(blob);
  } catch {
    return undefined;
  }
}

function normalizeQuestionList(rawList: unknown): InterviewQuestion[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter(
      (q): q is Record<string, unknown> =>
        Boolean(
          q &&
            typeof (q as Record<string, unknown>).prompt === 'string' &&
            String((q as Record<string, unknown>).prompt).trim()
        )
    )
    .map((q, idx) => ({
      id: String(q.id || makeId('q')),
      order: idx + 1,
      category: (q.category as InterviewQuestion['category']) || '专业能力',
      prompt: String(q.prompt).trim(),
      evaluationPoints: String(q.evaluationPoints || '').trim(),
      suggestedDurationSec: Math.max(30, Math.min(300, Number(q.suggestedDurationSec) || 90)),
    }));
}

function normalizeQuestionGroups(rawGroups: unknown): QuestionGroup[] {
  if (!Array.isArray(rawGroups)) return [];
  return rawGroups
    .map((g, gIdx) => {
      const grp = g as Record<string, unknown>;
      const qs = normalizeQuestionList(grp?.questions);
      if (qs.length === 0) return null;
      return {
        id: String(grp.id || makeId('grp')),
        title: String(grp.title || `有序题组 ${gIdx + 1}`).trim(),
        description: grp.description ? String(grp.description).trim() : undefined,
        questions: qs,
      } as QuestionGroup;
    })
    .filter((g): g is QuestionGroup => Boolean(g));
}

function extractResumeFields(fileName: string, rawText: string) {
  const clean = rawText.trim();
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const emailMatch = clean.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = clean.match(/1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}/);
  const yearsMatch = clean.match(/(\d+(?:\.\d+)?)\s*年(?:以上)?(?:相关|前端|后端|产品|研发|工作)?经验/);
  const eduMatch = clean.match(/(博士|硕士|本科|大专)[^\n，。；]{0,20}/);

  const nameFromFile = baseName.split(/[_\-\s]/)[0] || '未知候选人';
  const nameFromText = clean.match(/(?:姓名[:：]\s*)([\u4e00-\u9fa5A-Za-z]{2,12})/)?.[1];
  const name = nameFromText || nameFromFile;

  const roleFromText =
    clean.match(/(?:当前职位|岗位|现任职于|职位)[:：]?\s*([^\n，。；]{2,28})/)?.[1] ||
    (baseName.split(/[_\-]/)[1] ? baseName.split(/[_\-]/)[1] : '待核实岗位');

  return {
    name,
    email: emailMatch ? emailMatch[0] : '',
    phone: phoneMatch ? phoneMatch[0] : '',
    yearsOfExperience: yearsMatch ? `${yearsMatch[1]}年` : '待核实',
    currentRole: roleFromText.trim(),
    education: eduMatch ? eduMatch[0].trim() : '待核实',
  };
}

function findJdSnapshot(jd: JobDescription, version: string): JDVersionSnapshot {
  const found = jd.versions.find((v) => v.version === version);
  if (found) {
    return {
      ...found,
      questionGroups: found.questionGroups || [],
    };
  }
  return {
    version: jd.currentVersion,
    createdAt: jd.updatedAt,
    title: jd.title,
    department: jd.department,
    level: jd.level,
    responsibilities: jd.responsibilities,
    requirements: jd.requirements,
    keyDimensions: jd.keyDimensions,
    questions: jd.questions,
    questionGroups: jd.questionGroups || [],
  };
}

/**
 * Generates a persisted per-session question plan from the JD snapshot's available pool.
 * Invariants guaranteed:
 * 1. Ordered dependent question groups are ALWAYS drawn as an atomic whole unit.
 * 2. Questions within a drawn group ALWAYS keep their exact HR-configured order (1..K, never reversed).
 * 3. Standalone questions are drawn randomly and may be arranged flexibly.
 * Note: Specific default draw counts/quotas remain pending product confirmation in AIIV-01.
 */
function generateSessionQuestionPlan(
  jd: JobDescription,
  snapshot: JDVersionSnapshot,
  inv: InterviewInvitation,
  sessionId: string
): SessionQuestionPlan {
  const availableStandalone = snapshot.questions || [];
  const availableGroups = (snapshot.questionGroups || []).filter((g) => g.questions.length > 0);

  // Randomly pick 1 complete ordered group when groups are configured
  const shuffledGroups = shuffleArray(availableGroups);
  const drawnGroups = shuffledGroups.slice(0, availableGroups.length > 0 ? 1 : 0);

  // Randomly pick standalone subset (if >=3 standalone questions exist, pick 2 to visibly show subset drawing)
  const shuffledStandalone = shuffleArray(availableStandalone);
  const targetStandaloneCount =
    availableStandalone.length >= 3
      ? 2
      : availableStandalone.length;
  const drawnStandalone = shuffledStandalone.slice(0, targetStandaloneCount);

  // Build atomic units: each standalone question is a 1-item unit; each ordered group is a contiguous K-item unit
  type PlanUnit =
    | { kind: 'standalone'; q: InterviewQuestion }
    | { kind: 'group'; grp: QuestionGroup };

  const units: PlanUnit[] = [
    ...drawnStandalone.map((q) => ({ kind: 'standalone' as const, q })),
    ...drawnGroups.map((grp) => ({ kind: 'group' as const, grp })),
  ];

  const orderedUnits = shuffleArray(units);
  const items: SessionQuestionPlanItem[] = [];
  let seq = 1;

  for (const unit of orderedUnits) {
    if (unit.kind === 'standalone') {
      items.push({
        sequence: seq++,
        questionId: unit.q.id,
        sourceType: 'standalone',
        category: unit.q.category,
        prompt: unit.q.prompt,
        evaluationPoints: unit.q.evaluationPoints,
        suggestedDurationSec: unit.q.suggestedDurationSec,
      });
    } else {
      // Strictly preserve HR-configured intra-group order (1..K)
      const sortedGroupQuestions = [...unit.grp.questions].sort((a, b) => a.order - b.order);
      const groupSize = sortedGroupQuestions.length;
      sortedGroupQuestions.forEach((gq, idx) => {
        items.push({
          sequence: seq++,
          questionId: gq.id,
          sourceType: 'ordered_group',
          category: gq.category,
          prompt: gq.prompt,
          evaluationPoints: gq.evaluationPoints,
          suggestedDurationSec: gq.suggestedDurationSec,
          groupId: unit.grp.id,
          groupTitle: unit.grp.title,
          groupOrder: idx + 1,
          groupSize,
        });
      });
    }
  }

  return {
    planId: makePlanId(),
    jdId: jd.id,
    jdCode: jd.code,
    jdTitle: jd.title,
    jdVersion: snapshot.version,
    candidateId: inv.candidateId,
    candidateName: inv.candidateName,
    sessionId,
    invitationId: inv.id,
    generatedAt: new Date().toISOString(),
    poolStandaloneCount: availableStandalone.length,
    poolGroupCount: availableGroups.length,
    drawnStandaloneCount: drawnStandalone.length,
    drawnGroupCount: drawnGroups.length,
    reconnectRestoredCount: 0,
    items,
  };
}

function toPublicPlanQuestions(plan: SessionQuestionPlan): PublicPlanQuestion[] {
  return plan.items.map((item) => ({
    id: item.questionId,
    order: item.sequence,
    category: item.category,
    prompt: item.prompt,
    suggestedDurationSec: item.suggestedDurationSec,
    sourceType: item.sourceType,
    groupId: item.groupId,
    groupTitle: item.groupTitle,
    groupOrder: item.groupOrder,
    groupSize: item.groupSize,
  }));
}

function syncInvitationExpiration(inv: InterviewInvitation): InterviewInvitation {
  if (
    (inv.status === 'pending' || inv.status === 'in_progress' || inv.status === 'interrupted') &&
    new Date(inv.expiresAt).getTime() <= Date.now()
  ) {
    inv.status = 'expired';
  }
  return inv;
}

function mockScreenResume(snapshot: JDVersionSnapshot, cand: CandidateResume) {
  const text = `${cand.rawText} ${cand.currentRole}`.toLowerCase();
  const jdText = `${snapshot.title} ${snapshot.requirements} ${snapshot.responsibilities} ${snapshot.keyDimensions.join(' ')}`.toLowerCase();

  const yearsNum = parseFloat(cand.yearsOfExperience) || 0;
  const keywordPool = [
    'react',
    'typescript',
    'vite',
    'tailwind',
    'webrtc',
    'mediarecorder',
    'web audio',
    'saas',
    'b端',
    '管理后台',
    'ai',
    '语音',
    'asr',
    'poc',
    '人机协同',
    'go',
    '分布式',
    'redis',
    'kafka',
    '高并发',
    '音视频',
    'figma',
    '设计系统',
  ];

  const relevantKeywords = keywordPool.filter((kw) => jdText.includes(kw));
  const matchedKeywords = relevantKeywords.filter((kw) => text.includes(kw));

  const sentences = cand.rawText
    .split(/[。；;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10);

  const evidenceQuotes = sentences.slice(0, 2);
  if (evidenceQuotes.length === 0 && cand.rawText.trim()) {
    evidenceQuotes.push(cand.rawText.trim().slice(0, 60));
  }

  const pass = (yearsNum >= 3 || yearsNum === 0) && matchedKeywords.length >= 2;

  if (pass) {
    return {
      aiStatus: 'recommend_pass' as const,
      aiSummary: `候选人（${cand.yearsOfExperience}）与「${snapshot.title}」核心技能高度相关，命中 ${matchedKeywords.slice(0, 4).join('、')} 等关键要求，建议进入人工确认环节。`,
      aiStrengths: [
        `简历命中岗位核心关键词：${matchedKeywords.slice(0, 4).join(' / ')}`,
        evidenceQuotes[0]
          ? `具备直接相关项目实践：${evidenceQuotes[0].slice(0, 46)}`
          : '岗位背景与职责契合度较高',
      ],
      aiRisks: ['具体项目主导深度与量化成果建议在第一轮 AI 面试中重点核实'],
      aiEvidenceQuotes: evidenceQuotes,
    };
  }

  return {
    aiStatus: 'recommend_reject' as const,
    aiSummary: `候选人工作年限（${cand.yearsOfExperience}）或核心技术栈与「${snapshot.title}」岗位要求存在一定差距，AI 预检建议暂不通过（HR 可按需人工改判放行）。`,
    aiStrengths: [
      matchedKeywords.length > 0
        ? `具备部分相关基础：${matchedKeywords.join('、')}`
        : '具备基础岗位相关从业经历',
    ],
    aiRisks: [
      yearsNum > 0 && yearsNum < 3
        ? `工作年限（${cand.yearsOfExperience}）低于岗位常规要求`
        : '简历中缺少岗位核心技术栈或复杂业务场景的直接落地证明',
      '建议结合团队当前招聘弹性决定是否人工改判放行',
    ],
    aiEvidenceQuotes: evidenceQuotes,
  };
}

function mockEvaluateInterview(
  planItems: SessionQuestionPlanItem[],
  answers: QuestionAnswerRecord[],
  hints: SuspiciousHint[]
) {
  const answeredCount = answers.filter(
    (a) => a.transcriptStatus === 'transcribed' || a.transcriptStatus === 'low_confidence'
  ).length;
  const totalCount = Math.max(1, answers.length);
  const warningHints = hints.filter((h) => h.severity === 'warning').length;

  const avgTextLen =
    answers.reduce((sum, a) => sum + (a.transcriptText?.trim().length || 0), 0) / totalCount;

  const questionAnalyses = answers.map((a) => {
    const planItem = planItems.find((p) => p.questionId === a.questionId);
    const text = a.transcriptText?.trim() || '';
    if (a.transcriptStatus === 'unanswered' || !text) {
      return {
        questionId: a.questionId,
        aiQuestionSummary: '候选人本题未作答或已跳过。',
        aiKeyPoints: ['未获取有效回答内容'],
        aiConcernNote: '缺少本题考察维度证据，建议人工复核关注。',
      };
    }

    return {
      questionId: a.questionId,
      aiQuestionSummary:
        text.length >= 45
          ? `围绕「${planItem?.category || a.questionCategory}」给出了结构化阐述，具备较清晰的方案拆解思路。`
          : `对「${planItem?.category || a.questionCategory}」做出了基本回应，但细节展开偏简略。`,
      aiKeyPoints: [
        `作答时长 ${a.durationSec} 秒，内容紧扣题目场景`,
        text.slice(0, 28) + (text.length > 28 ? '...' : ''),
      ],
      aiConcernNote:
        a.transcriptStatus === 'low_confidence'
          ? '语音转写置信度偏低，建议结合原声录像核查表述细节。'
          : text.length < 35
            ? '回答偏简短，建议复试时补充追问真实落地案例。'
            : '',
    };
  });

  let aiFitSuggestion: 'recommend_next' | 'manual_focus' | 'not_recommend' = 'recommend_next';
  if (answeredCount === 0 || (answeredCount < totalCount / 2 && avgTextLen < 25)) {
    aiFitSuggestion = 'not_recommend';
  } else if (warningHints > 0 || answeredCount < totalCount || avgTextLen < 40) {
    aiFitSuggestion = 'manual_focus';
  }

  const aiOverallSummary =
    aiFitSuggestion === 'recommend_next'
      ? `候选人完成了本场题单全部 ${answeredCount}/${totalCount} 道题目，表达结构清晰、方案细节较完整，建议 HR 结合录像复核后推进下一轮面试。`
      : aiFitSuggestion === 'manual_focus'
        ? `候选人完成了本场题单 ${answeredCount}/${totalCount} 道题目，部分题目细节偏简略或存在待核查行为线索，建议 HR 重点人工复核后再决定是否推进。`
        : `候选人有效作答题目偏少（${answeredCount}/${totalCount}），暂不足以支撑岗位核心能力验证，建议 HR 复核确认是否淘汰。`;

  return {
    aiFitSuggestion,
    aiOverallSummary,
    aiStrengths:
      answeredCount > 0
        ? ['能够围绕本场抽中题目完成结构化作答', '面试流程配合度良好，已保留完整逐题与题单追溯记录']
        : ['已记录本次完整面试会话与题单信息'],
    aiConcerns:
      aiFitSuggestion === 'recommend_next'
        ? ['建议在用人部门复试中进一步验证项目深度与量化贡献']
        : ['部分题目作答覆盖度不足或存在复核线索，需人工结合原录像核实'],
    aiSuspiciousNote:
      hints.length > 0
        ? `系统共记录 ${hints.length} 条客观行为线索（含 ${warningHints} 条关注级提示），仅作 HR 人工复核参考，不构成作弊结论。`
        : '本次面试未触发页面切换、长时静默或异常中断线索（提示仅作复核参考）。',
    questionAnalyses,
  };
}

export const api = {
  getBootstrap: async (): Promise<BootstrapResponse> => {
    await delay(120);
    const store = loadStore();
    let dirty = false;
    for (const inv of store.invitations) {
      const before = inv.status;
      syncInvitationExpiration(inv);
      if (inv.status !== before) dirty = true;
    }
    if (dirty) saveStore(store);

    return cloneData({
      summary: computeSummary(store),
      jds: store.jds,
      batches: store.batches,
      candidates: store.candidates,
      invitations: store.invitations,
      sessions: store.sessions,
    });
  },

  createJD: async (payload: Record<string, unknown>): Promise<{ jd: JobDescription }> => {
    await delay(180);
    const title = String(payload.title || '').trim();
    const requirements = String(payload.requirements || '').trim();
    if (!title) throw new Error('请填写职位名称');
    if (!requirements) throw new Error('请填写任职要求');

    const store = loadStore();
    const now = new Date().toISOString();
    const normalizedQuestions = normalizeQuestionList(payload.questions);
    const normalizedGroups = normalizeQuestionGroups(payload.questionGroups);

    if (normalizedQuestions.length === 0 && normalizedGroups.length === 0) {
      throw new Error('请至少配置 1 道独立题或 1 个有序题组');
    }

    const dims: string[] = Array.isArray(payload.keyDimensions)
      ? payload.keyDimensions.map((d) => String(d).trim()).filter(Boolean)
      : [];

    const seq = String(store.jds.length + 1).padStart(3, '0');
    const newJd: JobDescription = {
      id: makeId('jd'),
      code: `JD-2026-${seq}`,
      title,
      department: String(payload.department || '综合业务部').trim(),
      level: String(payload.level || 'P6').trim(),
      location: String(payload.location || '上海').trim(),
      status: 'active',
      currentVersion: 'v1.0',
      responsibilities: String(payload.responsibilities || '').trim(),
      requirements,
      keyDimensions: dims,
      questions: normalizedQuestions,
      questionGroups: normalizedGroups,
      versions: [
        {
          version: 'v1.0',
          createdAt: now,
          title,
          department: String(payload.department || '综合业务部').trim(),
          level: String(payload.level || 'P6').trim(),
          responsibilities: String(payload.responsibilities || '').trim(),
          requirements,
          keyDimensions: dims,
          questions: normalizedQuestions,
          questionGroups: normalizedGroups,
          changeNote: '初始创建版本',
        },
      ],
      createdAt: now,
      updatedAt: now,
      owner: String(payload.owner || 'Amei (HRBP)').trim(),
    };

    store.jds.unshift(newJd);
    saveStore(store);
    return { jd: cloneData(newJd) };
  },

  updateJD: async (
    id: string,
    payload: Record<string, unknown>
  ): Promise<{ jd: JobDescription; versionBumped: boolean }> => {
    await delay(180);
    const store = loadStore();
    const jd = store.jds.find((j) => j.id === id);
    if (!jd) throw new Error('未找到指定 JD');

    const title = String(payload.title || '').trim();
    if (!title) throw new Error('职位名称不能为空');

    const normalizedQuestions =
      payload.questions !== undefined ? normalizeQuestionList(payload.questions) : jd.questions;
    const normalizedGroups =
      payload.questionGroups !== undefined
        ? normalizeQuestionGroups(payload.questionGroups)
        : jd.questionGroups || [];

    if (normalizedQuestions.length === 0 && normalizedGroups.length === 0) {
      throw new Error('请至少保留 1 道独立题或 1 个有序题组');
    }

    const dims: string[] = Array.isArray(payload.keyDimensions)
      ? payload.keyDimensions.map((d) => String(d).trim()).filter(Boolean)
      : jd.keyDimensions;

    const responsibilities = String(payload.responsibilities ?? jd.responsibilities).trim();
    const requirements = String(payload.requirements ?? jd.requirements).trim();

    const coreChanged =
      jd.title !== title ||
      jd.responsibilities !== responsibilities ||
      jd.requirements !== requirements ||
      JSON.stringify(jd.questions) !== JSON.stringify(normalizedQuestions) ||
      JSON.stringify(jd.questionGroups || []) !== JSON.stringify(normalizedGroups) ||
      JSON.stringify(jd.keyDimensions) !== JSON.stringify(dims);

    const now = new Date().toISOString();
    jd.title = title;
    jd.department = String(payload.department ?? jd.department).trim();
    jd.level = String(payload.level ?? jd.level).trim();
    jd.location = String(payload.location ?? jd.location).trim();
    jd.responsibilities = responsibilities;
    jd.requirements = requirements;
    jd.keyDimensions = dims;
    jd.questions = normalizedQuestions;
    jd.questionGroups = normalizedGroups;
    jd.updatedAt = now;

    if (coreChanged) {
      const nextVer = nextVersionString(jd.currentVersion);
      jd.currentVersion = nextVer;
      jd.versions.push({
        version: nextVer,
        createdAt: now,
        title: jd.title,
        department: jd.department,
        level: jd.level,
        responsibilities: jd.responsibilities,
        requirements: jd.requirements,
        keyDimensions: jd.keyDimensions,
        questions: jd.questions,
        questionGroups: jd.questionGroups,
        changeNote: String(
          payload.changeNote || '更新岗位要求、独立题或有序题组顺序，保留历史版本快照'
        ).trim(),
      });
    }

    saveStore(store);
    return { jd: cloneData(jd), versionBumped: coreChanged };
  },

  updateJDStatus: async (
    id: string,
    status: 'active' | 'inactive'
  ): Promise<{ jd: JobDescription }> => {
    await delay(140);
    const store = loadStore();
    const jd = store.jds.find((j) => j.id === id);
    if (!jd) throw new Error('未找到指定 JD');
    jd.status = status;
    jd.updatedAt = new Date().toISOString();
    saveStore(store);
    return { jd: cloneData(jd) };
  },

  uploadBatch: async (
    jdId: string,
    payload: {
      label: string;
      uploadedBy: string;
      files: Array<{
        fileName: string;
        content: string;
        fileSizeBytes?: number;
        simulateCorrupt?: boolean;
      }>;
    }
  ): Promise<{ batch: ResumeBatch; candidates: CandidateResume[] }> => {
    await delay(260);
    const store = loadStore();
    const jd = store.jds.find((j) => j.id === jdId);
    if (!jd) throw new Error('未找到指定 JD');
    if (!Array.isArray(payload.files) || payload.files.length === 0) {
      throw new Error('请至少上传一份简历文件或粘贴简历内容');
    }

    const now = new Date().toISOString();
    const dateTag = now.slice(0, 10).replace(/-/g, '');
    const sameJdBatches = store.batches.filter((b) => b.jdId === jd.id);
    const batchSeq = String(sameJdBatches.length + 1).padStart(2, '0');
    const batchId = makeId('batch');
    const batchCode = `B${dateTag}-${batchSeq}`;
    const existingJdCandidates = store.candidates.filter((c) => c.jdId === jd.id);

    let parsedCount = 0;
    let failedCount = 0;
    const createdCandidates: CandidateResume[] = [];

    for (const item of payload.files) {
      const fileName = String(item?.fileName || '未命名简历.txt').trim();
      const rawText = String(item?.content || '').trim();
      const fileSizeBytes = Number(item?.fileSizeBytes) || new Blob([rawText]).size;
      const forceFailed = Boolean(item?.simulateCorrupt) || rawText.length < 20;

      if (forceFailed) {
        failedCount += 1;
        createdCandidates.push({
          id: makeId('cand'),
          jdId: jd.id,
          jdVersion: jd.currentVersion,
          batchId,
          batchCode,
          fileName,
          fileSizeBytes,
          name: fileName.replace(/\.[^.]+$/, ''),
          email: '',
          phone: '',
          yearsOfExperience: '未知',
          currentRole: '解析失败',
          education: '未知',
          rawText,
          parseStatus: 'failed',
          parseError:
            rawText.length < 20
              ? '正文少于 20 字或未能提取有效文本（如纯图片扫描件），请补充内容后重试。'
              : '文件结构异常，解析失败，请核对文件后重试。',
          aiStatus: 'failed',
          aiError: '简历解析失败，无法进入 AI 预检。',
          humanDecision: 'pending',
          auditLogs: [
            {
              id: makeId('log'),
              action: '批次导入失败',
              operator: String(payload.uploadedBy || 'Amei (HRBP)'),
              note: `批次 ${batchCode} 解析失败，已保留失败记录待处理`,
              timestamp: now,
            },
          ],
          createdAt: now,
        });
        continue;
      }

      parsedCount += 1;
      const extracted = extractResumeFields(fileName, rawText);
      const dup = existingJdCandidates.find(
        (c) =>
          c.parseStatus === 'parsed' &&
          ((extracted.email && c.email && c.email.toLowerCase() === extracted.email.toLowerCase()) ||
            (extracted.phone &&
              c.phone &&
              c.phone.replace(/\D/g, '') === extracted.phone.replace(/\D/g, '')) ||
            (c.name === extracted.name && extracted.name.length >= 2))
      );

      createdCandidates.push({
        id: makeId('cand'),
        jdId: jd.id,
        jdVersion: jd.currentVersion,
        batchId,
        batchCode,
        fileName,
        fileSizeBytes,
        name: extracted.name,
        email: extracted.email,
        phone: extracted.phone,
        yearsOfExperience: extracted.yearsOfExperience,
        currentRole: extracted.currentRole,
        education: extracted.education,
        rawText,
        parseStatus: 'parsed',
        isDuplicate: Boolean(dup),
        duplicateOfBatchCode: dup?.batchCode,
        duplicateOfCandidateId: dup?.id,
        aiStatus: 'pending',
        humanDecision: 'pending',
        auditLogs: [
          {
            id: makeId('log'),
            action: '批次导入成功',
            operator: String(payload.uploadedBy || 'Amei (HRBP)'),
            note: dup
              ? `导入批次 ${batchCode}（检测到与批次 ${dup.batchCode} 可能重复）`
              : `导入批次 ${batchCode}，等待 AI 预检`,
            timestamp: now,
          },
        ],
        createdAt: now,
      });
    }

    const newBatch: ResumeBatch = {
      id: batchId,
      batchCode,
      jdId: jd.id,
      jdVersion: jd.currentVersion,
      label: String(payload.label || `${jd.title} 第 ${sameJdBatches.length + 1} 批简历`).trim(),
      uploadedBy: String(payload.uploadedBy || 'Amei (HRBP)').trim(),
      uploadedAt: now,
      status: failedCount > 0 ? 'partial_failed' : 'completed',
      totalCount: payload.files.length,
      parsedCount,
      failedCount,
    };

    store.batches.unshift(newBatch);
    store.candidates.unshift(...createdCandidates);
    saveStore(store);

    return { batch: cloneData(newBatch), candidates: cloneData(createdCandidates) };
  },

  retryCandidateParse: async (
    candidateId: string,
    rawText: string,
    operator = 'Amei (HRBP)'
  ): Promise<{ candidate: CandidateResume; batch?: ResumeBatch }> => {
    await delay(200);
    const store = loadStore();
    const cand = store.candidates.find((c) => c.id === candidateId);
    if (!cand) throw new Error('未找到该候选人记录');

    const text = rawText.trim();
    if (text.length < 20) {
      throw new Error('补充的简历文本至少需要 20 个字符才能完成解析');
    }

    const extracted = extractResumeFields(cand.fileName, text);
    const now = new Date().toISOString();

    cand.rawText = text;
    cand.name = extracted.name;
    cand.email = extracted.email;
    cand.phone = extracted.phone;
    cand.yearsOfExperience = extracted.yearsOfExperience;
    cand.currentRole = extracted.currentRole;
    cand.education = extracted.education;
    cand.parseStatus = 'parsed';
    cand.parseError = undefined;
    cand.aiStatus = 'pending';
    cand.aiError = undefined;
    cand.auditLogs.push({
      id: makeId('log'),
      action: '解析失败重试成功',
      operator,
      note: '已补充文本并重新解析成功，进入待 AI 预检状态',
      timestamp: now,
    });

    const batch = store.batches.find((b) => b.id === cand.batchId);
    if (batch) {
      const batchCands = store.candidates.filter((c) => c.batchId === batch.id);
      batch.parsedCount = batchCands.filter((c) => c.parseStatus === 'parsed').length;
      batch.failedCount = batchCands.filter((c) => c.parseStatus === 'failed').length;
      batch.status = batch.failedCount > 0 ? 'partial_failed' : 'completed';
    }

    saveStore(store);
    return { candidate: cloneData(cand), batch: batch ? cloneData(batch) : undefined };
  },

  screenCandidate: async (candidateId: string): Promise<{ candidate: CandidateResume }> => {
    await delay(480);
    const store = loadStore();
    const cand = store.candidates.find((c) => c.id === candidateId);
    if (!cand) throw new Error('未找到该候选人记录');
    if (cand.parseStatus !== 'parsed') {
      throw new Error('该简历尚未解析成功，请先修复解析后再执行 AI 预检');
    }

    const jd = store.jds.find((j) => j.id === cand.jdId);
    if (!jd) throw new Error('未找到关联的 JD');
    const snapshot = findJdSnapshot(jd, cand.jdVersion);

    const result = mockScreenResume(snapshot, cand);
    const now = new Date().toISOString();
    cand.aiStatus = result.aiStatus;
    cand.aiSummary = result.aiSummary;
    cand.aiStrengths = result.aiStrengths;
    cand.aiRisks = result.aiRisks;
    cand.aiEvidenceQuotes = result.aiEvidenceQuotes;
    cand.aiError = undefined;
    cand.aiScreenedAt = now;
    cand.auditLogs.push({
      id: makeId('log'),
      action: 'AI 简历预检',
      operator: '系统 AI 初筛',
      note: `基于 JD ${snapshot.version} 完成预检：${result.aiStatus === 'recommend_pass' ? '建议通过' : '建议不通过'}`,
      timestamp: now,
      nextState: result.aiStatus,
    });

    saveStore(store);
    return { candidate: cloneData(cand) };
  },

  screenBatchAll: async (
    batchId: string
  ): Promise<{
    processed: number;
    succeeded: number;
    failed: number;
    lastError?: string;
  }> => {
    await delay(550);
    const store = loadStore();
    const batch = store.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('未找到指定批次');

    const jd = store.jds.find((j) => j.id === batch.jdId);
    if (!jd) throw new Error('未找到关联 JD');
    const snapshot = findJdSnapshot(jd, batch.jdVersion);

    const targets = store.candidates.filter(
      (c) =>
        c.batchId === batch.id &&
        c.parseStatus === 'parsed' &&
        (c.aiStatus === 'pending' || c.aiStatus === 'failed')
    );

    if (targets.length === 0) {
      return { processed: 0, succeeded: 0, failed: 0 };
    }

    const now = new Date().toISOString();
    for (const cand of targets) {
      const result = mockScreenResume(snapshot, cand);
      cand.aiStatus = result.aiStatus;
      cand.aiSummary = result.aiSummary;
      cand.aiStrengths = result.aiStrengths;
      cand.aiRisks = result.aiRisks;
      cand.aiEvidenceQuotes = result.aiEvidenceQuotes;
      cand.aiError = undefined;
      cand.aiScreenedAt = now;
      cand.auditLogs.push({
        id: makeId('log'),
        action: '批量 AI 简历预检',
        operator: '系统 AI 初筛',
        note: `基于 JD ${snapshot.version} 完成预检：${result.aiStatus === 'recommend_pass' ? '建议通过' : '建议不通过'}`,
        timestamp: now,
        nextState: result.aiStatus,
      });
    }

    saveStore(store);
    return { processed: targets.length, succeeded: targets.length, failed: 0 };
  },

  reviewCandidate: async (
    candidateId: string,
    payload: {
      decision: 'approved' | 'rejected' | 'override_pass';
      note: string;
      operator?: string;
    }
  ): Promise<{ candidate: CandidateResume }> => {
    await delay(160);
    const store = loadStore();
    const cand = store.candidates.find((c) => c.id === candidateId);
    if (!cand) throw new Error('未找到该候选人记录');

    const cleanNote = String(payload.note || '').trim();
    if (payload.decision === 'override_pass' && !cleanNote) {
      throw new Error('人工改判放行时必须填写改判原因以便留痕审计');
    }

    const prev = cand.humanDecision;
    const now = new Date().toISOString();
    const op = String(payload.operator || 'Amei (HRBP)').trim();

    cand.humanDecision = payload.decision;
    cand.humanNote =
      cleanNote || (payload.decision === 'approved' ? '人工确认通过初筛' : '人工复核淘汰');
    cand.humanReviewedBy = op;
    cand.humanReviewedAt = now;

    const actionLabel =
      payload.decision === 'override_pass'
        ? '人工改判放行'
        : payload.decision === 'approved'
          ? '人工确认通过'
          : '人工复核淘汰';

    cand.auditLogs.push({
      id: makeId('log'),
      action: actionLabel,
      operator: op,
      note: cand.humanNote,
      timestamp: now,
      previousState: prev,
      nextState: payload.decision,
    });

    saveStore(store);
    return { candidate: cloneData(cand) };
  },

  batchApproveCandidates: async (
    candidateIds: string[],
    operator = 'Amei (HRBP)'
  ): Promise<{ updatedCount: number }> => {
    await delay(180);
    const store = loadStore();
    if (!Array.isArray(candidateIds) || candidateIds.length === 0) {
      throw new Error('请先选择需要批量确认的候选人');
    }

    const now = new Date().toISOString();
    let updatedCount = 0;

    for (const id of candidateIds) {
      const cand = store.candidates.find((c) => c.id === id);
      if (!cand || cand.aiStatus !== 'recommend_pass') continue;
      const prev = cand.humanDecision;
      cand.humanDecision = 'approved';
      cand.humanNote = '批量确认 AI 建议通过';
      cand.humanReviewedBy = operator;
      cand.humanReviewedAt = now;
      cand.auditLogs.push({
        id: makeId('log'),
        action: '批量确认通过',
        operator,
        note: cand.humanNote,
        timestamp: now,
        previousState: prev,
        nextState: 'approved',
      });
      updatedCount += 1;
    }

    saveStore(store);
    return { updatedCount };
  },

  batchCreateInvitations: async (payload: {
    candidateIds: string[];
    validHours: number;
    reconnectWindowMin: number;
    createdBy?: string;
  }): Promise<{
    invitations: InterviewInvitation[];
    skipped: Array<{ candidateId: string; reason: string }>;
  }> => {
    await delay(200);
    const store = loadStore();
    if (!Array.isArray(payload.candidateIds) || payload.candidateIds.length === 0) {
      throw new Error('请先勾选需要生成面试链接的候选人');
    }

    const hours = Math.max(1, Math.min(168, Number(payload.validHours) || 24));
    const reconnectMin = Math.max(5, Math.min(60, Number(payload.reconnectWindowMin) || 15));
    const op = String(payload.createdBy || 'Amei (HRBP)').trim();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + hours * 3600 * 1000).toISOString();

    const created: InterviewInvitation[] = [];
    const skipped: Array<{ candidateId: string; reason: string }> = [];

    for (const id of payload.candidateIds) {
      const cand = store.candidates.find((c) => c.id === id);
      if (!cand) {
        skipped.push({ candidateId: id, reason: '候选人不存在' });
        continue;
      }
      if (cand.humanDecision !== 'approved' && cand.humanDecision !== 'override_pass') {
        skipped.push({
          candidateId: id,
          reason: `${cand.name} 尚未人工确认通过或改判放行，无法生成邀请链接`,
        });
        continue;
      }
      const jd = store.jds.find((j) => j.id === cand.jdId);
      if (!jd) {
        skipped.push({ candidateId: id, reason: '关联 JD 不存在' });
        continue;
      }

      const inv: InterviewInvitation = {
        id: makeId('inv'),
        token: makeToken(),
        candidateId: cand.id,
        candidateName: cand.name,
        candidateEmail: cand.email,
        jdId: jd.id,
        jdTitle: jd.title,
        jdVersion: cand.jdVersion,
        batchId: cand.batchId,
        batchCode: cand.batchCode,
        status: 'pending',
        validHours: hours,
        reconnectWindowMin: reconnectMin,
        expiresAt,
        createdBy: op,
        createdAt: now.toISOString(),
        accessCount: 0,
        currentQuestionIndex: 0,
      };

      store.invitations.unshift(inv);
      created.push(inv);
      cand.auditLogs.push({
        id: makeId('log'),
        action: '生成专属面试链接',
        operator: op,
        note: `有效期 ${hours} 小时，断线重连时窗 ${reconnectMin} 分钟`,
        timestamp: now.toISOString(),
      });
    }

    saveStore(store);
    return { invitations: cloneData(created), skipped };
  },

  revokeInvitation: async (
    invitationId: string,
    operator = 'Amei (HRBP)'
  ): Promise<{ invitation: InterviewInvitation }> => {
    await delay(140);
    const store = loadStore();
    const inv = store.invitations.find((i) => i.id === invitationId);
    if (!inv) throw new Error('未找到该邀请记录');
    if (inv.status === 'completed') throw new Error('已完成的面试链接不可撤销');

    inv.status = 'revoked';
    inv.revokedAt = new Date().toISOString();
    inv.revokedBy = operator;
    saveStore(store);
    return { invitation: cloneData(inv) };
  },

  reissueInvitation: async (
    invitationId: string,
    validHours = 24,
    operator = 'Amei (HRBP)'
  ): Promise<{ invitation: InterviewInvitation }> => {
    await delay(160);
    const store = loadStore();
    const oldInv = store.invitations.find((i) => i.id === invitationId);
    if (!oldInv) throw new Error('未找到原邀请记录');

    if (
      oldInv.status === 'pending' ||
      oldInv.status === 'in_progress' ||
      oldInv.status === 'interrupted'
    ) {
      oldInv.status = 'revoked';
      oldInv.revokedAt = new Date().toISOString();
      oldInv.revokedBy = operator;
    }

    const hours = Math.max(1, Math.min(168, Number(validHours) || oldInv.validHours || 24));
    const now = new Date();
    const newInv: InterviewInvitation = {
      ...oldInv,
      id: makeId('inv'),
      token: makeToken(),
      status: 'pending',
      validHours: hours,
      expiresAt: new Date(now.getTime() + hours * 3600 * 1000).toISOString(),
      createdAt: now.toISOString(),
      revokedAt: undefined,
      revokedBy: undefined,
      accessCount: 0,
      lastAccessAt: undefined,
      startedAt: undefined,
      completedAt: undefined,
      currentQuestionIndex: 0,
      consentedAt: undefined,
      deviceCheckPassedAt: undefined,
      deviceSummary: undefined,
      sessionId: undefined,
    };

    store.invitations.unshift(newInv);
    saveStore(store);
    return { invitation: cloneData(newInv) };
  },

  // Candidate-facing Mock API
  getCandidateInterview: async (token: string) => {
    await delay(140);
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === token);
    if (!inv) {
      throw new Error('面试链接无效或不存在，请向 HR 核对最新邀请链接。');
    }

    syncInvitationExpiration(inv);
    inv.accessCount += 1;
    inv.lastAccessAt = new Date().toISOString();
    saveStore(store);

    const jd = store.jds.find((j) => j.id === inv.jdId);
    const snapshot = jd ? findJdSnapshot(jd, inv.jdVersion) : null;
    const session = inv.sessionId
      ? store.sessions.find((s) => s.id === inv.sessionId)
      : undefined;

    const lockedPlan = session?.questionPlan;
    const publicQuestions: PublicPlanQuestion[] = lockedPlan
      ? toPublicPlanQuestions(lockedPlan)
      : [];

    const standaloneCount = snapshot?.questions.length || 0;
    const groupCount = (snapshot?.questionGroups || []).filter((g) => g.questions.length > 0).length;

    return cloneData({
      valid: true,
      invitation: {
        id: inv.id,
        token: inv.token,
        candidateName: inv.candidateName,
        jdTitle: inv.jdTitle,
        jdVersion: inv.jdVersion,
        status: inv.status,
        expiresAt: inv.expiresAt,
        reconnectWindowMin: inv.reconnectWindowMin,
        consentedAt: inv.consentedAt,
        deviceCheckPassedAt: inv.deviceCheckPassedAt,
        currentQuestionIndex: inv.currentQuestionIndex,
        startedAt: inv.startedAt,
        completedAt: inv.completedAt,
      },
      planId: lockedPlan?.planId,
      isPlanLocked: Boolean(lockedPlan),
      poolInfo: {
        standaloneCount,
        groupCount,
      },
      questions: publicQuestions,
      answeredQuestionIds: session ? session.answers.map((a) => a.questionId) : [],
      noticeText:
        '本次 AI 第一轮视频面试将采集您的摄像头画面与麦克风语音，并生成逐题文字转写与参考摘要，仅供企业 HR 与业务面试官人工复核使用。AI 仅提供初轮辅助评估，不直接作出最终录用决定。请确保处于安静、光线充足的独立环境。',
    });
  },

  submitConsentAndDevice: async (
    token: string,
    payload: {
      consented: boolean;
      cameraOk: boolean;
      micOk: boolean;
      fallbackDemoMode?: boolean;
      deviceSummary?: string;
    }
  ): Promise<{ ok: boolean }> => {
    await delay(140);
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === token);
    if (!inv) throw new Error('面试链接无效');
    syncInvitationExpiration(inv);

    if (inv.status === 'revoked' || inv.status === 'expired' || inv.status === 'completed') {
      throw new Error('当前链接状态不可进入面试');
    }
    if (!payload.consented) {
      throw new Error('请先阅读并勾选同意面试说明与音视频采集须知');
    }
    if (!(payload.cameraOk && payload.micOk) && !payload.fallbackDemoMode) {
      throw new Error('尚未通过摄像头与麦克风权限校验，暂不能开始面试');
    }

    const now = new Date().toISOString();
    inv.consentedAt = now;
    inv.deviceCheckPassedAt = now;
    inv.deviceSummary = String(
      payload.deviceSummary ||
        (payload.fallbackDemoMode ? '无物理设备体验模式（文本/音频降级）' : '已通过摄像头与麦克风校验')
    );
    saveStore(store);
    return { ok: true };
  },

  startInterview: async (
    token: string
  ): Promise<{
    sessionId: string;
    currentQuestionIndex: number;
    planId: string;
    restored: boolean;
    questions: PublicPlanQuestion[];
  }> => {
    await delay(180);
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === token);
    if (!inv) throw new Error('面试链接无效');
    syncInvitationExpiration(inv);

    if (inv.status === 'revoked' || inv.status === 'expired' || inv.status === 'completed') {
      throw new Error('当前链接不可启动面试');
    }
    if (!inv.consentedAt || !inv.deviceCheckPassedAt) {
      throw new Error('请先完成面试须知确认和设备校验');
    }

    const jd = store.jds.find((j) => j.id === inv.jdId);
    if (!jd) throw new Error('未找到关联职位配置');
    const snapshot = findJdSnapshot(jd, inv.jdVersion);

    const now = new Date().toISOString();
    let session = inv.sessionId ? store.sessions.find((s) => s.id === inv.sessionId) : undefined;
    let restored = false;

    if (!session) {
      const sessionId = makeId('sess');
      const plan = generateSessionQuestionPlan(jd, snapshot, inv, sessionId);
      if (plan.items.length === 0) {
        throw new Error('该职位当前版本未配置可用面试题目，请联系 HR 检查题库');
      }

      session = {
        id: sessionId,
        invitationId: inv.id,
        token: inv.token,
        candidateId: inv.candidateId,
        candidateName: inv.candidateName,
        jdId: inv.jdId,
        jdTitle: inv.jdTitle,
        jdVersion: inv.jdVersion,
        batchId: inv.batchId,
        batchCode: inv.batchCode,
        runStatus: 'in_progress',
        startedAt: now,
        totalDurationSec: 0,
        questionPlan: plan,
        answers: [],
        suspiciousHints: [],
        aiFitSuggestion: 'pending',
        hrReviewStatus: 'pending',
        auditLogs: [
          {
            id: makeId('slog'),
            action: '生成并锁定本场题单',
            operator: '系统抽题引擎',
            note: `生成题单 ${plan.planId}（${plan.drawnGroupCount} 个完整有序题组 + ${plan.drawnStandaloneCount} 道独立题，共 ${plan.items.length} 题）`,
            timestamp: now,
          },
          {
            id: makeId('slog'),
            action: '开始 AI 视频面试',
            operator: inv.candidateName,
            note: `设备校验通过（${inv.deviceSummary || '已验证'}）`,
            timestamp: now,
          },
        ],
      };
      store.sessions.unshift(session);
      inv.sessionId = session.id;
      inv.startedAt = now;
    } else {
      // Reconnect / resume path: MUST restore the already-saved questionPlan without re-drawing!
      restored = true;
      if (!session.questionPlan) {
        session.questionPlan = generateSessionQuestionPlan(jd, snapshot, inv, session.id);
      } else {
        session.questionPlan.reconnectRestoredCount += 1;
        session.questionPlan.lastRestoredAt = now;
      }

      if (inv.status === 'interrupted') {
        session.runStatus = 'in_progress';
        session.suspiciousHints.push({
          id: makeId('hint'),
          timestampSec: session.totalDurationSec,
          category: '断线重连',
          detail: `候选人在恢复时窗内重连，已恢复原题单 ${session.questionPlan.planId} 并从第 ${inv.currentQuestionIndex + 1} 题继续作答（未重新抽题）。`,
          severity: 'info',
        });
        session.auditLogs.push({
          id: makeId('slog'),
          action: '断线重连恢复原题单',
          operator: inv.candidateName,
          note: `恢复已锁定题单 ${session.questionPlan.planId}，从第 ${inv.currentQuestionIndex + 1} 题继续作答（未重新抽题）`,
          timestamp: now,
        });
      }
    }

    inv.status = 'in_progress';
    saveStore(store);

    return cloneData({
      sessionId: session.id,
      currentQuestionIndex: inv.currentQuestionIndex,
      planId: session.questionPlan!.planId,
      restored,
      questions: toPublicPlanQuestions(session.questionPlan!),
    });
  },

  getQuestionTts: async (
    _token: string,
    _questionIndex: number
  ): Promise<{ audioBase64?: string; mimeType?: string; useBrowserSpeech?: boolean }> => {
    await delay(80);
    return { useBrowserSpeech: true };
  },

  submitInterviewAnswer: async (
    token: string,
    payload: Record<string, unknown>
  ): Promise<{ answer: QuestionAnswerRecord; nextQuestionIndex: number }> => {
    await delay(280);
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === token);
    if (!inv || !inv.sessionId) throw new Error('未找到进行中的面试会话');
    const session = store.sessions.find((s) => s.id === inv.sessionId);
    if (!session) throw new Error('面试会话不存在');

    const planItems = session.questionPlan?.items || [];
    const planItem = planItems.find((item) => item.questionId === payload.questionId);
    if (!planItem) throw new Error('题目不在本场已锁定的题单中');

    const skipped = Boolean(payload.skipped);
    const manualText = String(payload.manualTranscript || '').trim();
    const audioBase64 = typeof payload.audioBase64 === 'string' ? payload.audioBase64 : undefined;
    const audioMimeType = String(payload.audioMimeType || 'audio/webm');

    let audioUrl: string | undefined;
    if (audioBase64 && !skipped) {
      audioUrl = base64ToBlobUrl(audioBase64, audioMimeType);
    }

    let transcriptText = manualText;
    let transcriptStatus: TranscriptStatus = skipped ? 'unanswered' : 'transcribed';
    let transcriptConfidence: number | undefined = skipped ? undefined : 0.94;

    if (!skipped && !transcriptText && audioBase64) {
      transcriptText = `（模拟语音转写）针对第 ${planItem.sequence} 题「${planItem.category}」，候选人结合过往项目实践阐述了核心思路、架构权衡与异常处理方案。`;
      transcriptStatus = 'transcribed';
      transcriptConfidence = 0.91;
    } else if (!skipped && !transcriptText) {
      transcriptStatus = 'unanswered';
      transcriptConfidence = undefined;
    }

    const answerRecord: QuestionAnswerRecord = {
      questionId: planItem.questionId,
      questionOrder: planItem.sequence,
      questionPrompt: planItem.prompt,
      questionCategory: planItem.category,
      jdVersion: inv.jdVersion,
      sourceType: planItem.sourceType,
      groupId: planItem.groupId,
      groupTitle: planItem.groupTitle,
      groupOrder: planItem.groupOrder,
      groupSize: planItem.groupSize,
      startedAtSec: Math.max(0, Number(payload.startedAtSec) || 0),
      endedAtSec: Math.max(0, Number(payload.endedAtSec) || 0),
      durationSec: Math.max(0, Number(payload.durationSec) || 0),
      transcriptStatus,
      transcriptText,
      transcriptConfidence,
      audioUrl,
    };

    const existingIdx = session.answers.findIndex((a) => a.questionId === planItem.questionId);
    if (existingIdx >= 0) {
      session.answers[existingIdx] = answerRecord;
    } else {
      session.answers.push(answerRecord);
    }

    if (Array.isArray(payload.hints)) {
      for (const h of payload.hints) {
        const hint = h as Record<string, unknown>;
        if (hint && hint.category && hint.detail) {
          session.suspiciousHints.push({
            id: makeId('hint'),
            timestampSec: Number(hint.timestampSec) || answerRecord.startedAtSec,
            category: hint.category as SuspiciousHint['category'],
            detail: String(hint.detail),
            severity: hint.severity === 'warning' ? 'warning' : 'info',
          });
        }
      }
    }

    session.totalDurationSec = Math.max(session.totalDurationSec, answerRecord.endedAtSec);
    inv.currentQuestionIndex = Math.min(planItems.length, planItem.sequence);

    saveStore(store);
    return { answer: cloneData(answerRecord), nextQuestionIndex: inv.currentQuestionIndex };
  },

  interruptInterview: async (token: string, reason: string): Promise<{ ok: boolean }> => {
    await delay(140);
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === token);
    if (!inv || !inv.sessionId) throw new Error('未找到面试会话');
    const session = store.sessions.find((s) => s.id === inv.sessionId);
    if (!session) throw new Error('面试会话不存在');

    const now = new Date().toISOString();
    inv.status = 'interrupted';
    session.runStatus = 'interrupted';
    const planLabel = session.questionPlan ? `题单 ${session.questionPlan.planId}` : '本场题单';
    session.suspiciousHints.push({
      id: makeId('hint'),
      timestampSec: session.totalDurationSec,
      category: '异常中断',
      detail: `${reason || '候选人主动暂停或网络中断'}（已锁定${planLabel}，重连恢复原题单与进度）`,
      severity: 'warning',
    });
    session.auditLogs.push({
      id: makeId('slog'),
      action: '面试中断/暂停',
      operator: inv.candidateName,
      note: `${reason}（已锁定${planLabel}，可在 ${inv.reconnectWindowMin} 分钟内从第 ${inv.currentQuestionIndex + 1} 题重连恢复）`,
      timestamp: now,
    });

    saveStore(store);
    return { ok: true };
  },

  completeInterview: async (
    token: string,
    payload: {
      fullVideoBase64?: string;
      fullVideoMimeType?: string;
      totalDurationSec: number;
    }
  ): Promise<{ ok: boolean; session: InterviewSession }> => {
    await delay(500);
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === token);
    if (!inv || !inv.sessionId) throw new Error('未找到面试会话');
    const session = store.sessions.find((s) => s.id === inv.sessionId);
    if (!session) throw new Error('面试会话不存在');

    if (payload.fullVideoBase64) {
      session.recordingUrl = base64ToBlobUrl(
        payload.fullVideoBase64,
        payload.fullVideoMimeType || 'video/webm'
      );
      session.recordingMimeType = payload.fullVideoMimeType || 'video/webm';
    } else if (!session.recordingUrl) {
      session.recordingUrl = '/assets/sample-interview.mp4';
      session.recordingMimeType = 'video/mp4';
    }

    const planItems = session.questionPlan?.items || [];
    for (const item of planItems) {
      if (!session.answers.some((a) => a.questionId === item.questionId)) {
        session.answers.push({
          questionId: item.questionId,
          questionOrder: item.sequence,
          questionPrompt: item.prompt,
          questionCategory: item.category,
          jdVersion: inv.jdVersion,
          sourceType: item.sourceType,
          groupId: item.groupId,
          groupTitle: item.groupTitle,
          groupOrder: item.groupOrder,
          groupSize: item.groupSize,
          startedAtSec: session.totalDurationSec,
          endedAtSec: session.totalDurationSec,
          durationSec: 0,
          transcriptStatus: 'unanswered',
          transcriptText: '',
        });
      }
    }
    session.answers.sort((a, b) => a.questionOrder - b.questionOrder);

    const evalRes = mockEvaluateInterview(planItems, session.answers, session.suspiciousHints);
    session.aiFitSuggestion = evalRes.aiFitSuggestion;
    session.aiOverallSummary = evalRes.aiOverallSummary;
    session.aiStrengths = evalRes.aiStrengths;
    session.aiConcerns = evalRes.aiConcerns;
    session.aiSuspiciousNote = evalRes.aiSuspiciousNote;
    session.aiEvaluatedAt = new Date().toISOString();

    for (const qa of evalRes.questionAnalyses) {
      const target = session.answers.find((a) => a.questionId === qa.questionId);
      if (target) {
        target.aiQuestionSummary = qa.aiQuestionSummary;
        target.aiKeyPoints = qa.aiKeyPoints;
        target.aiConcernNote = qa.aiConcernNote;
      }
    }

    const now = new Date().toISOString();
    session.runStatus = 'completed';
    session.endedAt = now;
    if (Number(payload.totalDurationSec) > 0) {
      session.totalDurationSec = Number(payload.totalDurationSec);
    }
    inv.status = 'completed';
    inv.completedAt = now;

    session.auditLogs.push({
      id: makeId('slog'),
      action: '完成 AI 视频面试',
      operator: inv.candidateName,
      note: '面试已结束，专属链接已自动失效，等待 HR 人工复核。',
      timestamp: now,
    });

    saveStore(store);
    return { ok: true, session: cloneData(session) };
  },

  reviewInterviewSession: async (
    sessionId: string,
    payload: {
      status: 'pass_to_next' | 'hold' | 'reject';
      comment: string;
      operator?: string;
    }
  ): Promise<{ session: InterviewSession }> => {
    await delay(160);
    const store = loadStore();
    const session = store.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('未找到面试记录');

    const prev = session.hrReviewStatus;
    const now = new Date().toISOString();
    const op = String(payload.operator || 'Amei (HRBP)').trim();

    session.hrReviewStatus = payload.status;
    session.hrReviewComment = String(payload.comment || '').trim();
    session.hrReviewedBy = op;
    session.hrReviewedAt = now;
    session.auditLogs.push({
      id: makeId('slog'),
      action: 'HR 人工复核面试结果',
      operator: op,
      note: session.hrReviewComment || `更新人工复核结论为 ${payload.status}`,
      timestamp: now,
      previousState: prev,
      nextState: payload.status,
    });

    saveStore(store);
    return { session: cloneData(session) };
  },

  updateAnswerNote: async (
    sessionId: string,
    questionId: string,
    payload: { hrNote?: string; hrTag?: '亮点' | '待确认' | '存疑' | '' }
  ): Promise<{ answer: QuestionAnswerRecord }> => {
    await delay(120);
    const store = loadStore();
    const session = store.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('未找到面试记录');

    const answer = session.answers.find((a) => a.questionId === questionId);
    if (!answer) throw new Error('未找到对应题目回答记录');

    if (typeof payload.hrNote === 'string') {
      answer.hrNote = payload.hrNote.trim();
    }
    if (
      payload.hrTag === '亮点' ||
      payload.hrTag === '待确认' ||
      payload.hrTag === '存疑' ||
      payload.hrTag === ''
    ) {
      answer.hrTag = payload.hrTag;
    }

    saveStore(store);
    return { answer: cloneData(answer) };
  },
};

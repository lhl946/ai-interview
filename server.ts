import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  evaluateInterviewWithAI,
  screenResumeWithAI,
  synthesizeQuestionSpeech,
  transcribeAudioWithAI,
} from './server/gemini.ts';
import { computeSummary, loadStore, MEDIA_DIR, saveStore } from './server/store.ts';
import type {
  CandidateResume,
  InterviewInvitation,
  InterviewQuestion,
  InterviewSession,
  JDVersionSnapshot,
  JobDescription,
  QuestionAnswerRecord,
  ResumeBatch,
  SuspiciousHint,
  TranscriptStatus,
} from './src/types/interview.ts';

const PORT = 3000;
const SAFE_MEDIA_FILENAME = /^[a-zA-Z0-9_-]+\.(webm|wav|ogg|mp4)$/;

function makeId(prefix: string) {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}

function makeToken() {
  return `iv_${crypto.randomBytes(18).toString('base64url')}`;
}

function nextVersionString(current: string): string {
  const match = /^v(\d+)\.(\d+)$/.exec(current.trim());
  if (!match) return 'v1.1';
  const major = Number(match[1]);
  const minor = Number(match[2]) + 1;
  return `v${major}.${minor}`;
}

function extractResumeFields(fileName: string, rawText: string) {
  const clean = rawText.trim();
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const emailMatch = clean.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = clean.match(/1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}/);
  const yearsMatch = clean.match(/(\d+(?:\.\d+)?)\s*年(?:以上)?(?:相关|前端|后端|产品|研发|工作)?经验/);
  const eduMatch = clean.match(/(博士|硕士|本科|大专)[^\n，。；]{0,20}/);

  // Try extracting candidate name from first line or filename prefix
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
  if (found) return found;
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
  };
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

function saveBase64Media(base64Data: string, mimeType: string, prefix: string): string {
  const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
  let ext = 'webm';
  if (cleanMime.includes('wav')) ext = 'wav';
  else if (cleanMime.includes('ogg')) ext = 'ogg';
  else if (cleanMime.includes('mp4')) ext = 'mp4';

  const fileName = `${prefix}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  if (!SAFE_MEDIA_FILENAME.test(fileName)) {
    throw new Error('Invalid media filename');
  }
  const resolved = path.resolve(MEDIA_DIR, fileName);
  if (!resolved.startsWith(MEDIA_DIR + path.sep)) {
    throw new Error('Invalid media destination');
  }
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length > 40 * 1024 * 1024) {
    throw new Error('媒体文件超过 40MB 上限');
  }
  fs.writeFileSync(resolved, buffer);
  return `/api/media/${fileName}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  // =========================================================================
  // 1. Bootstrap & Summary
  // =========================================================================
  app.get('/api/bootstrap', (_req, res) => {
    const store = loadStore();
    let dirty = false;
    for (const inv of store.invitations) {
      const before = inv.status;
      syncInvitationExpiration(inv);
      if (inv.status !== before) dirty = true;
    }
    if (dirty) saveStore(store);

    res.json({
      summary: computeSummary(store),
      jds: store.jds,
      batches: store.batches,
      candidates: store.candidates,
      invitations: store.invitations,
      sessions: store.sessions,
    });
  });

  // =========================================================================
  // 2. US-01: JD & Questions Management (with Version Snapshots)
  // =========================================================================
  app.post('/api/jds', (req, res) => {
    const {
      title,
      department,
      level,
      location,
      responsibilities,
      requirements,
      keyDimensions,
      questions,
      owner,
    } = req.body ?? {};

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: '请填写职位名称' });
    }
    if (!requirements || typeof requirements !== 'string' || !requirements.trim()) {
      return res.status(400).json({ error: '请填写任职要求' });
    }

    const store = loadStore();
    const now = new Date().toISOString();
    const normalizedQuestions: InterviewQuestion[] = Array.isArray(questions)
      ? questions
          .filter((q) => q && typeof q.prompt === 'string' && q.prompt.trim())
          .map((q, idx) => ({
            id: q.id || makeId('q'),
            order: idx + 1,
            category: q.category || '专业能力',
            prompt: q.prompt.trim(),
            evaluationPoints: (q.evaluationPoints || '').trim(),
            suggestedDurationSec: Math.max(30, Math.min(300, Number(q.suggestedDurationSec) || 90)),
          }))
      : [];

    const dims: string[] = Array.isArray(keyDimensions)
      ? keyDimensions.map((d) => String(d).trim()).filter(Boolean)
      : [];

    const seq = String(store.jds.length + 1).padStart(3, '0');
    const newJd: JobDescription = {
      id: makeId('jd'),
      code: `JD-2026-${seq}`,
      title: title.trim(),
      department: String(department || '综合业务部').trim(),
      level: String(level || 'P6').trim(),
      location: String(location || '上海').trim(),
      status: 'active',
      currentVersion: 'v1.0',
      responsibilities: String(responsibilities || '').trim(),
      requirements: requirements.trim(),
      keyDimensions: dims,
      questions: normalizedQuestions,
      versions: [
        {
          version: 'v1.0',
          createdAt: now,
          title: title.trim(),
          department: String(department || '综合业务部').trim(),
          level: String(level || 'P6').trim(),
          responsibilities: String(responsibilities || '').trim(),
          requirements: requirements.trim(),
          keyDimensions: dims,
          questions: normalizedQuestions,
          changeNote: '初始创建版本',
        },
      ],
      createdAt: now,
      updatedAt: now,
      owner: String(owner || 'Amei (HRBP)').trim(),
    };

    store.jds.unshift(newJd);
    saveStore(store);
    res.status(201).json({ jd: newJd });
  });

  app.put('/api/jds/:id', (req, res) => {
    const store = loadStore();
    const jd = store.jds.find((j) => j.id === req.params.id);
    if (!jd) return res.status(404).json({ error: '未找到指定 JD' });

    const {
      title,
      department,
      level,
      location,
      responsibilities,
      requirements,
      keyDimensions,
      questions,
      changeNote,
    } = req.body ?? {};

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: '职位名称不能为空' });
    }

    const normalizedQuestions: InterviewQuestion[] = Array.isArray(questions)
      ? questions
          .filter((q) => q && typeof q.prompt === 'string' && q.prompt.trim())
          .map((q, idx) => ({
            id: q.id || makeId('q'),
            order: idx + 1,
            category: q.category || '专业能力',
            prompt: q.prompt.trim(),
            evaluationPoints: (q.evaluationPoints || '').trim(),
            suggestedDurationSec: Math.max(30, Math.min(300, Number(q.suggestedDurationSec) || 90)),
          }))
      : jd.questions;

    const dims: string[] = Array.isArray(keyDimensions)
      ? keyDimensions.map((d) => String(d).trim()).filter(Boolean)
      : jd.keyDimensions;

    // Detect if screening-relevant JD content or questions changed -> bump version snapshot to protect historical records
    const coreChanged =
      jd.title !== title.trim() ||
      jd.responsibilities !== String(responsibilities ?? jd.responsibilities).trim() ||
      jd.requirements !== String(requirements ?? jd.requirements).trim() ||
      JSON.stringify(jd.questions) !== JSON.stringify(normalizedQuestions) ||
      JSON.stringify(jd.keyDimensions) !== JSON.stringify(dims);

    const now = new Date().toISOString();
    jd.title = title.trim();
    jd.department = String(department ?? jd.department).trim();
    jd.level = String(level ?? jd.level).trim();
    jd.location = String(location ?? jd.location).trim();
    jd.responsibilities = String(responsibilities ?? jd.responsibilities).trim();
    jd.requirements = String(requirements ?? jd.requirements).trim();
    jd.keyDimensions = dims;
    jd.questions = normalizedQuestions;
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
        changeNote: String(changeNote || '更新岗位要求或面试题目，保留历史版本快照').trim(),
      });
    }

    saveStore(store);
    res.json({ jd, versionBumped: coreChanged });
  });

  // Guideline compliant: Separate enable/disable toggle from edit form
  app.patch('/api/jds/:id/status', (req, res) => {
    const store = loadStore();
    const jd = store.jds.find((j) => j.id === req.params.id);
    if (!jd) return res.status(404).json({ error: '未找到指定 JD' });

    const status = req.body?.status;
    if (status !== 'active' && status !== 'inactive') {
      return res.status(400).json({ error: '无效的状态值' });
    }
    jd.status = status;
    jd.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ jd });
  });

  // =========================================================================
  // 3. US-02: Continuous Resume Batch Upload & Recovery
  // =========================================================================
  app.post('/api/jds/:id/batches', (req, res) => {
    const store = loadStore();
    const jd = store.jds.find((j) => j.id === req.params.id);
    if (!jd) return res.status(404).json({ error: '未找到指定 JD' });

    const { label, uploadedBy, files } = req.body ?? {};
    if (!Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ error: '请至少上传一份简历文件或粘贴简历内容' });
    }
    if (files.length > 50) {
      return res.status(400).json({ error: '单次上传最多支持 50 份简历' });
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

    for (const item of files) {
      const fileName = String(item?.fileName || '未命名简历.txt').trim();
      const rawText = String(item?.content || '').trim();
      const fileSizeBytes = Number(item?.fileSizeBytes) || Buffer.byteLength(rawText, 'utf-8');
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
              operator: String(uploadedBy || 'Amei (HRBP)'),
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

      // Duplicate detection across previous batches of this JD
      const dup = existingJdCandidates.find(
        (c) =>
          c.parseStatus === 'parsed' &&
          ((extracted.email && c.email && c.email.toLowerCase() === extracted.email.toLowerCase()) ||
            (extracted.phone && c.phone && c.phone.replace(/\D/g, '') === extracted.phone.replace(/\D/g, '')) ||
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
            operator: String(uploadedBy || 'Amei (HRBP)'),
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
      label: String(label || `${jd.title} 第 ${sameJdBatches.length + 1} 批简历`).trim(),
      uploadedBy: String(uploadedBy || 'Amei (HRBP)').trim(),
      uploadedAt: now,
      status: failedCount > 0 ? 'partial_failed' : 'completed',
      totalCount: files.length,
      parsedCount,
      failedCount,
    };

    store.batches.unshift(newBatch);
    store.candidates.unshift(...createdCandidates);
    saveStore(store);

    res.status(201).json({
      batch: newBatch,
      candidates: createdCandidates,
    });
  });

  app.post('/api/candidates/:id/retry-parse', (req, res) => {
    const store = loadStore();
    const cand = store.candidates.find((c) => c.id === req.params.id);
    if (!cand) return res.status(404).json({ error: '未找到该候选人记录' });

    const { rawText, operator } = req.body ?? {};
    const text = String(rawText || '').trim();
    if (text.length < 20) {
      return res.status(400).json({ error: '补充的简历文本至少需要 20 个字符才能完成解析' });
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
      operator: String(operator || 'Amei (HRBP)'),
      note: '已补充文本并重新解析成功，进入待 AI 预检状态',
      timestamp: now,
    });

    // Update parent batch counters
    const batch = store.batches.find((b) => b.id === cand.batchId);
    if (batch) {
      const batchCands = store.candidates.filter((c) => c.batchId === batch.id);
      batch.parsedCount = batchCands.filter((c) => c.parseStatus === 'parsed').length;
      batch.failedCount = batchCands.filter((c) => c.parseStatus === 'failed').length;
      batch.status = batch.failedCount > 0 ? 'partial_failed' : 'completed';
    }

    saveStore(store);
    res.json({ candidate: cand, batch });
  });

  // =========================================================================
  // 4. US-03: AI Resume Pre-Screening & Human Override
  // =========================================================================
  app.post('/api/candidates/:id/screen', async (req, res) => {
    const store = loadStore();
    const cand = store.candidates.find((c) => c.id === req.params.id);
    if (!cand) return res.status(404).json({ error: '未找到该候选人记录' });
    if (cand.parseStatus !== 'parsed') {
      return res.status(400).json({ error: '该简历尚未解析成功，请先修复解析后再执行 AI 预检' });
    }

    const jd = store.jds.find((j) => j.id === cand.jdId);
    if (!jd) return res.status(404).json({ error: '未找到关联的 JD' });
    const snapshot = findJdSnapshot(jd, cand.jdVersion);

    try {
      const result = await screenResumeWithAI(snapshot, cand);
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
      res.json({ candidate: cand });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI 预检请求失败';
      const now = new Date().toISOString();
      cand.aiStatus = 'failed';
      cand.aiError = msg;
      cand.auditLogs.push({
        id: makeId('log'),
        action: 'AI 简历预检失败',
        operator: '系统 AI 初筛',
        note: msg,
        timestamp: now,
        nextState: 'failed',
      });
      saveStore(store);
      res.status(502).json({ error: msg, candidate: cand });
    }
  });

  app.post('/api/batches/:batchId/screen-all', async (req, res) => {
    const store = loadStore();
    const batch = store.batches.find((b) => b.id === req.params.batchId);
    if (!batch) return res.status(404).json({ error: '未找到指定批次' });

    const jd = store.jds.find((j) => j.id === batch.jdId);
    if (!jd) return res.status(404).json({ error: '未找到关联 JD' });
    const snapshot = findJdSnapshot(jd, batch.jdVersion);

    const targets = store.candidates.filter(
      (c) =>
        c.batchId === batch.id &&
        c.parseStatus === 'parsed' &&
        (c.aiStatus === 'pending' || c.aiStatus === 'failed')
    );

    if (targets.length === 0) {
      return res.json({ processed: 0, succeeded: 0, failed: 0, candidates: [] });
    }

    let succeeded = 0;
    let failed = 0;
    let lastError = '';

    for (const cand of targets) {
      try {
        const result = await screenResumeWithAI(snapshot, cand);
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
          action: '批量 AI 简历预检',
          operator: '系统 AI 初筛',
          note: `基于 JD ${snapshot.version} 完成预检：${result.aiStatus === 'recommend_pass' ? '建议通过' : '建议不通过'}`,
          timestamp: now,
          nextState: result.aiStatus,
        });
        succeeded += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI 预检失败';
        lastError = msg;
        const now = new Date().toISOString();
        cand.aiStatus = 'failed';
        cand.aiError = msg;
        cand.auditLogs.push({
          id: makeId('log'),
          action: '批量 AI 预检失败',
          operator: '系统 AI 初筛',
          note: msg,
          timestamp: now,
          nextState: 'failed',
        });
        failed += 1;
      }
    }

    saveStore(store);
    res.json({
      processed: targets.length,
      succeeded,
      failed,
      lastError: lastError || undefined,
      candidates: targets,
    });
  });

  app.post('/api/candidates/:id/human-review', (req, res) => {
    const store = loadStore();
    const cand = store.candidates.find((c) => c.id === req.params.id);
    if (!cand) return res.status(404).json({ error: '未找到该候选人记录' });

    const { decision, note, operator } = req.body ?? {};
    if (decision !== 'approved' && decision !== 'rejected' && decision !== 'override_pass') {
      return res.status(400).json({ error: '无效的人工结论类型' });
    }

    const cleanNote = String(note || '').trim();
    if (decision === 'override_pass' && !cleanNote) {
      return res.status(400).json({ error: '人工改判放行时必须填写改判原因以便留痕审计' });
    }

    const prev = cand.humanDecision;
    const now = new Date().toISOString();
    const op = String(operator || 'Amei (HRBP)').trim();

    cand.humanDecision = decision;
    cand.humanNote = cleanNote || (decision === 'approved' ? '人工确认通过初筛' : '人工复核淘汰');
    cand.humanReviewedBy = op;
    cand.humanReviewedAt = now;

    const actionLabel =
      decision === 'override_pass'
        ? '人工改判放行'
        : decision === 'approved'
          ? '人工确认通过'
          : '人工复核淘汰';

    cand.auditLogs.push({
      id: makeId('log'),
      action: actionLabel,
      operator: op,
      note: cand.humanNote,
      timestamp: now,
      previousState: prev,
      nextState: decision,
    });

    saveStore(store);
    res.json({ candidate: cand });
  });

  app.post('/api/candidates/batch-approve', (req, res) => {
    const store = loadStore();
    const { candidateIds, operator, note } = req.body ?? {};
    if (!Array.isArray(candidateIds) || candidateIds.length === 0) {
      return res.status(400).json({ error: '请先选择需要批量确认的候选人' });
    }

    const now = new Date().toISOString();
    const op = String(operator || 'Amei (HRBP)').trim();
    const updated: CandidateResume[] = [];

    for (const id of candidateIds) {
      const cand = store.candidates.find((c) => c.id === id);
      if (!cand) continue;
      // Guardrail: Batch-approve only confirms AI recommend_pass items; AI recommend_reject requires explicit individual override with reason!
      if (cand.aiStatus !== 'recommend_pass') continue;
      const prev = cand.humanDecision;
      cand.humanDecision = 'approved';
      cand.humanNote = String(note || '批量确认 AI 建议通过').trim();
      cand.humanReviewedBy = op;
      cand.humanReviewedAt = now;
      cand.auditLogs.push({
        id: makeId('log'),
        action: '批量确认通过',
        operator: op,
        note: cand.humanNote,
        timestamp: now,
        previousState: prev,
        nextState: 'approved',
      });
      updated.push(cand);
    }

    saveStore(store);
    res.json({ updatedCount: updated.length, candidates: updated });
  });

  // =========================================================================
  // 5. US-04: Interview Invitations & Link Management
  // =========================================================================
  app.post('/api/invitations/batch-create', (req, res) => {
    const store = loadStore();
    const { candidateIds, validHours, reconnectWindowMin, createdBy } = req.body ?? {};

    if (!Array.isArray(candidateIds) || candidateIds.length === 0) {
      return res.status(400).json({ error: '请先勾选需要生成面试链接的候选人' });
    }

    const hours = Math.max(1, Math.min(168, Number(validHours) || 24));
    const reconnectMin = Math.max(5, Math.min(60, Number(reconnectWindowMin) || 15));
    const op = String(createdBy || 'Amei (HRBP)').trim();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + hours * 3600 * 1000).toISOString();

    const created: InterviewInvitation[] = [];
    const skipped: Array<{ candidateId: string; reason: string }> = [];

    for (const id of candidateIds) {
      const cand = store.candidates.find((c) => c.id === id);
      if (!cand) {
        skipped.push({ candidateId: id, reason: '候选人不存在' });
        continue;
      }
      // Strict US-03/04 gate: Only human-approved or human-override-pass candidates can receive an invite!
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
    res.status(201).json({ invitations: created, skipped });
  });

  app.post('/api/invitations/:id/revoke', (req, res) => {
    const store = loadStore();
    const inv = store.invitations.find((i) => i.id === req.params.id);
    if (!inv) return res.status(404).json({ error: '未找到该邀请记录' });

    if (inv.status === 'completed') {
      return res.status(400).json({ error: '已完成的面试链接不可撤销' });
    }

    inv.status = 'revoked';
    inv.revokedAt = new Date().toISOString();
    inv.revokedBy = String(req.body?.operator || 'Amei (HRBP)');
    saveStore(store);
    res.json({ invitation: inv });
  });

  app.post('/api/invitations/:id/reissue', (req, res) => {
    const store = loadStore();
    const oldInv = store.invitations.find((i) => i.id === req.params.id);
    if (!oldInv) return res.status(404).json({ error: '未找到原邀请记录' });

    if (oldInv.status === 'pending' || oldInv.status === 'in_progress' || oldInv.status === 'interrupted') {
      oldInv.status = 'revoked';
      oldInv.revokedAt = new Date().toISOString();
      oldInv.revokedBy = String(req.body?.operator || 'Amei (HRBP)');
    }

    const hours = Math.max(1, Math.min(168, Number(req.body?.validHours) || oldInv.validHours || 24));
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
    res.status(201).json({ invitation: newInv, previousInvitation: oldInv });
  });

  // =========================================================================
  // 6. US-05 & US-06: Candidate-Scoped Interview Flow (Token Isolated)
  // =========================================================================
  app.get('/api/interview/:token', (req, res) => {
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === req.params.token);
    if (!inv) {
      return res.status(404).json({
        valid: false,
        code: 'INVALID_TOKEN',
        message: '面试链接无效或不存在，请向 HR 核对最新邀请链接。',
      });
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

    // Candidate-scoped view ONLY — strip HR evaluationPoints and internal screening notes!
    const publicQuestions = (snapshot?.questions || []).map((q) => ({
      id: q.id,
      order: q.order,
      category: q.category,
      prompt: q.prompt,
      suggestedDurationSec: q.suggestedDurationSec,
    }));

    res.json({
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
      questions: publicQuestions,
      answeredQuestionIds: session ? session.answers.map((a) => a.questionId) : [],
      noticeText:
        '本次 AI 第一轮视频面试将采集您的摄像头画面与麦克风语音，并生成逐题文字转写与参考摘要，仅供企业 HR 与业务面试官人工复核使用。AI 仅提供初轮辅助评估，不直接作出最终录用决定。请确保处于安静、光线充足的独立环境。',
    });
  });

  app.post('/api/interview/:token/consent-device', (req, res) => {
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === req.params.token);
    if (!inv) return res.status(404).json({ error: '面试链接无效' });
    syncInvitationExpiration(inv);

    if (inv.status === 'revoked' || inv.status === 'expired' || inv.status === 'completed') {
      return res.status(403).json({ error: '当前链接状态不可进入面试' });
    }

    const { consented, cameraOk, micOk, fallbackDemoMode, deviceSummary } = req.body ?? {};
    if (!consented) {
      return res.status(400).json({ error: '请先阅读并勾选同意面试说明与音视频采集须知' });
    }
    if (!(cameraOk && micOk) && !fallbackDemoMode) {
      return res.status(400).json({ error: '尚未通过摄像头与麦克风权限校验，暂不能开始面试' });
    }

    const now = new Date().toISOString();
    inv.consentedAt = now;
    inv.deviceCheckPassedAt = now;
    inv.deviceSummary = String(
      deviceSummary || (fallbackDemoMode ? '无物理设备体验模式（文本/音频降级）' : '已通过摄像头与麦克风校验')
    );
    saveStore(store);

    res.json({ ok: true, consentedAt: inv.consentedAt, deviceCheckPassedAt: inv.deviceCheckPassedAt });
  });

  app.post('/api/interview/:token/start', (req, res) => {
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === req.params.token);
    if (!inv) return res.status(404).json({ error: '面试链接无效' });
    syncInvitationExpiration(inv);

    if (inv.status === 'revoked' || inv.status === 'expired' || inv.status === 'completed') {
      return res.status(403).json({ error: '当前链接不可启动面试' });
    }
    if (!inv.consentedAt || !inv.deviceCheckPassedAt) {
      return res.status(400).json({ error: '请先完成面试须知确认和设备校验' });
    }

    const now = new Date().toISOString();
    let session = inv.sessionId ? store.sessions.find((s) => s.id === inv.sessionId) : undefined;

    if (!session) {
      session = {
        id: makeId('sess'),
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
        answers: [],
        suspiciousHints: [],
        aiFitSuggestion: 'pending',
        hrReviewStatus: 'pending',
        auditLogs: [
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
    } else if (inv.status === 'interrupted') {
      session.runStatus = 'in_progress';
      session.suspiciousHints.push({
        id: makeId('hint'),
        timestampSec: session.totalDurationSec,
        category: '断线重连',
        detail: '候选人在有效恢复时窗内重新进入并继续面试。',
        severity: 'info',
      });
      session.auditLogs.push({
        id: makeId('slog'),
        action: '断线重连继续面试',
        operator: inv.candidateName,
        note: `从第 ${inv.currentQuestionIndex + 1} 题恢复作答`,
        timestamp: now,
      });
    }

    inv.status = 'in_progress';
    saveStore(store);
    res.json({ sessionId: session.id, currentQuestionIndex: inv.currentQuestionIndex });
  });

  app.post('/api/interview/:token/tts', async (req, res) => {
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === req.params.token);
    if (!inv) return res.status(404).json({ error: '无效的面试链接' });
    syncInvitationExpiration(inv);
    if (inv.status !== 'in_progress' && inv.status !== 'pending') {
      return res.status(403).json({ error: '当前面试状态不可请求语音播报' });
    }

    const questionIndex = Number(req.body?.questionIndex ?? 0);
    const jd = store.jds.find((j) => j.id === inv.jdId);
    const snapshot = jd ? findJdSnapshot(jd, inv.jdVersion) : null;
    const question = snapshot?.questions[questionIndex];
    if (!question) {
      return res.status(404).json({ error: '题目不存在' });
    }

    try {
      const spokenText = `第 ${question.order} 题，${question.category}。${question.prompt}`;
      const audioBase64 = await synthesizeQuestionSpeech(spokenText);
      res.json({ audioBase64, mimeType: 'audio/wav' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '语音播报生成失败';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/interview/:token/answer', async (req, res) => {
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === req.params.token);
    if (!inv || !inv.sessionId) {
      return res.status(404).json({ error: '未找到进行中的面试会话' });
    }
    const session = store.sessions.find((s) => s.id === inv.sessionId);
    if (!session) return res.status(404).json({ error: '面试会话不存在' });

    const {
      questionId,
      startedAtSec,
      endedAtSec,
      durationSec,
      audioBase64,
      audioMimeType,
      videoBase64,
      videoMimeType,
      manualTranscript,
      skipped,
      hints,
    } = req.body ?? {};

    const jd = store.jds.find((j) => j.id === inv.jdId);
    const snapshot = jd ? findJdSnapshot(jd, inv.jdVersion) : null;
    const question = snapshot?.questions.find((q) => q.id === questionId);
    if (!question) return res.status(400).json({ error: '题目 ID 无效' });

    let audioUrl: string | undefined;
    let videoUrl: string | undefined;
    let transcriptText = String(manualTranscript || '').trim();
    let transcriptStatus: TranscriptStatus = skipped ? 'unanswered' : 'transcribed';
    let transcriptConfidence: number | undefined;

    if (videoBase64 && typeof videoBase64 === 'string') {
      try {
        videoUrl = saveBase64Media(videoBase64, String(videoMimeType || 'video/webm'), `vid_${session.id}_${question.order}`);
      } catch {
        // Keep session resilient if media save fails
      }
    }

    if (audioBase64 && typeof audioBase64 === 'string' && !skipped) {
      try {
        audioUrl = saveBase64Media(audioBase64, String(audioMimeType || 'audio/webm'), `aud_${session.id}_${question.order}`);
      } catch {
        // Ignore storage error, still attempt transcription
      }

      try {
        const transcribed = await transcribeAudioWithAI(
          audioBase64,
          String(audioMimeType || 'audio/webm')
        );
        if (transcribed.text) {
          transcriptText = transcriptText
            ? `${transcribed.text}\n（补充说明：${transcriptText}）`
            : transcribed.text;
          transcriptStatus = transcribed.lowConfidence ? 'low_confidence' : 'transcribed';
          transcriptConfidence = transcribed.lowConfidence ? 0.62 : 0.92;
        } else if (!transcriptText) {
          transcriptStatus = 'failed';
          transcriptText = '';
          transcriptConfidence = 0;
        }
      } catch {
        if (!transcriptText) {
          transcriptStatus = 'failed';
          transcriptConfidence = 0;
        } else {
          transcriptStatus = 'low_confidence';
          transcriptConfidence = 0.7;
        }
      }
    } else if (!skipped && !transcriptText) {
      transcriptStatus = 'unanswered';
    }

    const answerRecord: QuestionAnswerRecord = {
      questionId: question.id,
      questionOrder: question.order,
      questionPrompt: question.prompt,
      questionCategory: question.category,
      jdVersion: inv.jdVersion,
      startedAtSec: Math.max(0, Number(startedAtSec) || 0),
      endedAtSec: Math.max(0, Number(endedAtSec) || 0),
      durationSec: Math.max(0, Number(durationSec) || 0),
      transcriptStatus,
      transcriptText,
      transcriptConfidence,
      audioUrl,
      videoUrl,
    };

    const existingIdx = session.answers.findIndex((a) => a.questionId === question.id);
    if (existingIdx >= 0) {
      session.answers[existingIdx] = answerRecord;
    } else {
      session.answers.push(answerRecord);
    }

    if (Array.isArray(hints)) {
      for (const h of hints) {
        if (h && h.category && h.detail) {
          session.suspiciousHints.push({
            id: makeId('hint'),
            timestampSec: Number(h.timestampSec) || answerRecord.startedAtSec,
            category: h.category,
            detail: String(h.detail),
            severity: h.severity === 'warning' ? 'warning' : 'info',
          } as SuspiciousHint);
        }
      }
    }

    session.totalDurationSec = Math.max(session.totalDurationSec, answerRecord.endedAtSec);
    inv.currentQuestionIndex = Math.min(
      (snapshot?.questions.length || 1),
      question.order
    );

    saveStore(store);
    res.json({ answer: answerRecord, nextQuestionIndex: inv.currentQuestionIndex });
  });

  app.post('/api/interview/:token/interrupt', (req, res) => {
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === req.params.token);
    if (!inv || !inv.sessionId) return res.status(404).json({ error: '未找到面试会话' });
    const session = store.sessions.find((s) => s.id === inv.sessionId);
    if (!session) return res.status(404).json({ error: '面试会话不存在' });

    const reason = String(req.body?.reason || '候选人主动暂停或网络中断');
    const now = new Date().toISOString();

    inv.status = 'interrupted';
    session.runStatus = 'interrupted';
    session.suspiciousHints.push({
      id: makeId('hint'),
      timestampSec: session.totalDurationSec,
      category: '异常中断',
      detail: reason,
      severity: 'warning',
    });
    session.auditLogs.push({
      id: makeId('slog'),
      action: '面试中断/暂停',
      operator: inv.candidateName,
      note: `${reason}（可在 ${inv.reconnectWindowMin} 分钟内重连恢复）`,
      timestamp: now,
    });

    saveStore(store);
    res.json({ ok: true, status: inv.status });
  });

  app.post('/api/interview/:token/complete', async (req, res) => {
    const store = loadStore();
    const inv = store.invitations.find((i) => i.token === req.params.token);
    if (!inv || !inv.sessionId) return res.status(404).json({ error: '未找到面试会话' });
    const session = store.sessions.find((s) => s.id === inv.sessionId);
    if (!session) return res.status(404).json({ error: '面试会话不存在' });

    const { fullVideoBase64, fullVideoMimeType, totalDurationSec } = req.body ?? {};
    if (fullVideoBase64 && typeof fullVideoBase64 === 'string') {
      try {
        session.recordingUrl = saveBase64Media(
          fullVideoBase64,
          String(fullVideoMimeType || 'video/webm'),
          `session_${session.id}`
        );
        session.recordingMimeType = String(fullVideoMimeType || 'video/webm');
      } catch {
        // Keep completion working even if recording save exceeds limits
      }
    }

    const jd = store.jds.find((j) => j.id === inv.jdId);
    const snapshot = jd ? findJdSnapshot(jd, inv.jdVersion) : null;

    // Ensure every question in snapshot has an entry (mark missing ones as unanswered)
    if (snapshot) {
      for (const q of snapshot.questions) {
        if (!session.answers.some((a) => a.questionId === q.id)) {
          session.answers.push({
            questionId: q.id,
            questionOrder: q.order,
            questionPrompt: q.prompt,
            questionCategory: q.category,
            jdVersion: inv.jdVersion,
            startedAtSec: session.totalDurationSec,
            endedAtSec: session.totalDurationSec,
            durationSec: 0,
            transcriptStatus: 'unanswered',
            transcriptText: '',
          });
        }
      }
      session.answers.sort((a, b) => a.questionOrder - b.questionOrder);
    }

    const now = new Date().toISOString();
    session.runStatus = 'completed';
    session.endedAt = now;
    if (Number(totalDurationSec) > 0) {
      session.totalDurationSec = Number(totalDurationSec);
    }
    inv.status = 'completed';
    inv.completedAt = now;

    // Run real server-side Gemini AI evaluation for HR review assistance
    if (snapshot) {
      try {
        const evalRes = await evaluateInterviewWithAI(
          snapshot,
          session.answers,
          session.suspiciousHints
        );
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
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI 分析暂未完成';
        session.aiFitSuggestion = 'manual_focus';
        session.aiOverallSummary = `面试已完成并保存记录，但 AI 辅助评估请求异常（${msg}），请直接人工复核原录像与回答转写。`;
      }
    }

    session.auditLogs.push({
      id: makeId('slog'),
      action: '完成 AI 视频面试',
      operator: inv.candidateName,
      note: '面试已结束，专属链接已自动失效，等待 HR 人工复核。',
      timestamp: now,
    });

    saveStore(store);
    res.json({ ok: true, session });
  });

  // =========================================================================
  // 7. HR Interview Review & Per-Question Notes
  // =========================================================================
  app.post('/api/sessions/:id/review', (req, res) => {
    const store = loadStore();
    const session = store.sessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: '未找到面试记录' });

    const { status, comment, operator } = req.body ?? {};
    if (status !== 'pass_to_next' && status !== 'hold' && status !== 'reject') {
      return res.status(400).json({ error: '无效的人工复核结论' });
    }

    const prev = session.hrReviewStatus;
    const now = new Date().toISOString();
    const op = String(operator || 'Amei (HRBP)').trim();

    session.hrReviewStatus = status;
    session.hrReviewComment = String(comment || '').trim();
    session.hrReviewedBy = op;
    session.hrReviewedAt = now;
    session.auditLogs.push({
      id: makeId('slog'),
      action: 'HR 人工复核面试结果',
      operator: op,
      note: session.hrReviewComment || `更新人工复核结论为 ${status}`,
      timestamp: now,
      previousState: prev,
      nextState: status,
    });

    saveStore(store);
    res.json({ session });
  });

  app.patch('/api/sessions/:id/answers/:questionId', (req, res) => {
    const store = loadStore();
    const session = store.sessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: '未找到面试记录' });

    const answer = session.answers.find((a) => a.questionId === req.params.questionId);
    if (!answer) return res.status(404).json({ error: '未找到对应题目回答记录' });

    if (typeof req.body?.hrNote === 'string') {
      answer.hrNote = req.body.hrNote.trim();
    }
    if (
      req.body?.hrTag === '亮点' ||
      req.body?.hrTag === '待确认' ||
      req.body?.hrTag === '存疑' ||
      req.body?.hrTag === ''
    ) {
      answer.hrTag = req.body.hrTag;
    }

    saveStore(store);
    res.json({ answer });
  });

  // =========================================================================
  // 8. Safe Media Playback Endpoint (Strict Path Confinement)
  // =========================================================================
  app.get('/api/media/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!SAFE_MEDIA_FILENAME.test(filename)) {
      return res.status(400).json({ error: '非法文件名' });
    }
    const resolved = path.resolve(MEDIA_DIR, filename);
    if (!resolved.startsWith(MEDIA_DIR + path.sep)) {
      return res.status(403).json({ error: '拒绝访问' });
    }
    if (!fs.existsSync(resolved)) {
      return res.status(404).json({ error: '媒体文件不存在' });
    }
    res.sendFile(resolved);
  });

  // =========================================================================
  // 9. Vite Dev Middleware / Production Static Assets
  // =========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI-Interview server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AI-Interview server:', err);
  process.exit(1);
});

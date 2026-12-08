import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Columns2,
  ListOrdered,
  Search,
} from 'lucide-react';
import { ActionBadge } from '../../components/ui/badge/ActionBadge';
import { Badge } from '../../components/ui/badge/Badge';
import { TableActionButton } from '../../components/ui/button/TableActionButton';
import { HelpTip } from '../../components/ui/popover/HelpTip';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { useToast } from '../../context/ToastContext';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { api } from '../../lib/api';
import { formatDateTime, formatDuration, formatShortTime } from '../../lib/format';
import type {
  InterviewSession,
  QuestionAnswerRecord,
  SessionQuestionPlan,
  SessionQuestionPlanItem,
} from '../../types/interview';

interface InterviewReviewsPageProps {
  sessions: InterviewSession[];
  initialSessionId?: string;
  listResetKey?: number;
  onActiveSessionChange?: (session: InterviewSession | null) => void;
  onRefresh: () => Promise<void>;
  onOpenCompare: (jdId: string, version: string, questionId?: string) => void;
}

/**
 * Verifies that every ordered group drawn in this session plan is complete,
 * contiguous, and strictly preserves HR-configured intra-group order (1..K).
 */
function verifyPlanGroupIntegrity(plan: SessionQuestionPlan): {
  hasGroups: boolean;
  valid: boolean;
} {
  const groupBuckets = new Map<string, { expectedSize: number; indices: number[]; orders: number[] }>();
  plan.items.forEach((item, idx) => {
    if (item.sourceType === 'ordered_group' && item.groupId) {
      const existing = groupBuckets.get(item.groupId) || {
        expectedSize: item.groupSize || 0,
        indices: [],
        orders: [],
      };
      existing.indices.push(idx);
      existing.orders.push(item.groupOrder || 0);
      groupBuckets.set(item.groupId, existing);
    }
  });

  if (groupBuckets.size === 0) {
    return { hasGroups: false, valid: true };
  }

  for (const [, bucket] of groupBuckets) {
    if (bucket.orders.length !== bucket.expectedSize) return { hasGroups: true, valid: false };
    for (let i = 0; i < bucket.orders.length; i++) {
      if (bucket.orders[i] !== i + 1) return { hasGroups: true, valid: false };
      if (i > 0 && bucket.indices[i] !== bucket.indices[i - 1] + 1) {
        return { hasGroups: true, valid: false };
      }
    }
  }
  return { hasGroups: true, valid: true };
}

type PlanDisplayBlock =
  | { kind: 'standalone'; item: SessionQuestionPlanItem }
  | { kind: 'group'; groupId: string; groupTitle: string; groupSize: number; items: SessionQuestionPlanItem[] };

function groupPlanItemsForDisplay(items: SessionQuestionPlanItem[]): PlanDisplayBlock[] {
  const blocks: PlanDisplayBlock[] = [];
  for (const item of items) {
    if (item.sourceType === 'ordered_group' && item.groupId) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.kind === 'group' && prev.groupId === item.groupId) {
        prev.items.push(item);
      } else {
        blocks.push({
          kind: 'group',
          groupId: item.groupId,
          groupTitle: item.groupTitle || '有序题组',
          groupSize: item.groupSize || 1,
          items: [item],
        });
      }
    } else {
      blocks.push({ kind: 'standalone', item });
    }
  }
  return blocks;
}

export function InterviewReviewsPage({
  sessions,
  initialSessionId,
  listResetKey,
  onActiveSessionChange,
  onRefresh,
  onOpenCompare,
}: InterviewReviewsPageProps) {
  const toast = useToast();
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'pending' | 'reviewed' | 'interrupted'>('all');
  const [detailSessionId, setDetailSessionId] = useState<string | null>(initialSessionId || null);

  const [hrDecision, setHrDecision] = useState<'pass_to_next' | 'hold' | 'reject'>('pass_to_next');
  const [hrComment, setHrComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [showAuditLogs, setShowAuditLogs] = useState(false);
  const [showPlanTrace, setShowPlanTrace] = useState(false);

  const [editingNoteQId, setEditingNoteQId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [tagDraft, setTagDraft] = useState<'亮点' | '待确认' | '存疑' | ''>('');

  useEffect(() => {
    if (initialSessionId) setDetailSessionId(initialSessionId);
  }, [initialSessionId]);

  useEffect(() => {
    if (listResetKey && listResetKey > 0) {
      setDetailSessionId(null);
    }
  }, [listResetKey]);

  const filteredSessions = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return sessions.filter((s) => {
      if (reviewFilter === 'pending' && s.hrReviewStatus !== 'pending') return false;
      if (reviewFilter === 'reviewed' && s.hrReviewStatus === 'pending') return false;
      if (reviewFilter === 'interrupted' && s.runStatus !== 'interrupted' && s.runStatus !== 'failed')
        return false;
      if (!q) return true;
      return (
        s.candidateName.toLowerCase().includes(q) ||
        s.jdTitle.toLowerCase().includes(q) ||
        s.batchCode.toLowerCase().includes(q) ||
        (s.questionPlan?.planId || '').toLowerCase().includes(q)
      );
    });
  }, [sessions, debouncedSearch, reviewFilter]);

  const activeSession = useMemo(
    () => (detailSessionId ? sessions.find((s) => s.id === detailSessionId) || null : null),
    [sessions, detailSessionId]
  );

  useEffect(() => {
    onActiveSessionChange?.(activeSession);
  }, [activeSession, onActiveSessionChange]);

  useEffect(() => {
    if (activeSession) {
      setHrDecision(
        activeSession.hrReviewStatus === 'pending' ? 'pass_to_next' : activeSession.hrReviewStatus
      );
      setHrComment(activeSession.hrReviewComment || '');
      setShowAuditLogs(false);
      setShowPlanTrace(false);
    }
  }, [activeSession?.id]);

  const handleSaveHRReview = async () => {
    if (!activeSession) return;
    setSavingReview(true);
    try {
      await api.reviewInterviewSession(activeSession.id, {
        status: hrDecision,
        comment: hrComment.trim(),
        operator: 'Amei (HRBP)',
      });
      await onRefresh();
      toast.success(`已保存对 ${activeSession.candidateName} 的复核结论`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingReview(false);
    }
  };

  const handleSaveAnswerNote = async (qId: string) => {
    if (!activeSession) return;
    try {
      await api.updateAnswerNote(activeSession.id, qId, {
        hrNote: noteDraft,
        hrTag: tagDraft,
      });
      await onRefresh();
      setEditingNoteQId(null);
      toast.success('已保存单题标注');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败');
    }
  };

  const renderRunStatus = (st: InterviewSession['runStatus']) => {
    switch (st) {
      case 'completed':
        return <Badge color="success">已完成</Badge>;
      case 'interrupted':
        return <Badge color="warning">中途中断</Badge>;
      case 'failed':
        return <Badge color="error">异常失败</Badge>;
      case 'in_progress':
        return <Badge color="brand">面试中</Badge>;
    }
  };

  const renderAiFit = (fit: InterviewSession['aiFitSuggestion']) => {
    switch (fit) {
      case 'recommend_next':
        return <Badge color="success">建议复试</Badge>;
      case 'manual_focus':
        return <Badge color="warning">重点复核</Badge>;
      case 'not_recommend':
        return <Badge color="error">暂不推进</Badge>;
      default:
        return <Badge color="gray">待分析</Badge>;
    }
  };

  const renderHRReview = (st: InterviewSession['hrReviewStatus']) => {
    switch (st) {
      case 'pending':
        return <Badge color="gray">待复核</Badge>;
      case 'pass_to_next':
        return <Badge color="brand">推进复试</Badge>;
      case 'hold':
        return <Badge color="warning">暂存待定</Badge>;
      case 'reject':
        return <Badge color="error">复核淘汰</Badge>;
    }
  };

  const renderTranscriptBadge = (a: QuestionAnswerRecord) => {
    switch (a.transcriptStatus) {
      case 'transcribed':
        return <Badge color="success">已转写</Badge>;
      case 'low_confidence':
        return <Badge color="warning">低置信度</Badge>;
      case 'failed':
        return <Badge color="error">转写失败</Badge>;
      case 'unanswered':
        return <Badge color="gray">未作答</Badge>;
      case 'interrupted':
        return <Badge color="warning">中断</Badge>;
    }
  };

  const activePlan = activeSession?.questionPlan;
  const planIntegrity = activePlan ? verifyPlanGroupIntegrity(activePlan) : null;
  const planBlocks = activePlan ? groupPlanItemsForDisplay(activePlan.items) : [];

  return (
    <div className="space-y-5">
      {!activeSession ? (
        /* ==================== Page 1: Interview Reviews List ==================== */
        <section className="rounded-lg border border-[#e4e7ec] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaecf0] px-5 py-3.5">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-semibold text-[#101828]">AI 面试复核列表</h2>
              <HelpTip content="区分完成、中断与异常状态；详情页展示本场实际抽中并锁定的题单（含题组顺序与追溯信息），AI 建议与行为线索仅供人工复核参考。" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#98a2b3]" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="搜索候选人、职位或题单号"
                  className="w-[195px] rounded-lg border border-[#d0d5dd] bg-white py-1.5 pr-3 pl-8 text-[12.5px] focus:border-[#465fff] focus:outline-none"
                />
              </div>

              <div className="flex items-center rounded-lg border border-[#d0d5dd] bg-[#f9fafb] p-0.5 text-[12px]">
                {(
                  [
                    ['all', '全部'],
                    ['pending', '待复核'],
                    ['reviewed', '已复核'],
                    ['interrupted', '中断/异常'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setReviewFilter(val)}
                    className={`rounded-md px-2.5 py-1 font-medium whitespace-nowrap ${
                      reviewFilter === val
                        ? 'bg-white text-[#101828] shadow-xs'
                        : 'text-[#667085] hover:text-[#101828]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>候选人</TableHead>
                  <TableHead>职位 / 本场题单</TableHead>
                  <TableHead>运行态</TableHead>
                  <TableHead>AI 建议</TableHead>
                  <TableHead>行为线索</TableHead>
                  <TableHead>人工结论</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSessions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-[#667085]">
                      暂无匹配的面试记录
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredSessions.map((sess) => (
                    <TableRow key={sess.id} onClick={() => setDetailSessionId(sess.id)}>
                      <TableCell className="whitespace-nowrap">
                        <div className="font-medium text-[#101828]">{sess.candidateName}</div>
                        <div className="text-[11.5px] text-[#98a2b3] tabular-nums">
                          {formatShortTime(sess.startedAt)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="max-w-[230px] truncate">{sess.jdTitle}</div>
                        <div className="font-mono text-[12px] text-[#98a2b3] tabular-nums">
                          {sess.jdVersion}
                          {sess.questionPlan
                            ? ` · ${sess.questionPlan.planId} (${sess.questionPlan.items.length}题)`
                            : ` · ${sess.batchCode}`}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {renderRunStatus(sess.runStatus)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {renderAiFit(sess.aiFitSuggestion)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {sess.suspiciousHints.length > 0 ? (
                          <Badge color="warning">{sess.suspiciousHints.length} 条</Badge>
                        ) : (
                          <span className="text-[12.5px] text-[#98a2b3]">无</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {renderHRReview(sess.hrReviewStatus)}
                      </TableCell>
                      <TableCell
                        className="whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <TableActionButton
                          variant="primary"
                          onClick={() => setDetailSessionId(sess.id)}
                        >
                          复核
                        </TableActionButton>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </section>
      ) : (
        /* ==================== Page 2: Focused Review Detail Page ==================== */
        <div className="space-y-5">
          {/* Unified Compact Header Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e4e7ec] bg-white px-5 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setDetailSessionId(null)}
                aria-label="返回面试复核列表"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#d0d5dd] bg-white text-[#475467] hover:bg-[#f9fafb] hover:text-[#101828]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-[16px] font-semibold text-[#101828]">
                    {activeSession.candidateName}
                  </h1>
                  {renderRunStatus(activeSession.runStatus)}
                  {renderHRReview(activeSession.hrReviewStatus)}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[#667085] tabular-nums">
                  <span>{activeSession.jdTitle}</span>
                  <span>·</span>
                  <span>{activeSession.jdVersion}</span>
                  <span>·</span>
                  <span>{activeSession.batchCode}</span>
                  <span>·</span>
                  <span>时长 {formatDuration(activeSession.totalDurationSec)}</span>
                </div>
              </div>
            </div>

            <ActionBadge
              onClick={() =>
                onOpenCompare(
                  activeSession.jdId,
                  activeSession.jdVersion,
                  activeSession.answers[0]?.questionId || activePlan?.items[0]?.questionId
                )
              }
            >
              <Columns2 className="h-3.5 w-3.5" />
              同题横向对比
            </ActionBadge>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Left 7 cols: Video + Actual Session Question Plan + Per-Question Records */}
            <div className="space-y-5 xl:col-span-7">
              <section className="rounded-lg border border-[#e4e7ec] bg-white p-4">
                <div className="mb-3 flex items-center gap-1.5">
                  <h3 className="text-[14px] font-semibold text-[#101828]">原声录像回放</h3>
                  <HelpTip content="直接保留面试原声视频作为人工核对依据，不以 AI 摘要替代原始记录。" />
                </div>

                <video
                  key={activeSession.id}
                  src={activeSession.recordingUrl || '/assets/sample-interview.mp4'}
                  controls
                  playsInline
                  preload="metadata"
                  className="aspect-video w-full rounded-lg border border-[#e4e7ec] bg-[#111827]"
                />
              </section>

              {/* Actual Drawn Question Plan Card (TASK-002 · AIIV-01) */}
              {activePlan && (
                <section className="rounded-lg border border-[#e4e7ec] bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eaecf0] px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <ListOrdered className="h-4 w-4 text-[#465fff]" />
                      <h3 className="text-[14.5px] font-semibold text-[#101828]">
                        本场实际题单 ({activePlan.items.length})
                      </h3>
                      <HelpTip content="本场面试开场时从职位可用题库中随机抽取并锁定的实际题单（并非职位下配置的全部题）。强依赖题组整体抽取并严格按组内顺序提问，独立题可随对话调整顺序，断线重连恢复原题单不重抽。注：抽题数量与配额等默认规则仍在 AIIV-01 待拍板。" />
                      {planIntegrity?.hasGroups && (
                        <Badge color={planIntegrity.valid ? 'success' : 'error'}>
                          {planIntegrity.valid ? '完整题组 · 顺序一致' : '题组顺序异常'}
                        </Badge>
                      )}
                      {activePlan.reconnectRestoredCount > 0 && (
                        <Badge color="brand">
                          重连恢复 {activePlan.reconnectRestoredCount} 次 · 未重抽
                        </Badge>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowPlanTrace((v) => !v)}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#667085] hover:text-[#101828]"
                    >
                      追溯信息
                      {showPlanTrace ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Compact Summary & Collapsible Traceability Metadata */}
                  <div className="border-b border-[#eaecf0] bg-[#f9fafb] px-5 py-2.5 text-[12px] text-[#475467]">
                    <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                      <span>
                        题单 <strong className="font-mono text-[#101828]">{activePlan.planId}</strong>
                        <span className="mx-1.5 text-[#98a2b3]">·</span>
                        抽中 {activePlan.drawnGroupCount} 个有序题组 + {activePlan.drawnStandaloneCount} 道独立题
                      </span>
                      <span className="text-[#667085]">
                        职位题库共 {activePlan.poolStandaloneCount} 独立 / {activePlan.poolGroupCount} 题组
                      </span>
                    </div>

                    {showPlanTrace && (
                      <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-[#eaecf0] pt-2.5 text-[11.5px] sm:grid-cols-3">
                        <div>
                          <span className="text-[#98a2b3]">职位配置：</span>
                          <span className="font-mono text-[#1d2939]">
                            {activePlan.jdCode} ({activePlan.jdVersion})
                          </span>
                        </div>
                        <div>
                          <span className="text-[#98a2b3]">候选人：</span>
                          <span className="text-[#1d2939]">
                            {activePlan.candidateName} ({activePlan.candidateId})
                          </span>
                        </div>
                        <div>
                          <span className="text-[#98a2b3]">会话 ID：</span>
                          <span className="font-mono text-[#1d2939]">{activePlan.sessionId}</span>
                        </div>
                        <div>
                          <span className="text-[#98a2b3]">生成时间：</span>
                          <span className="font-mono text-[#1d2939] tabular-nums">
                            {formatDateTime(activePlan.generatedAt)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#98a2b3]">重连恢复：</span>
                          <span className="text-[#1d2939] tabular-nums">
                            {activePlan.reconnectRestoredCount} 次
                            {activePlan.lastRestoredAt
                              ? ` (${formatShortTime(activePlan.lastRestoredAt)})`
                              : ''}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#98a2b3]">抽题规则：</span>
                          <span className="text-[#667085]">AIIV-01 待拍板</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Ordered Drawn Plan Items */}
                  <div className="space-y-2.5 p-4 sm:px-5">
                    {planBlocks.map((block) => {
                      if (block.kind === 'standalone') {
                        const item = block.item;
                        const answered = activeSession.answers.some(
                          (a) =>
                            a.questionId === item.questionId &&
                            a.transcriptStatus !== 'unanswered'
                        );
                        return (
                          <div
                            key={`${item.sequence}-${item.questionId}`}
                            className="flex items-start justify-between gap-3 rounded-lg border border-[#eaecf0] px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                                <span className="font-mono font-semibold text-[#465fff] tabular-nums">
                                  #{item.sequence}
                                </span>
                                <Badge color="gray">独立题</Badge>
                                <span className="text-[#667085]">{item.category}</span>
                                <span className="text-[11.5px] text-[#98a2b3]">· 顺序可随对话调整</span>
                              </div>
                              <div className="mt-1 text-[12.5px] text-[#1d2939]">{item.prompt}</div>
                            </div>
                            <div className="flex shrink-0 flex-col items-end gap-1">
                              {answered ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              ) : (
                                <span className="text-[11.5px] text-[#98a2b3]">待作答</span>
                              )}
                              <span className="font-mono text-[11px] text-[#98a2b3]">
                                {item.questionId}
                              </span>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={`${block.groupId}-${block.items[0]?.sequence}`}
                          className="overflow-hidden rounded-lg border border-[#d9e1ff] bg-[#f8faff]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e0e7ff] px-3.5 py-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge color="brand">有序题组</Badge>
                              <span className="text-[12.5px] font-semibold text-[#101828]">
                                {block.groupTitle}
                              </span>
                            </div>
                            <span className="font-mono text-[11.5px] text-[#465fff] tabular-nums">
                              完整抽取 · 组内严序 1→{block.groupSize}
                            </span>
                          </div>

                          <div className="divide-y divide-[#eaecf0] bg-white">
                            {block.items.map((item) => {
                              const answered = activeSession.answers.some(
                                (a) =>
                                  a.questionId === item.questionId &&
                                  a.transcriptStatus !== 'unanswered'
                              );
                              return (
                                <div
                                  key={`${item.sequence}-${item.questionId}`}
                                  className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                                >
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                                      <span className="font-mono font-semibold text-[#465fff] tabular-nums">
                                        #{item.sequence}
                                      </span>
                                      <span className="rounded bg-[#eef2ff] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#465fff] tabular-nums">
                                        组内 {item.groupOrder}/{item.groupSize}
                                      </span>
                                      <span className="text-[#667085]">{item.category}</span>
                                    </div>
                                    <div className="mt-1 text-[12.5px] text-[#1d2939]">
                                      {item.prompt}
                                    </div>
                                  </div>
                                  <div className="flex shrink-0 flex-col items-end gap-1">
                                    {answered ? (
                                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                    ) : (
                                      <span className="text-[11.5px] text-[#98a2b3]">待作答</span>
                                    )}
                                    <span className="font-mono text-[11px] text-[#98a2b3]">
                                      {item.questionId}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="rounded-lg border border-[#e4e7ec] bg-white">
                <div className="flex items-center gap-1.5 border-b border-[#eaecf0] px-5 py-3.5">
                  <h3 className="text-[14.5px] font-semibold text-[#101828]">
                    逐题回答记录 ({activeSession.answers.length})
                  </h3>
                  <HelpTip content="逐题关联本场实际抽中的题目来源、作答时间点与原始转写；未答、中断或转写失败项不混同为低分。" />
                </div>

                <div className="divide-y divide-[#eaecf0]">
                  {activeSession.answers.length === 0 ? (
                    <div className="p-6 text-center text-[13px] text-[#667085]">
                      暂未提交任何题目回答
                    </div>
                  ) : (
                    activeSession.answers.map((ans) => (
                      <div key={ans.questionId} className="space-y-2.5 p-4 sm:px-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[13px] font-semibold text-[#465fff] tabular-nums">
                              #{ans.questionOrder}
                            </span>
                            {ans.sourceType === 'ordered_group' ? (
                              <Badge color="brand">
                                题组 {ans.groupOrder}/{ans.groupSize}
                              </Badge>
                            ) : (
                              <Badge color="gray">独立题</Badge>
                            )}
                            <span className="text-[12px] text-[#667085]">
                              {ans.questionCategory}
                            </span>
                            {renderTranscriptBadge(ans)}
                            {ans.hrTag && (
                              <Badge
                                color={
                                  ans.hrTag === '亮点'
                                    ? 'success'
                                    : ans.hrTag === '存疑'
                                      ? 'error'
                                      : 'warning'
                                }
                              >
                                {ans.hrTag}
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span className="inline-flex items-center gap-1 font-mono text-[11.5px] text-[#667085] tabular-nums">
                              <Clock className="h-3 w-3" />
                              {formatDuration(ans.startedAtSec)}–{formatDuration(ans.endedAtSec)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteQId(
                                  editingNoteQId === ans.questionId ? null : ans.questionId
                                );
                                setNoteDraft(ans.hrNote || '');
                                setTagDraft(ans.hrTag || '');
                              }}
                              className="text-[12px] font-medium text-[#465fff] hover:underline"
                            >
                              {ans.hrNote || ans.hrTag ? '编辑标注' : '标注'}
                            </button>
                          </div>
                        </div>

                        <div className="text-[13px] font-medium text-[#101828]">
                          {ans.questionPrompt}
                        </div>

                        <div className="rounded-lg bg-[#f9fafb] px-3.5 py-2.5 text-[13px] leading-6 text-[#1d2939]">
                          {ans.transcriptText ||
                            (ans.transcriptStatus === 'unanswered'
                              ? '（未作答）'
                              : '（转写失败或无有效人声，请回看原声录像）')}
                          {ans.audioUrl && (
                            <audio controls src={ans.audioUrl} className="mt-2 h-8 w-full max-w-sm" />
                          )}
                        </div>

                        {ans.aiQuestionSummary && (
                          <div className="text-[12.5px] text-[#667085]">
                            <span className="font-medium text-[#344054]">AI 摘要：</span>
                            {ans.aiQuestionSummary}
                          </div>
                        )}

                        {ans.hrNote && editingNoteQId !== ans.questionId && (
                          <div className="text-[12px] text-[#465fff]">HR 备注：{ans.hrNote}</div>
                        )}

                        {editingNoteQId === ans.questionId && (
                          <div className="space-y-2 rounded-lg border border-[#d0d5dd] bg-white p-3">
                            <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                              {(['', '亮点', '待确认', '存疑'] as const).map((t) => (
                                <button
                                  key={t || 'none'}
                                  type="button"
                                  onClick={() => setTagDraft(t)}
                                  className={`rounded border px-2 py-0.5 ${
                                    tagDraft === t
                                      ? 'border-[#465fff] bg-[#eef2ff] text-[#465fff]'
                                      : 'border-[#d0d5dd] text-[#475467]'
                                  }`}
                                >
                                  {t || '无标签'}
                                </button>
                              ))}
                            </div>
                            <input
                              type="text"
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder="单题备注..."
                              className="w-full rounded border border-[#d0d5dd] px-2.5 py-1.5 text-[12.5px]"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingNoteQId(null)}
                                className="rounded border border-[#d0d5dd] px-2.5 py-1 text-[12px] text-[#475467]"
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveAnswerNote(ans.questionId)}
                                className="rounded bg-[#465fff] px-3 py-1 text-[12px] font-medium text-white"
                              >
                                保存
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            {/* Right 5 cols: AI Advice + Suspicious Clues + HR Decision */}
            <div className="space-y-5 xl:col-span-5">
              <section className="space-y-3 rounded-lg border border-[#e4e7ec] bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-[14.5px] font-semibold text-[#101828]">AI 适配建议</h3>
                    <HelpTip
                      align="right"
                      content="AI 分析仅作第一轮面试复核辅助参考，不具备最终录用决定权，请结合原录像确认。"
                    />
                  </div>
                  {renderAiFit(activeSession.aiFitSuggestion)}
                </div>

                <p className="text-[13px] leading-6 text-[#344054]">
                  {activeSession.aiOverallSummary || '暂无 AI 摘要（面试尚未结束）'}
                </p>

                {activeSession.aiStrengths && activeSession.aiStrengths.length > 0 && (
                  <div className="text-[12.5px]">
                    <div className="font-semibold text-emerald-700">核心亮点</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[#475467]">
                      {activeSession.aiStrengths.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeSession.aiConcerns && activeSession.aiConcerns.length > 0 && (
                  <div className="text-[12.5px]">
                    <div className="font-semibold text-amber-700">待追问事项</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[#475467]">
                      {activeSession.aiConcerns.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              {activeSession.suspiciousHints.length > 0 && (
                <section className="space-y-2.5 rounded-lg border border-[#e4e7ec] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-[14.5px] font-semibold text-[#101828]">行为提示线索</h3>
                      <HelpTip
                        align="right"
                        content="系统记录的窗口切换、断线重连等仅为人工核查录像线索，不能直接判定作弊。"
                      />
                    </div>
                    <Badge color="warning">{activeSession.suspiciousHints.length} 条</Badge>
                  </div>

                  <div className="space-y-2">
                    {activeSession.suspiciousHints.map((hint) => (
                      <div
                        key={hint.id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/50 p-2.5 text-[12.5px]"
                      >
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <div>
                            <span className="font-medium text-amber-900">{hint.category}：</span>
                            <span className="text-amber-800">{hint.detail}</span>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11.5px] font-medium text-amber-900 tabular-nums">
                          {formatDuration(hint.timestampSec)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-3.5 rounded-lg border border-[#e4e7ec] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[14.5px] font-semibold text-[#101828]">HR 人工复核</h3>
                  {renderHRReview(activeSession.hrReviewStatus)}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['pass_to_next', '推进复试'],
                      ['hold', '暂存待定'],
                      ['reject', '复核淘汰'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setHrDecision(val)}
                      className={`rounded-lg border py-1.5 text-[12.5px] font-medium transition-colors ${
                        hrDecision === val
                          ? 'border-[#465fff] bg-[#eef2ff] text-[#465fff]'
                          : 'border-[#d0d5dd] bg-white text-[#344054] hover:bg-[#f9fafb]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={3}
                  value={hrComment}
                  onChange={(e) => setHrComment(e.target.value)}
                  placeholder="填写复核评语或后续面试建议..."
                  className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-[13px] focus:border-[#465fff] focus:outline-none"
                />

                <button
                  type="button"
                  disabled={savingReview}
                  onClick={handleSaveHRReview}
                  className="w-full rounded-lg bg-[#465fff] py-2 text-[13px] font-medium text-white hover:bg-[#364ce6] disabled:opacity-50"
                >
                  {savingReview ? '保存中...' : '保存复核结论'}
                </button>

                <div className="border-t border-[#eaecf0] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setShowAuditLogs((v) => !v)}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#667085] hover:text-[#101828]"
                  >
                    复核留痕 ({activeSession.auditLogs.length})
                    {showAuditLogs ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  {showAuditLogs && (
                    <div className="mt-2 space-y-1.5 text-[12px] text-[#667085]">
                      {activeSession.auditLogs
                        .slice()
                        .reverse()
                        .map((log) => (
                          <div key={log.id} className="flex justify-between gap-2">
                            <span className="truncate">
                              <strong className="font-medium text-[#1d2939]">{log.action}</strong> ·{' '}
                              {log.operator}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-[#98a2b3] tabular-nums">
                              {formatDateTime(log.timestamp)}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

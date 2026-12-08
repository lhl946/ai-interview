import React, { useEffect, useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { ActionBadge } from '../../components/ui/badge/ActionBadge';
import { Badge } from '../../components/ui/badge/Badge';
import { HelpTip } from '../../components/ui/popover/HelpTip';
import { formatDuration } from '../../lib/format';
import type {
  InterviewQuestion,
  InterviewSession,
  JobDescription,
  QuestionAnswerRecord,
  ResumeBatch,
} from '../../types/interview';

interface AnswerComparisonPageProps {
  jds: JobDescription[];
  batches: ResumeBatch[];
  sessions: InterviewSession[];
  initialJdId?: string;
  initialVersion?: string;
  initialQuestionId?: string;
  onGoReviewSession: (sessionId: string) => void;
}

interface FlattenedQuestion extends InterviewQuestion {
  sourceType: 'standalone' | 'ordered_group';
  groupTitle?: string;
  groupOrder?: number;
  groupSize?: number;
}

export function AnswerComparisonPage({
  jds,
  batches,
  sessions,
  initialJdId,
  initialVersion,
  initialQuestionId,
  onGoReviewSession,
}: AnswerComparisonPageProps) {
  const [jdId, setJdId] = useState<string>(initialJdId || jds[0]?.id || '');
  const selectedJd = jds.find((j) => j.id === jdId) || jds[0] || null;

  const [version, setVersion] = useState<string>(
    initialVersion || selectedJd?.versions[0]?.version || selectedJd?.currentVersion || 'v1.0'
  );
  const [batchId, setBatchId] = useState<string>('all');

  useEffect(() => {
    if (initialJdId) setJdId(initialJdId);
  }, [initialJdId]);

  useEffect(() => {
    if (initialVersion) {
      setVersion(initialVersion);
    } else if (selectedJd && !selectedJd.versions.some((v) => v.version === version)) {
      setVersion(selectedJd.versions[0]?.version || selectedJd.currentVersion);
    }
  }, [selectedJd?.id, initialVersion]);

  const versionSnapshot = useMemo(() => {
    if (!selectedJd) return null;
    return (
      selectedJd.versions.find((v) => v.version === version) ||
      selectedJd.versions[selectedJd.versions.length - 1] ||
      null
    );
  }, [selectedJd, version]);

  // Flatten both standalone questions AND ordered group questions for this JD version
  const questions = useMemo<FlattenedQuestion[]>(() => {
    if (!versionSnapshot) return [];
    const standalone: FlattenedQuestion[] = (versionSnapshot.questions || []).map((q) => ({
      ...q,
      sourceType: 'standalone',
    }));
    const grouped: FlattenedQuestion[] = (versionSnapshot.questionGroups || []).flatMap((grp) => {
      const sorted = [...grp.questions].sort((a, b) => a.order - b.order);
      return sorted.map((q, idx) => ({
        ...q,
        sourceType: 'ordered_group' as const,
        groupTitle: grp.title,
        groupOrder: idx + 1,
        groupSize: sorted.length,
      }));
    });
    return [...standalone, ...grouped];
  }, [versionSnapshot]);

  const [questionId, setQuestionId] = useState<string>(
    initialQuestionId || questions[0]?.id || ''
  );

  useEffect(() => {
    if (initialQuestionId && questions.some((q) => q.id === initialQuestionId)) {
      setQuestionId(initialQuestionId);
    } else if (questions.length > 0 && !questions.some((q) => q.id === questionId)) {
      setQuestionId(questions[0].id);
    }
  }, [questions, initialQuestionId]);

  const matchingBatches = useMemo(() => {
    return batches.filter((b) => b.jdId === jdId && b.jdVersion === version);
  }, [batches, jdId, version]);

  const activeQuestion = questions.find((q) => q.id === questionId) || questions[0] || null;

  const candidateComparisons = useMemo(() => {
    if (!activeQuestion) return [];
    return sessions
      .filter((s) => {
        if (s.jdId !== jdId) return false;
        if (s.jdVersion !== version) return false;
        if (batchId !== 'all' && s.batchId !== batchId) return false;
        return true;
      })
      .map((s) => {
        const answer = s.answers.find((a) => a.questionId === activeQuestion.id);
        const drawnInPlan = s.questionPlan
          ? s.questionPlan.items.some((item) => item.questionId === activeQuestion.id)
          : Boolean(answer);
        return {
          session: s,
          answer,
          drawnInPlan,
        };
      });
  }, [sessions, jdId, version, batchId, activeQuestion]);

  const renderStatus = (drawnInPlan: boolean, ans?: QuestionAnswerRecord) => {
    if (!drawnInPlan) return <Badge color="gray">本场未抽中</Badge>;
    if (!ans) return <Badge color="gray">未作答</Badge>;
    switch (ans.transcriptStatus) {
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

  return (
    <div className="space-y-5">
      {/* Compact Unified Filter & Question Bar */}
      <section className="rounded-lg border border-[#e4e7ec] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaecf0] px-5 py-3.5">
          <div className="flex items-center gap-1.5">
            <h2 className="text-[15px] font-semibold text-[#101828]">逐题横向对比</h2>
            <HelpTip content="按同一 JD、同一题目版本与批次筛选，支持独立题与有序题组题目对比；因每场随机抽题，未抽中该题的场次会明确标示「本场未抽中」，不与未作答或低分混淆。" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={jdId}
              onChange={(e) => {
                setJdId(e.target.value);
                setBatchId('all');
              }}
              className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-1.5 text-[12.5px] text-[#101828]"
            >
              {jds.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>

            <select
              value={version}
              onChange={(e) => {
                setVersion(e.target.value);
                setBatchId('all');
              }}
              className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-1.5 text-[12.5px] text-[#101828]"
            >
              {(selectedJd?.versions || []).map((v) => (
                <option key={v.version} value={v.version}>
                  版本 {v.version}
                </option>
              ))}
            </select>

            <select
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-1.5 text-[12.5px] text-[#101828]"
            >
              <option value="all">全部批次</option>
              {matchingBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Question Tabs + Current Prompt */}
        {questions.length > 0 && (
          <div className="space-y-3 px-5 py-3.5">
            <div className="flex flex-wrap gap-1.5">
              {questions.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setQuestionId(q.id)}
                  className={`rounded-md border px-2.5 py-1 text-[12.5px] font-medium transition-colors ${
                    activeQuestion?.id === q.id
                      ? 'border-[#465fff] bg-[#eef2ff] text-[#465fff]'
                      : 'border-[#d0d5dd] bg-white text-[#344054] hover:bg-[#f9fafb]'
                  }`}
                >
                  {q.sourceType === 'ordered_group' ? (
                    <span>
                      题组 {q.groupOrder}/{q.groupSize} · {q.category}
                    </span>
                  ) : (
                    <span>
                      独立 {q.order} · {q.category}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {activeQuestion && (
              <div className="border-t border-[#eaecf0] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  {activeQuestion.sourceType === 'ordered_group' ? (
                    <Badge color="brand">
                      有序题组：{activeQuestion.groupTitle} ({activeQuestion.groupOrder}/
                      {activeQuestion.groupSize})
                    </Badge>
                  ) : (
                    <Badge color="gray">独立题</Badge>
                  )}
                </div>
                <div className="mt-1.5 text-[14px] font-medium text-[#101828]">
                  {activeQuestion.prompt}
                </div>
                {activeQuestion.evaluationPoints && (
                  <div className="mt-1 text-[12px] text-[#667085]">
                    考察要点：{activeQuestion.evaluationPoints}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Side-by-Side Candidate Cards */}
      {candidateComparisons.length === 0 ? (
        <div className="rounded-lg border border-[#e4e7ec] bg-white p-10 text-center text-[13px] text-[#667085]">
          当前版本（{version}）下暂无已提交的面试回答，可切换至{' '}
          <strong className="font-medium text-[#101828]">版本 v1.0</strong> 查看示例对比。
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {candidateComparisons.map(({ session, answer, drawnInPlan }) => (
            <article
              key={session.id}
              className="flex flex-col justify-between rounded-lg border border-[#e4e7ec] bg-white p-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-[#eaecf0] pb-2.5">
                  <div>
                    <div className="text-[14.5px] font-semibold text-[#101828]">
                      {session.candidateName}
                    </div>
                    <div className="font-mono text-[11.5px] text-[#98a2b3] tabular-nums">
                      {session.questionPlan?.planId || session.batchCode}
                    </div>
                  </div>
                  <ActionBadge onClick={() => onGoReviewSession(session.id)}>复核详情</ActionBadge>
                </div>

                <div className="flex items-center justify-between gap-2">
                  {renderStatus(drawnInPlan, answer)}
                  {answer && (
                    <span className="inline-flex items-center gap-1 font-mono text-[12px] text-[#667085] tabular-nums">
                      <Clock className="h-3 w-3" />
                      {formatDuration(answer.startedAtSec)}–{formatDuration(answer.endedAtSec)}
                    </span>
                  )}
                </div>

                <div className="rounded-lg bg-[#f9fafb] p-3 text-[13px] leading-6 text-[#1d2939]">
                  {!drawnInPlan
                    ? '该候选人本场随机题单未抽中此题。'
                    : answer?.transcriptText || '（无有效转写，请进入复核回看原录像）'}
                </div>

                {answer?.aiQuestionSummary && (
                  <div className="text-[12.5px] text-[#667085]">
                    <span className="font-medium text-[#344054]">AI 摘要：</span>
                    {answer.aiQuestionSummary}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[#eaecf0] pt-2.5 text-[12px] text-[#667085]">
                <span>
                  {answer?.hrTag ? (
                    <Badge
                      color={
                        answer.hrTag === '亮点'
                          ? 'success'
                          : answer.hrTag === '存疑'
                            ? 'error'
                            : 'warning'
                      }
                    >
                      {answer.hrTag}
                    </Badge>
                  ) : (
                    '未打标'
                  )}
                </span>
                <span>
                  {session.hrReviewStatus === 'pending'
                    ? '待复核'
                    : session.hrReviewStatus === 'pass_to_next'
                      ? '推进复试'
                      : session.hrReviewStatus === 'hold'
                        ? '待定'
                        : '淘汰'}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

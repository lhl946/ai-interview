import React from 'react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { ActionBadge } from '../../components/ui/badge/ActionBadge';
import { Badge } from '../../components/ui/badge/Badge';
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
import { formatShortTime } from '../../lib/format';
import type {
  CandidateResume,
  InterviewInvitation,
  InterviewSession,
  JobDescription,
  PortalSummary,
  ResumeBatch,
} from '../../types/interview';

interface DashboardPageProps {
  summary: PortalSummary;
  jds: JobDescription[];
  batches: ResumeBatch[];
  candidates: CandidateResume[];
  invitations: InterviewInvitation[];
  sessions: InterviewSession[];
  onGoJDs: (jdId?: string) => void;
  onGoBatches: (jdId?: string, batchId?: string) => void;
  onGoInvitations: () => void;
  onGoReviewSession: (sessionId: string) => void;
  onOpenCandidatePortal: (token: string) => void;
}

export function DashboardPage({
  summary,
  jds,
  batches,
  candidates,
  invitations,
  sessions,
  onGoJDs,
  onGoBatches,
  onGoInvitations,
  onGoReviewSession,
  onOpenCandidatePortal,
}: DashboardPageProps) {
  const activeDemoInvite = invitations.find(
    (i) => i.status === 'pending' || i.status === 'in_progress' || i.status === 'interrupted'
  );
  const pendingReviewSessions = sessions.filter(
    (s) => s.runStatus !== 'in_progress' && s.hrReviewStatus === 'pending'
  );
  const recentBatches = batches.slice(0, 5);

  const metrics = [
    {
      label: '启用中职位',
      value: summary.activeJDs,
      sub: `共 ${summary.totalJDs} 个`,
      onClick: () => onGoJDs(),
    },
    {
      label: '待 AI 预检',
      value: summary.pendingScreening,
      sub: `共 ${summary.totalCandidates} 份简历`,
      onClick: () => onGoBatches(),
    },
    {
      label: '待发放邀请',
      value: summary.eligibleForInvite,
      sub: `有效链接 ${summary.activeInvitations} 条`,
      onClick: () => onGoInvitations(),
    },
    {
      label: '待人工复核',
      value: summary.pendingInterviewReviews,
      sub: `共 ${sessions.length} 场面试`,
      onClick: () =>
        pendingReviewSessions[0]
          ? onGoReviewSession(pendingReviewSessions[0].id)
          : onGoInvitations(),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Compact Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <h1>招聘工作台</h1>
          <HelpTip content="AI 仅提供第一轮简历初筛与面试复核辅助参考，所有邀请放行与录用推进均由 HR 人工确认。" />
        </div>
        {activeDemoInvite && (
          <button
            type="button"
            onClick={() => onOpenCandidatePortal(activeDemoInvite.token)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#465fff] px-3.5 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#364ce6] whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            体验候选人面试（{activeDemoInvite.candidateName}）
          </button>
        )}
      </div>

      {/* 4-column Flat KPI Strip */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {metrics.map((m) => (
          <button
            key={m.label}
            type="button"
            onClick={m.onClick}
            className="group flex flex-col justify-between rounded-lg border border-[#e4e7ec] bg-white px-4 py-3.5 text-left transition-colors hover:border-[#465fff]/50"
          >
            <div className="flex items-center justify-between text-[12.5px] text-[#667085]">
              <span>{m.label}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#98a2b3] transition-transform group-hover:translate-x-0.5 group-hover:text-[#465fff]" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <span className="font-mono text-[24px] font-semibold leading-none text-[#101828] tabular-nums">
                {m.value}
              </span>
              <span className="text-[12px] text-[#98a2b3] tabular-nums">{m.sub}</span>
            </div>
          </button>
        ))}
      </div>

      {/* Two Actionable Queues */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="rounded-lg border border-[#e4e7ec] bg-white">
          <div className="flex items-center justify-between border-b border-[#eaecf0] px-5 py-3.5">
            <h2 className="text-[15px] font-semibold text-[#101828]">待复核面试</h2>
            <ActionBadge
              onClick={() =>
                sessions[0] ? onGoReviewSession(sessions[0].id) : onGoInvitations()
              }
            >
              全部面试
            </ActionBadge>
          </div>
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>候选人</TableHead>
                  <TableHead>职位</TableHead>
                  <TableHead>AI 建议</TableHead>
                  <TableHead>复核线索</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingReviewSessions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-[#667085]">
                      暂无待人工复核的面试
                    </TableCell>
                  </TableRow>
                ) : (
                  pendingReviewSessions.map((sess) => (
                    <TableRow key={sess.id}>
                      <TableCell className="whitespace-nowrap font-medium text-[#101828]">
                        {sess.candidateName}
                      </TableCell>
                      <TableCell>
                        <div className="max-w-[190px] truncate text-[#1d2939]">{sess.jdTitle}</div>
                      </TableCell>
                      <TableCell>
                        {sess.aiFitSuggestion === 'recommend_next' ? (
                          <Badge color="success">建议复试</Badge>
                        ) : sess.aiFitSuggestion === 'manual_focus' ? (
                          <Badge color="warning">重点复核</Badge>
                        ) : (
                          <Badge color="error">暂不推荐</Badge>
                        )}
                      </TableCell>
                      <TableCell className="tabular-nums whitespace-nowrap">
                        {sess.suspiciousHints.length > 0 ? (
                          <Badge color="warning">{sess.suspiciousHints.length} 条线索</Badge>
                        ) : (
                          <span className="text-[12.5px] text-[#98a2b3]">无</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <ActionBadge onClick={() => onGoReviewSession(sess.id)}>
                          复核
                        </ActionBadge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </section>

        <section className="rounded-lg border border-[#e4e7ec] bg-white">
          <div className="flex items-center justify-between border-b border-[#eaecf0] px-5 py-3.5">
            <h2 className="text-[15px] font-semibold text-[#101828]">最近简历批次</h2>
            <ActionBadge onClick={() => onGoBatches()}>全部批次</ActionBadge>
          </div>
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>批次</TableHead>
                  <TableHead>职位</TableHead>
                  <TableHead>进度</TableHead>
                  <TableHead>时间</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentBatches.map((batch) => {
                  const jd = jds.find((j) => j.id === batch.jdId);
                  const batchCands = candidates.filter((c) => c.batchId === batch.id);
                  const pendingAi = batchCands.filter(
                    (c) => c.parseStatus === 'parsed' && c.aiStatus === 'pending'
                  ).length;

                  return (
                    <TableRow key={batch.id}>
                      <TableCell>
                        <div className="font-mono text-[12.5px] font-medium text-[#101828] tabular-nums">
                          {batch.batchCode}
                        </div>
                        <div className="max-w-[160px] truncate text-[12px] text-[#667085]">
                          {batch.label}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="max-w-[160px] truncate">{jd?.title || '未知职位'}</div>
                      </TableCell>
                      <TableCell className="tabular-nums whitespace-nowrap">
                        <span>{batch.totalCount} 份</span>
                        {batch.failedCount > 0 && (
                          <span className="ml-1.5 text-red-600">{batch.failedCount} 失败</span>
                        )}
                        {pendingAi > 0 && (
                          <span className="ml-1.5 text-[#465fff]">{pendingAi} 待预检</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-[12.5px] text-[#667085] tabular-nums">
                        {formatShortTime(batch.uploadedAt)}
                      </TableCell>
                      <TableCell>
                        <ActionBadge onClick={() => onGoBatches(batch.jdId, batch.id)}>
                          查看
                        </ActionBadge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </section>
      </div>
    </div>
  );
}

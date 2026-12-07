import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  ExternalLink,
  Link2,
  RefreshCw,
  Search,
  ShieldOff,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge/Badge';
import { TableActionButton } from '../../components/ui/button/TableActionButton';
import { Modal } from '../../components/ui/modal/Modal';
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
import { buildCandidateInterviewUrl, formatShortTime } from '../../lib/format';
import type {
  CandidateResume,
  InterviewInvitation,
  JobDescription,
} from '../../types/interview';

interface InvitationsPageProps {
  jds: JobDescription[];
  candidates: CandidateResume[];
  invitations: InterviewInvitation[];
  onRefresh: () => Promise<void>;
  onOpenCandidatePortal: (token: string) => void;
  onGoReviewSession: (sessionId: string) => void;
}

export function InvitationsPage({
  jds,
  candidates,
  invitations,
  onRefresh,
  onOpenCandidatePortal,
  onGoReviewSession,
}: InvitationsPageProps) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'eligible' | 'links'>('links');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);
  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [validHours, setValidHours] = useState<number>(24);
  const [reconnectWindowMin, setReconnectWindowMin] = useState<number>(15);
  const [generating, setGenerating] = useState(false);
  const [copyInvite, setCopyInvite] = useState<InterviewInvitation | null>(null);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter, activeTab]);

  const activeOrDoneCandidateIds = useMemo(() => {
    return new Set(
      invitations
        .filter((i) => i.status !== 'revoked' && i.status !== 'expired')
        .map((i) => i.candidateId)
    );
  }, [invitations]);

  const eligibleCandidates = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return candidates.filter((c) => {
      const ok =
        c.parseStatus === 'parsed' &&
        (c.humanDecision === 'approved' || c.humanDecision === 'override_pass') &&
        !activeOrDoneCandidateIds.has(c.id);
      if (!ok) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.batchCode.toLowerCase().includes(q) ||
        c.currentRole.toLowerCase().includes(q)
      );
    });
  }, [candidates, activeOrDoneCandidateIds, debouncedSearch]);

  const filteredInvitations = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return invitations.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.candidateName.toLowerCase().includes(q) ||
        inv.jdTitle.toLowerCase().includes(q) ||
        inv.batchCode.toLowerCase().includes(q) ||
        inv.token.toLowerCase().includes(q)
      );
    });
  }, [invitations, statusFilter, debouncedSearch]);

  const totalPages = Math.max(
    1,
    Math.ceil(
      (activeTab === 'links' ? filteredInvitations.length : eligibleCandidates.length) / pageSize
    )
  );
  const pagedInvitations = filteredInvitations.slice((page - 1) * pageSize, page * pageSize);
  const pagedEligible = eligibleCandidates.slice((page - 1) * pageSize, page * pageSize);

  const handleBatchGenerate = async () => {
    if (selectedCandidateIds.length === 0) return;
    setGenerating(true);
    try {
      const res = await api.batchCreateInvitations({
        candidateIds: selectedCandidateIds,
        validHours,
        reconnectWindowMin,
        createdBy: 'Amei (HRBP)',
      });
      await onRefresh();
      setSelectedCandidateIds([]);
      setGenerateModalOpen(false);
      setActiveTab('links');
      toast.success(`已为 ${res.invitations.length} 位候选人生成专属面试链接`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '生成邀请链接失败');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label);
    } catch {
      toast.warning('浏览器限制剪贴板写入，请在弹窗中手动复制');
    }
  };

  const handleRevoke = async (inv: InterviewInvitation) => {
    try {
      await api.revokeInvitation(inv.id);
      await onRefresh();
      toast.success(`已撤销 ${inv.candidateName} 的面试链接`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '撤销失败');
    }
  };

  const handleReissue = async (inv: InterviewInvitation) => {
    try {
      await api.reissueInvitation(inv.id, inv.validHours || 24);
      await onRefresh();
      toast.success(`已为 ${inv.candidateName} 重发新链接`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重发失败');
    }
  };

  const renderStatusBadge = (status: InterviewInvitation['status']) => {
    switch (status) {
      case 'pending':
        return <Badge color="brand">待进入</Badge>;
      case 'in_progress':
        return <Badge color="warning">面试中</Badge>;
      case 'interrupted':
        return <Badge color="warning">中断可恢复</Badge>;
      case 'completed':
        return <Badge color="success">已完成</Badge>;
      case 'expired':
        return <Badge color="gray">已过期</Badge>;
      case 'revoked':
        return <Badge color="error">已撤销</Badge>;
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-lg border border-[#e4e7ec] bg-white">
        {/* Clean Single Header with Tabs + Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaecf0] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-semibold text-[#101828]">邀请与链接管理</h2>
              <HelpTip content="仅人工确认通过或改判放行的候选人可生成专属隔离链接。支持有效期控制、断线重连恢复、撤销与重发；一期默认手动复制发送。" />
            </div>

            <div className="flex items-center rounded-lg border border-[#d0d5dd] bg-[#f9fafb] p-0.5 text-[12px]">
              <button
                type="button"
                onClick={() => setActiveTab('links')}
                className={`rounded-md px-2.5 py-1 font-medium whitespace-nowrap ${
                  activeTab === 'links'
                    ? 'bg-white text-[#101828] shadow-xs'
                    : 'text-[#667085] hover:text-[#101828]'
                }`}
              >
                已生成链接 ({invitations.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('eligible')}
                className={`rounded-md px-2.5 py-1 font-medium whitespace-nowrap ${
                  activeTab === 'eligible'
                    ? 'bg-white text-[#101828] shadow-xs'
                    : 'text-[#667085] hover:text-[#101828]'
                }`}
              >
                待发邀请 ({eligibleCandidates.length})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#98a2b3]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="搜索候选人、职位、批次"
                className="w-[185px] rounded-lg border border-[#d0d5dd] bg-white py-1.5 pr-3 pl-8 text-[12.5px] focus:border-[#465fff] focus:outline-none"
              />
            </div>

            {activeTab === 'links' ? (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-1.5 text-[12.5px] text-[#344054]"
              >
                <option value="all">全部状态</option>
                <option value="pending">待进入</option>
                <option value="in_progress">面试中</option>
                <option value="interrupted">中断可恢复</option>
                <option value="completed">已完成</option>
                <option value="expired">已过期</option>
                <option value="revoked">已撤销</option>
              </select>
            ) : (
              <button
                type="button"
                disabled={selectedCandidateIds.length === 0}
                onClick={() => setGenerateModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#465fff] px-3 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#364ce6] disabled:opacity-45 whitespace-nowrap"
              >
                <Link2 className="h-3.5 w-3.5" />
                批量生成链接 ({selectedCandidateIds.length})
              </button>
            )}
          </div>
        </div>

        {activeTab === 'eligible' ? (
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      checked={
                        pagedEligible.length > 0 &&
                        pagedEligible.every((c) => selectedCandidateIds.includes(c.id))
                      }
                      onChange={(e) =>
                        setSelectedCandidateIds(
                          e.target.checked ? pagedEligible.map((c) => c.id) : []
                        )
                      }
                      className="h-3.5 w-3.5 rounded border-[#d0d5dd] accent-[#465fff]"
                    />
                  </TableHead>
                  <TableHead>候选人</TableHead>
                  <TableHead>目标职位 / 批次</TableHead>
                  <TableHead>放行状态</TableHead>
                  <TableHead>人工说明</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedEligible.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-[#667085]">
                      暂无待发邀请的人选
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedEligible.map((cand) => {
                    const jd = jds.find((j) => j.id === cand.jdId);
                    return (
                      <TableRow key={cand.id}>
                        <TableCell>
                          <input
                            type="checkbox"
                            checked={selectedCandidateIds.includes(cand.id)}
                            onChange={() =>
                              setSelectedCandidateIds((prev) =>
                                prev.includes(cand.id)
                                  ? prev.filter((x) => x !== cand.id)
                                  : [...prev, cand.id]
                              )
                            }
                            className="h-3.5 w-3.5 rounded border-[#d0d5dd] accent-[#465fff]"
                          />
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-[#101828]">{cand.name}</div>
                          <div className="text-[12px] text-[#667085]">
                            {cand.email || cand.phone || cand.currentRole}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="max-w-[200px] truncate">{jd?.title || '未知职位'}</div>
                          <div className="font-mono text-[12px] text-[#98a2b3] tabular-nums">
                            {cand.batchCode} · {cand.jdVersion}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {cand.humanDecision === 'override_pass' ? (
                            <Badge color="success">改判放行</Badge>
                          ) : (
                            <Badge color="brand">人工通过</Badge>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[240px] truncate text-[12.5px] text-[#475467]">
                          {cand.humanNote || '—'}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <TableActionButton
                            variant="primary"
                            onClick={() => {
                              setSelectedCandidateIds([cand.id]);
                              setGenerateModalOpen(true);
                            }}
                          >
                            生成链接
                          </TableActionButton>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        ) : (
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>候选人</TableHead>
                  <TableHead>职位 / 批次</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>有效期截止</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedInvitations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-[#667085]">
                      暂无面试邀请链接
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedInvitations.map((inv) => {
                    const url = buildCandidateInterviewUrl(inv.token);
                    const canEnter =
                      inv.status === 'pending' ||
                      inv.status === 'in_progress' ||
                      inv.status === 'interrupted';

                    return (
                      <TableRow key={inv.id}>
                        <TableCell className="whitespace-nowrap">
                          <div className="font-medium text-[#101828]">{inv.candidateName}</div>
                          <div className="font-mono text-[11.5px] text-[#98a2b3]">{inv.token}</div>
                        </TableCell>
                        <TableCell>
                          <div className="max-w-[220px] truncate">{inv.jdTitle}</div>
                          <div className="font-mono text-[12px] text-[#98a2b3] tabular-nums">
                            {inv.jdVersion} · {inv.batchCode}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {renderStatusBadge(inv.status)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-[12.5px] text-[#667085] tabular-nums">
                          <div>{formatShortTime(inv.expiresAt)}</div>
                          <div className="text-[11.5px] text-[#98a2b3]">访问 {inv.accessCount} 次</div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="flex items-center gap-0.5">
                            {canEnter && (
                              <>
                                <TableActionButton
                                  variant="primary"
                                  onClick={() => handleCopyText(url, '已复制专属面试链接')}
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                  复制
                                </TableActionButton>
                                <TableActionButton
                                  variant="default"
                                  onClick={() => setCopyInvite(inv)}
                                >
                                  话术
                                </TableActionButton>
                                <TableActionButton
                                  variant="primary"
                                  onClick={() => onOpenCandidatePortal(inv.token)}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  体验
                                </TableActionButton>
                                <TableActionButton
                                  variant="danger"
                                  onClick={() => handleRevoke(inv)}
                                >
                                  <ShieldOff className="h-3.5 w-3.5" />
                                  撤销
                                </TableActionButton>
                              </>
                            )}
                            {inv.status === 'completed' && inv.sessionId && (
                              <TableActionButton
                                variant="primary"
                                onClick={() => onGoReviewSession(inv.sessionId!)}
                              >
                                查看复核
                              </TableActionButton>
                            )}
                            {(inv.status === 'expired' || inv.status === 'revoked') && (
                              <>
                                <TableActionButton
                                  variant="default"
                                  onClick={() => onOpenCandidatePortal(inv.token)}
                                >
                                  验证失效
                                </TableActionButton>
                                <TableActionButton
                                  variant="primary"
                                  onClick={() => handleReissue(inv)}
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  重发
                                </TableActionButton>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#eaecf0] px-5 py-3 text-[12.5px] text-[#667085]">
            <span className="tabular-nums">
              {page} / {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border border-[#d0d5dd] px-2.5 py-1 text-[#344054] disabled:opacity-40"
              >
                上一页
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-[#d0d5dd] px-2.5 py-1 text-[#344054] disabled:opacity-40"
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Generate Links Modal */}
      <Modal
        isOpen={generateModalOpen}
        onClose={() => {
          if (!generating) setGenerateModalOpen(false);
        }}
        title={`生成专属面试链接（${selectedCandidateIds.length} 人）`}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={generating}
              onClick={() => setGenerateModalOpen(false)}
              className="rounded-lg border border-[#d0d5dd] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#344054]"
            >
              取消
            </button>
            <button
              type="button"
              disabled={generating}
              onClick={handleBatchGenerate}
              className="rounded-lg bg-[#465fff] px-4 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#364ce6]"
            >
              {generating ? '生成中...' : '确认生成'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-[#344054]">
              链接有效期
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[12, 24, 48, 72].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setValidHours(h)}
                  className={`rounded-lg border py-1.5 text-[12.5px] font-medium tabular-nums ${
                    validHours === h
                      ? 'border-[#465fff] bg-[#eef2ff] text-[#465fff]'
                      : 'border-[#d0d5dd] bg-white text-[#344054]'
                  }`}
                >
                  {h} 小时
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">
              断线可恢复时窗
            </label>
            <select
              value={reconnectWindowMin}
              onChange={(e) => setReconnectWindowMin(Number(e.target.value))}
              className="w-full rounded-lg border border-[#d0d5dd] bg-white px-3 py-1.5 text-[13px]"
            >
              <option value={10}>10 分钟</option>
              <option value={15}>15 分钟</option>
              <option value={30}>30 分钟</option>
            </select>
          </div>
        </div>
      </Modal>

      {/* Invitation Copy Template Modal */}
      <Modal
        isOpen={Boolean(copyInvite)}
        onClose={() => setCopyInvite(null)}
        title={`邀约话术 · ${copyInvite?.candidateName || ''}`}
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCopyInvite(null)}
              className="rounded-lg border border-[#d0d5dd] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#344054]"
            >
              关闭
            </button>
            {copyInvite && (
              <button
                type="button"
                onClick={() => {
                  const link = buildCandidateInterviewUrl(copyInvite.token);
                  const msg = `【第一轮 AI 视频面试邀请】\n您好 ${copyInvite.candidateName}，诚邀您参加「${copyInvite.jdTitle}」第一轮 AI 视频面试。\n\n专属链接（仅限本人使用）：\n${link}\n\n请在 ${formatShortTime(copyInvite.expiresAt)} 前使用桌面端 Chrome / Edge 打开并准备摄像头与麦克风。`;
                  handleCopyText(msg, '已复制邀约话术');
                }}
                className="rounded-lg bg-[#465fff] px-4 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#364ce6]"
              >
                复制话术
              </button>
            )}
          </>
        }
      >
        {copyInvite && (
          <pre className="whitespace-pre-wrap rounded-lg border border-[#e4e7ec] bg-[#f9fafb] p-3.5 font-sans text-[13px] leading-6 text-[#1d2939]">
            {`【第一轮 AI 视频面试邀请】
您好 ${copyInvite.candidateName}，诚邀您参加「${copyInvite.jdTitle}」第一轮 AI 视频面试。

专属链接（仅限本人使用）：
${buildCandidateInterviewUrl(copyInvite.token)}

请在 ${formatShortTime(copyInvite.expiresAt)} 前使用桌面端 Chrome / Edge 打开并准备摄像头与麦克风。`}
          </pre>
        )}
      </Modal>
    </div>
  );
}

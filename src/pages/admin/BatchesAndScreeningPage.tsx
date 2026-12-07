import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCheck,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { ActionBadge } from '../../components/ui/badge/ActionBadge';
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
import { formatDateTime, formatFileSize, formatShortTime } from '../../lib/format';
import type {
  CandidateResume,
  JobDescription,
  ResumeBatch,
} from '../../types/interview';

interface BatchesAndScreeningPageProps {
  jds: JobDescription[];
  batches: ResumeBatch[];
  candidates: CandidateResume[];
  initialJdId?: string;
  initialBatchId?: string;
  listResetKey?: number;
  onRefresh: () => Promise<void>;
  onGoInvitations: () => void;
}

const SAMPLE_RESUMES = [
  {
    fileName: '顾明哲_资深前端_5年.txt',
    content:
      '姓名：顾明哲\n邮箱：gu.mingzhe@example.com\n手机：138-4421-9032\n学历：本科 · 上海交通大学 信息工程\n工作经验：5年前端开发经验，现任职于云脉科技高级前端工程师。长期负责企业级 SaaS 管理后台与实时语音质检平台前端架构，精通 React 18/19、TypeScript、Vite、Tailwind CSS。主导过 Web Audio 麦克风检测、MediaRecorder 录制分片及断点续传方案，保障复杂弱网下数据不丢失。',
  },
  {
    fileName: '吴晓彤_前端开发_2年.txt',
    content:
      '姓名：吴晓彤\n邮箱：wu.xiaotong@example.com\n手机：136-1190-5582\n学历：本科 · 软件技术\n工作经验：2年前端开发经验，主要负责微信小程序与电商活动 H5 页面开发，熟悉 Vue 3 和基础 HTML/CSS，仅在个人练习中使用过 React，无 TypeScript 生产项目及音视频采集经验。',
  },
];

export function BatchesAndScreeningPage({
  jds,
  batches,
  candidates,
  initialJdId,
  initialBatchId,
  listResetKey,
  onRefresh,
  onGoInvitations,
}: BatchesAndScreeningPageProps) {
  const toast = useToast();
  const [selectedJdId, setSelectedJdId] = useState<string>(initialJdId || 'all');
  // Two clean modes: 'batches' (list of batches) vs 'candidates' (either one batch or all candidates)
  const [viewMode, setViewMode] = useState<'batches' | 'candidates'>(
    initialBatchId ? 'candidates' : 'batches'
  );
  const [activeBatchId, setActiveBatchId] = useState<string>(initialBatchId || 'all');

  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending' | 'recommend_pass' | 'recommend_reject' | 'override_pass' | 'failed'
  >('all');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);
  const [screeningId, setScreeningId] = useState<string | null>(null);
  const [batchScreening, setBatchScreening] = useState(false);

  // Upload Batch Modal
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadJdId, setUploadJdId] = useState<string>(jds[0]?.id || '');
  const [uploadLabel, setUploadLabel] = useState('');
  const [uploadFiles, setUploadFiles] = useState<
    Array<{ fileName: string; content: string; fileSizeBytes: number; simulateCorrupt?: boolean }>
  >([]);
  const [pasteName, setPasteName] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [uploading, setUploading] = useState(false);

  // Candidate Review & Override Modal
  const [reviewCandidate, setReviewCandidate] = useState<CandidateResume | null>(null);
  const [overrideNote, setOverrideNote] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [showRawResume, setShowRawResume] = useState(false);
  const [showAuditLogs, setShowAuditLogs] = useState(false);

  // Failed Parse Retry Modal
  const [retryCandidate, setRetryCandidate] = useState<CandidateResume | null>(null);
  const [retryText, setRetryText] = useState('');
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (initialJdId) setSelectedJdId(initialJdId);
  }, [initialJdId]);

  useEffect(() => {
    if (initialBatchId) {
      setActiveBatchId(initialBatchId);
      setViewMode('candidates');
    }
  }, [initialBatchId]);

  useEffect(() => {
    if (listResetKey && listResetKey > 0) {
      setViewMode('batches');
      setActiveBatchId('all');
      setSelectedJdId('all');
    }
  }, [listResetKey]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, selectedJdId, activeBatchId, statusFilter, viewMode]);

  const visibleBatches = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return batches.filter((b) => {
      if (selectedJdId !== 'all' && b.jdId !== selectedJdId) return false;
      if (!q) return true;
      return b.batchCode.toLowerCase().includes(q) || b.label.toLowerCase().includes(q);
    });
  }, [batches, selectedJdId, debouncedSearch]);

  const activeBatch = useMemo(
    () => (activeBatchId !== 'all' ? batches.find((b) => b.id === activeBatchId) || null : null),
    [batches, activeBatchId]
  );

  const filteredCandidates = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return candidates.filter((c) => {
      if (selectedJdId !== 'all' && c.jdId !== selectedJdId) return false;
      if (activeBatchId !== 'all' && c.batchId !== activeBatchId) return false;

      if (statusFilter === 'pending') {
        if (!(c.parseStatus === 'parsed' && c.aiStatus === 'pending')) return false;
      } else if (statusFilter === 'recommend_pass') {
        if (c.aiStatus !== 'recommend_pass') return false;
      } else if (statusFilter === 'recommend_reject') {
        if (c.aiStatus !== 'recommend_reject') return false;
      } else if (statusFilter === 'override_pass') {
        if (c.humanDecision !== 'override_pass') return false;
      } else if (statusFilter === 'failed') {
        if (c.parseStatus !== 'failed' && c.aiStatus !== 'failed') return false;
      }

      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.batchCode.toLowerCase().includes(q) ||
        c.currentRole.toLowerCase().includes(q)
      );
    });
  }, [candidates, selectedJdId, activeBatchId, statusFilter, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredCandidates.length / pageSize));
  const pagedCandidates = filteredCandidates.slice((page - 1) * pageSize, page * pageSize);

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const loaded: Array<{ fileName: string; content: string; fileSizeBytes: number }> = [];
    for (const file of Array.from(fileList)) {
      const text = await file.text();
      loaded.push({ fileName: file.name, content: text, fileSizeBytes: file.size });
    }
    setUploadFiles((prev) => [...prev, ...loaded]);
    e.target.value = '';
  };

  const addPastedResume = () => {
    if (!pasteText.trim()) {
      toast.warning('请粘贴简历正文');
      return;
    }
    const fileName = (pasteName.trim() || `粘贴简历_${uploadFiles.length + 1}`) + '.txt';
    setUploadFiles((prev) => [
      ...prev,
      { fileName, content: pasteText.trim(), fileSizeBytes: new Blob([pasteText]).size },
    ]);
    setPasteName('');
    setPasteText('');
  };

  const loadSampleBatch = (includeCorrupt = false) => {
    const list: Array<{
      fileName: string;
      content: string;
      fileSizeBytes: number;
      simulateCorrupt?: boolean;
    }> = SAMPLE_RESUMES.map((s) => ({
      fileName: s.fileName,
      content: s.content,
      fileSizeBytes: new Blob([s.content]).size,
    }));
    if (includeCorrupt) {
      list.push({
        fileName: '扫描件_缺页损坏.pdf',
        content: 'corrupt',
        fileSizeBytes: 512,
        simulateCorrupt: true,
      });
    }
    setUploadFiles((prev) => [...prev, ...list]);
  };

  const handleSubmitBatch = async () => {
    if (!uploadJdId) {
      toast.warning('请选择归属职位 JD');
      return;
    }
    if (uploadFiles.length === 0) {
      toast.warning('请至少添加 1 份简历');
      return;
    }
    setUploading(true);
    try {
      const res = await api.uploadBatch(uploadJdId, {
        label: uploadLabel.trim() || `新增批次（${uploadFiles.length} 份）`,
        uploadedBy: 'Amei (HRBP)',
        files: uploadFiles,
      });
      await onRefresh();
      setSelectedJdId(uploadJdId);
      setActiveBatchId(res.batch.id);
      setViewMode('candidates');
      setUploadModalOpen(false);
      setUploadFiles([]);
      setUploadLabel('');
      if (res.batch.failedCount > 0) {
        toast.warning(
          `批次 ${res.batch.batchCode} 入库完成：成功 ${res.batch.parsedCount} 份，失败 ${res.batch.failedCount} 份`
        );
      } else {
        toast.success(`批次 ${res.batch.batchCode} 上传成功（${res.batch.totalCount} 份）`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批次上传失败');
    } finally {
      setUploading(false);
    }
  };

  const handleScreenOne = async (cand: CandidateResume) => {
    setScreeningId(cand.id);
    try {
      const res = await api.screenCandidate(cand.id);
      await onRefresh();
      if (reviewCandidate?.id === cand.id) setReviewCandidate(res.candidate);
      toast.success(
        `${cand.name} AI 预检完成：${
          res.candidate.aiStatus === 'recommend_pass' ? '建议通过' : '建议不通过'
        }`
      );
    } catch (err) {
      await onRefresh();
      toast.error(err instanceof Error ? err.message : 'AI 预检失败');
    } finally {
      setScreeningId(null);
    }
  };

  const handleScreenBatch = async (batchId: string) => {
    setBatchScreening(true);
    try {
      const res = await api.screenBatchAll(batchId);
      await onRefresh();
      if (res.processed === 0) {
        toast.info('当前批次无待预检项');
      } else if (res.failed > 0) {
        toast.warning(`批量预检完成：成功 ${res.succeeded} 份，失败 ${res.failed} 份`);
      } else {
        toast.success(`批量 AI 预检完成（${res.succeeded} 份）`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量预检失败');
    } finally {
      setBatchScreening(false);
    }
  };

  const handleHumanDecision = async (decision: 'approved' | 'rejected' | 'override_pass') => {
    if (!reviewCandidate) return;
    if (decision === 'override_pass' && !overrideNote.trim()) {
      toast.warning('人工改判放行时请填写原因以便留痕');
      return;
    }
    setReviewSubmitting(true);
    try {
      const res = await api.reviewCandidate(reviewCandidate.id, {
        decision,
        note: overrideNote.trim(),
        operator: 'Amei (HRBP)',
      });
      await onRefresh();
      setReviewCandidate(res.candidate);
      setOverrideNote('');
      toast.success(
        decision === 'override_pass'
          ? `已人工改判放行 ${res.candidate.name}`
          : decision === 'approved'
            ? `已确认通过 ${res.candidate.name}`
            : `已淘汰 ${res.candidate.name}`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleBatchApprove = async () => {
    if (selectedCandidateIds.length === 0) return;
    try {
      const res = await api.batchApproveCandidates(selectedCandidateIds, 'Amei (HRBP)');
      await onRefresh();
      setSelectedCandidateIds([]);
      if (res.updatedCount === 0) {
        toast.warning('批量确认仅适用于 AI「建议通过」人选');
      } else {
        toast.success(`已批量确认通过 ${res.updatedCount} 人`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量确认失败');
    }
  };

  const handleRetryParse = async () => {
    if (!retryCandidate) return;
    if (retryText.trim().length < 20) {
      toast.warning('请补充至少 20 字简历正文');
      return;
    }
    setRetrying(true);
    try {
      await api.retryCandidateParse(retryCandidate.id, retryText.trim());
      await onRefresh();
      setRetryCandidate(null);
      setRetryText('');
      toast.success('解析修复成功，可运行 AI 预检');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重试失败');
    } finally {
      setRetrying(false);
    }
  };

  const renderAiBadge = (c: CandidateResume) => {
    if (c.parseStatus === 'failed') return <Badge color="error">解析失败</Badge>;
    switch (c.aiStatus) {
      case 'pending':
        return <Badge color="gray">待预检</Badge>;
      case 'recommend_pass':
        return <Badge color="success">建议通过</Badge>;
      case 'recommend_reject':
        return <Badge color="warning">建议不通过</Badge>;
      case 'failed':
        return <Badge color="error">预检失败</Badge>;
    }
  };

  const renderHumanBadge = (c: CandidateResume) => {
    switch (c.humanDecision) {
      case 'pending':
        return <Badge color="gray">待复核</Badge>;
      case 'approved':
        return <Badge color="brand">人工通过</Badge>;
      case 'override_pass':
        return <Badge color="success">改判放行</Badge>;
      case 'rejected':
        return <Badge color="error">人工淘汰</Badge>;
    }
  };

  const activeBatchPendingCount = activeBatch
    ? candidates.filter(
        (c) =>
          c.batchId === activeBatch.id &&
          c.parseStatus === 'parsed' &&
          (c.aiStatus === 'pending' || c.aiStatus === 'failed')
      ).length
    : 0;

  return (
    <div className="space-y-5">
      {viewMode === 'batches' ? (
        /* ==================== Page 1: Resume Batches List ==================== */
        <section className="rounded-lg border border-[#e4e7ec] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaecf0] px-5 py-3.5">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-semibold text-[#101828]">简历批次列表</h2>
              <HelpTip content="同一 JD 支持持续分批上传，新批次不会覆盖历史批次；失败项独立标记并支持重试。点击任一批次进入候选人 AI 初筛与人工改判页。" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedJdId}
                onChange={(e) => setSelectedJdId(e.target.value)}
                className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-1.5 text-[12.5px] text-[#101828] focus:border-[#465fff] focus:outline-none"
              >
                <option value="all">全部职位</option>
                {jds.map((jd) => (
                  <option key={jd.id} value={jd.id}>
                    {jd.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setActiveBatchId('all');
                  setViewMode('candidates');
                }}
                className="rounded-lg border border-[#d0d5dd] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#344054] hover:bg-[#f9fafb] whitespace-nowrap"
              >
                全部候选人 ({candidates.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setUploadJdId(selectedJdId !== 'all' ? selectedJdId : jds[0]?.id || '');
                  setUploadModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#465fff] px-3 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#364ce6] whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                上传新批次
              </button>
            </div>
          </div>

          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>批次编号 / 说明</TableHead>
                  <TableHead>归属职位 / 版本</TableHead>
                  <TableHead>简历进度</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>上传时间</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleBatches.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-[#667085]">
                      暂无简历批次
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleBatches.map((batch) => {
                    const jd = jds.find((j) => j.id === batch.jdId);
                    const pendingCount = candidates.filter(
                      (c) =>
                        c.batchId === batch.id &&
                        c.parseStatus === 'parsed' &&
                        (c.aiStatus === 'pending' || c.aiStatus === 'failed')
                    ).length;

                    return (
                      <TableRow
                        key={batch.id}
                        onClick={() => {
                          setActiveBatchId(batch.id);
                          setViewMode('candidates');
                        }}
                      >
                        <TableCell>
                          <div className="font-medium text-[#101828]">{batch.label}</div>
                          <div className="font-mono text-[12px] text-[#98a2b3] tabular-nums">
                            {batch.batchCode}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="max-w-[220px] truncate">{jd?.title || '未知职位'}</div>
                          <div className="text-[12px] text-[#667085]">版本 {batch.jdVersion}</div>
                        </TableCell>
                        <TableCell className="tabular-nums whitespace-nowrap">
                          <span>共 {batch.totalCount} 份</span>
                          {batch.failedCount > 0 && (
                            <span className="ml-1.5 text-red-600">{batch.failedCount} 失败</span>
                          )}
                          {pendingCount > 0 && (
                            <span className="ml-1.5 text-[#465fff]">{pendingCount} 待预检</span>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {batch.status === 'partial_failed' ? (
                            <Badge color="warning">部分失败</Badge>
                          ) : (
                            <Badge color="success">已入库</Badge>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-[12.5px] text-[#667085] tabular-nums">
                          {formatShortTime(batch.uploadedAt)}
                        </TableCell>
                        <TableCell
                          className="whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1">
                            <TableActionButton
                              variant="primary"
                              onClick={() => {
                                setActiveBatchId(batch.id);
                                setViewMode('candidates');
                              }}
                            >
                              查看名单
                            </TableActionButton>
                            {pendingCount > 0 && (
                              <TableActionButton
                                variant="default"
                                disabled={batchScreening}
                                onClick={() => handleScreenBatch(batch.id)}
                              >
                                <Sparkles className="h-3.5 w-3.5 text-[#465fff]" />
                                AI 预检
                              </TableActionButton>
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
        </section>
      ) : (
        /* ==================== Page 2: Focused Candidate Screening Table ==================== */
        <section className="rounded-lg border border-[#e4e7ec] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaecf0] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setViewMode('batches');
                  setSelectedCandidateIds([]);
                }}
                aria-label="返回批次列表"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#d0d5dd] bg-white text-[#475467] hover:bg-[#f9fafb] hover:text-[#101828]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-semibold text-[#101828]">
                  {activeBatch ? `${activeBatch.batchCode} · ${activeBatch.label}` : '全部候选人初筛'}
                </h2>
                <HelpTip content="「AI 建议」与「人工结论」严格分栏；AI 建议不通过者不会自动进入邀请队列，需人工改判放行并填写原因留痕。" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeBatch && activeBatchPendingCount > 0 && (
                <button
                  type="button"
                  disabled={batchScreening}
                  onClick={() => handleScreenBatch(activeBatch.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#465fff] px-3 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#364ce6] disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {batchScreening ? '预检中...' : `整批 AI 预检 (${activeBatchPendingCount})`}
                </button>
              )}

              {selectedCandidateIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBatchApprove}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#465fff] bg-[#eef2ff] px-3 py-1.5 text-[12.5px] font-medium text-[#465fff] whitespace-nowrap"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  批量确认 ({selectedCandidateIds.length})
                </button>
              )}

              <ActionBadge onClick={onGoInvitations}>邀请管理</ActionBadge>
            </div>
          </div>

          {/* Single Compact Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eaecf0] bg-[#fcfcfd] px-5 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#98a2b3]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="搜索姓名、批次、当前岗位"
                className="w-[200px] rounded-lg border border-[#d0d5dd] bg-white py-1 pr-3 pl-8 text-[12.5px] focus:border-[#465fff] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center rounded-lg border border-[#d0d5dd] bg-white p-0.5 text-[12px]">
              {(
                [
                  ['all', '全部'],
                  ['pending', '待预检'],
                  ['recommend_pass', '建议通过'],
                  ['recommend_reject', '建议不通过'],
                  ['override_pass', '改判放行'],
                  ['failed', '失败项'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setStatusFilter(val)}
                  className={`rounded-md px-2 py-1 font-medium whitespace-nowrap ${
                    statusFilter === val
                      ? 'bg-[#eef2ff] text-[#465fff]'
                      : 'text-[#667085] hover:text-[#101828]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      aria-label="全选可批量确认项"
                      checked={
                        pagedCandidates.some(
                          (c) => c.aiStatus === 'recommend_pass' && c.humanDecision === 'pending'
                        ) &&
                        pagedCandidates
                          .filter(
                            (c) => c.aiStatus === 'recommend_pass' && c.humanDecision === 'pending'
                          )
                          .every((c) => selectedCandidateIds.includes(c.id))
                      }
                      onChange={(e) => {
                        const eligible = pagedCandidates
                          .filter(
                            (c) => c.aiStatus === 'recommend_pass' && c.humanDecision === 'pending'
                          )
                          .map((c) => c.id);
                        setSelectedCandidateIds(e.target.checked ? eligible : []);
                      }}
                      className="h-3.5 w-3.5 rounded border-[#d0d5dd] accent-[#465fff]"
                    />
                  </TableHead>
                  <TableHead>候选人</TableHead>
                  <TableHead>职位 / 批次</TableHead>
                  <TableHead>AI 建议</TableHead>
                  <TableHead>人工结论</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedCandidates.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-[#667085]">
                      暂无匹配的候选人记录
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedCandidates.map((cand) => {
                    const jd = jds.find((j) => j.id === cand.jdId);
                    const canBatchApprove =
                      cand.aiStatus === 'recommend_pass' && cand.humanDecision === 'pending';

                    return (
                      <TableRow key={cand.id}>
                        <TableCell>
                          <input
                            type="checkbox"
                            disabled={!canBatchApprove}
                            checked={selectedCandidateIds.includes(cand.id)}
                            onChange={() =>
                              setSelectedCandidateIds((prev) =>
                                prev.includes(cand.id)
                                  ? prev.filter((x) => x !== cand.id)
                                  : [...prev, cand.id]
                              )
                            }
                            className="h-3.5 w-3.5 rounded border-[#d0d5dd] accent-[#465fff] disabled:opacity-30"
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5 font-medium text-[#101828]">
                            <span>{cand.name}</span>
                            {cand.isDuplicate && <Badge color="warning">重复</Badge>}
                          </div>
                          <div className="text-[12px] text-[#667085]">
                            {cand.currentRole} · {cand.yearsOfExperience}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="max-w-[200px] truncate">{jd?.title || '未知职位'}</div>
                          <div className="font-mono text-[12px] text-[#98a2b3] tabular-nums">
                            {cand.batchCode} · {cand.jdVersion}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{renderAiBadge(cand)}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {renderHumanBadge(cand)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            {cand.parseStatus === 'failed' ? (
                              <TableActionButton
                                variant="warning"
                                onClick={() => {
                                  setRetryCandidate(cand);
                                  setRetryText('');
                                }}
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                修复重试
                              </TableActionButton>
                            ) : (
                              <>
                                {(cand.aiStatus === 'pending' || cand.aiStatus === 'failed') && (
                                  <TableActionButton
                                    variant="primary"
                                    disabled={screeningId === cand.id}
                                    onClick={() => handleScreenOne(cand)}
                                  >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    {screeningId === cand.id ? '预检中...' : 'AI 预检'}
                                  </TableActionButton>
                                )}
                                <TableActionButton
                                  variant="default"
                                  onClick={() => {
                                    setReviewCandidate(cand);
                                    setOverrideNote(cand.humanNote || '');
                                    setShowRawResume(false);
                                    setShowAuditLogs(false);
                                  }}
                                >
                                  详情与改判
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

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[#eaecf0] px-5 py-3 text-[12.5px] text-[#667085]">
              <span className="tabular-nums">共 {filteredCandidates.length} 人</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded border border-[#d0d5dd] px-2.5 py-1 text-[#344054] disabled:opacity-40"
                >
                  上一页
                </button>
                <span className="tabular-nums">
                  {page} / {totalPages}
                </span>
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
      )}

      {/* Upload Resume Batch Modal */}
      <Modal
        isOpen={uploadModalOpen}
        onClose={() => {
          if (!uploading) setUploadModalOpen(false);
        }}
        title="上传新批次简历"
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              disabled={uploading}
              onClick={() => setUploadModalOpen(false)}
              className="rounded-lg border border-[#d0d5dd] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#344054]"
            >
              取消
            </button>
            <button
              type="button"
              disabled={uploading || uploadFiles.length === 0}
              onClick={handleSubmitBatch}
              className="rounded-lg bg-[#465fff] px-4 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#364ce6] disabled:opacity-50"
            >
              {uploading ? '上传中...' : `确认上传 (${uploadFiles.length} 份)`}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">归属 JD</label>
              <select
                value={uploadJdId}
                onChange={(e) => setUploadJdId(e.target.value)}
                className="w-full rounded-lg border border-[#d0d5dd] bg-white px-3 py-1.5 text-[13px]"
              >
                {jds.map((jd) => (
                  <option key={jd.id} value={jd.id}>
                    {jd.title}（{jd.currentVersion}）
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">批次备注</label>
              <input
                type="text"
                value={uploadLabel}
                onChange={(e) => setUploadLabel(e.target.value)}
                placeholder="例如：BOSS直聘 12月第3批"
                className="w-full rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-[13px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[#d0d5dd] bg-[#f9fafb] p-4">
            <span className="text-[12.5px] text-[#475467]">
              支持多选 .txt / .md / .csv 文件
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="cursor-pointer rounded-lg border border-[#d0d5dd] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#344054] hover:border-[#465fff] hover:text-[#465fff]">
                选择文件
                <input
                  type="file"
                  multiple
                  accept=".txt,.md,.csv,.json"
                  onChange={handleFileInput}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => loadSampleBatch(true)}
                className="rounded-lg border border-[#c7d2fe] bg-[#eef2ff] px-3 py-1.5 text-[12.5px] font-medium text-[#465fff]"
              >
                载入示例简历
              </button>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-[#eaecf0] p-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={pasteName}
                onChange={(e) => setPasteName(e.target.value)}
                placeholder="或直接粘贴简历（填写姓名）"
                className="flex-1 rounded-md border border-[#d0d5dd] px-2.5 py-1 text-[12.5px]"
              />
              <button
                type="button"
                onClick={addPastedResume}
                className="rounded-md border border-[#d0d5dd] bg-white px-3 py-1 text-[12.5px] font-medium text-[#344054]"
              >
                加入队列
              </button>
            </div>
            <textarea
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="粘贴候选人简历正文..."
              className="w-full rounded-md border border-[#d0d5dd] px-2.5 py-1.5 text-[12.5px]"
            />
          </div>

          {uploadFiles.length > 0 && (
            <div className="max-h-36 divide-y divide-[#eaecf0] overflow-y-auto rounded-lg border border-[#e4e7ec]">
              {uploadFiles.map((f, idx) => (
                <div
                  key={`${f.fileName}-${idx}`}
                  className="flex items-center justify-between px-3 py-2 text-[12.5px]"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="truncate font-medium text-[#101828]">{f.fileName}</span>
                    <span className="text-[#98a2b3] tabular-nums">
                      {formatFileSize(f.fileSizeBytes)}
                    </span>
                    {f.simulateCorrupt && <Badge color="warning">模拟失败</Badge>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setUploadFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[12px] text-red-600 hover:underline"
                  >
                    移除
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Candidate Detail & Human Override Modal */}
      <Modal
        isOpen={Boolean(reviewCandidate)}
        onClose={() => {
          if (!reviewSubmitting) setReviewCandidate(null);
        }}
        title={reviewCandidate ? `初筛复核 · ${reviewCandidate.name}` : ''}
        maxWidthClass="max-w-2xl"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setReviewCandidate(null)}
              className="rounded-lg border border-[#d0d5dd] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#344054]"
            >
              关闭
            </button>
            {reviewCandidate && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={reviewSubmitting}
                  onClick={() => handleHumanDecision('rejected')}
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[12.5px] font-medium text-red-700 hover:bg-red-100"
                >
                  人工淘汰
                </button>
                {reviewCandidate.aiStatus === 'recommend_reject' ? (
                  <button
                    type="button"
                    disabled={reviewSubmitting}
                    onClick={() => handleHumanDecision('override_pass')}
                    className="rounded-lg bg-[#465fff] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#364ce6]"
                  >
                    改判放行
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={reviewSubmitting}
                    onClick={() => handleHumanDecision('approved')}
                    className="rounded-lg bg-[#465fff] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#364ce6]"
                  >
                    确认通过
                  </button>
                )}
              </div>
            )}
          </div>
        }
      >
        {reviewCandidate && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#667085] tabular-nums">
              <span>{reviewCandidate.currentRole}</span>
              <span>·</span>
              <span>{reviewCandidate.yearsOfExperience}</span>
              <span>·</span>
              <span>批次 {reviewCandidate.batchCode}</span>
              <span>·</span>
              <span>JD {reviewCandidate.jdVersion}</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[#e4e7ec] bg-[#f9fafb] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#667085]">AI 建议</span>
                  {renderAiBadge(reviewCandidate)}
                </div>
                <p className="mt-2 text-[13px] text-[#1d2939]">
                  {reviewCandidate.aiSummary || '尚未执行 AI 预检'}
                </p>
                {reviewCandidate.aiStatus !== 'recommend_pass' &&
                  reviewCandidate.aiStatus !== 'recommend_reject' && (
                    <button
                      type="button"
                      disabled={screeningId === reviewCandidate.id}
                      onClick={() => handleScreenOne(reviewCandidate)}
                      className="mt-2 inline-flex items-center gap-1 rounded-md bg-[#465fff] px-2.5 py-1 text-[12px] font-medium text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {screeningId === reviewCandidate.id ? '预检中...' : '运行 AI 预检'}
                    </button>
                  )}
              </div>

              <div className="rounded-lg border border-[#e4e7ec] bg-white p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#667085]">人工结论</span>
                  {renderHumanBadge(reviewCandidate)}
                </div>
                <div className="mt-2 text-[12.5px] text-[#475467]">
                  {reviewCandidate.humanReviewedBy ? (
                    <>
                      <div>{reviewCandidate.humanNote}</div>
                      <div className="mt-1 text-[11.5px] text-[#98a2b3] tabular-nums">
                        {reviewCandidate.humanReviewedBy} ·{' '}
                        {formatShortTime(reviewCandidate.humanReviewedAt)}
                      </div>
                    </>
                  ) : (
                    '待 HR 确认'
                  )}
                </div>
              </div>
            </div>

            {(reviewCandidate.aiStrengths?.length || reviewCandidate.aiRisks?.length) ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-[12.5px]">
                <div>
                  <div className="font-semibold text-emerald-700">匹配亮点</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#475467]">
                    {(reviewCandidate.aiStrengths || []).map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-amber-700">风险与差距</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#475467]">
                    {(reviewCandidate.aiRisks || []).map((r, idx) => (
                      <li key={idx}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}

            {/* Collapsible secondary details */}
            <div className="flex items-center gap-4 border-t border-[#eaecf0] pt-3 text-[12.5px]">
              <button
                type="button"
                onClick={() => setShowRawResume((v) => !v)}
                className="font-medium text-[#465fff] hover:underline"
              >
                {showRawResume ? '收起简历原文' : '展开简历原文'}
              </button>
              <button
                type="button"
                onClick={() => setShowAuditLogs((v) => !v)}
                className="font-medium text-[#667085] hover:text-[#101828]"
              >
                {showAuditLogs
                  ? '收起操作留痕'
                  : `操作留痕 (${reviewCandidate.auditLogs.length})`}
              </button>
            </div>

            {showRawResume && (
              <div className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#e4e7ec] bg-[#f9fafb] p-3 text-[12.5px] leading-6 text-[#344054]">
                {reviewCandidate.rawText || '无文本内容'}
              </div>
            )}

            {showAuditLogs && (
              <div className="space-y-1.5 rounded-lg border border-[#e4e7ec] bg-[#f9fafb] p-3 text-[12px] text-[#667085]">
                {reviewCandidate.auditLogs
                  .slice()
                  .reverse()
                  .map((log) => (
                    <div key={log.id} className="flex justify-between gap-2">
                      <span>
                        <strong className="font-medium text-[#1d2939]">{log.action}</strong> ·{' '}
                        {log.operator} · {log.note}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-[#98a2b3] tabular-nums">
                        {formatDateTime(log.timestamp)}
                      </span>
                    </div>
                  ))}
              </div>
            )}

            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">
                人工复核 / 改判说明
                {reviewCandidate.aiStatus === 'recommend_reject' && (
                  <span className="ml-1 text-amber-700">（改判放行必填）</span>
                )}
              </label>
              <textarea
                rows={2}
                value={overrideNote}
                onChange={(e) => setOverrideNote(e.target.value)}
                placeholder="填写复核意见或改判依据..."
                className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-[13px] focus:border-[#465fff] focus:outline-none"
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Retry Failed Parse Modal */}
      <Modal
        isOpen={Boolean(retryCandidate)}
        onClose={() => {
          if (!retrying) setRetryCandidate(null);
        }}
        title={`修复解析失败 · ${retryCandidate?.fileName || ''}`}
        maxWidthClass="max-w-xl"
        footer={
          <>
            <button
              type="button"
              disabled={retrying}
              onClick={() => setRetryCandidate(null)}
              className="rounded-lg border border-[#d0d5dd] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#344054]"
            >
              取消
            </button>
            <button
              type="button"
              disabled={retrying}
              onClick={handleRetryParse}
              className="rounded-lg bg-[#465fff] px-4 py-1.5 text-[12.5px] font-medium text-white"
            >
              {retrying ? '解析中...' : '保存并重试'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[12.5px] text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>{retryCandidate?.parseError}</div>
          </div>
          <textarea
            rows={5}
            value={retryText}
            onChange={(e) => setRetryText(e.target.value)}
            placeholder="补充候选人简历正文（至少 20 字）..."
            className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-[13px] focus:border-[#465fff] focus:outline-none"
          />
          <button
            type="button"
            onClick={() =>
              setRetryText(
                '姓名：何宇航\n邮箱：he.yuhang@example.com\n手机：139-0188-4421\n学历：本科 · 电子科技大学 计算机科学\n工作经验：4年前端工程师，熟练掌握 React、TypeScript、Tailwind CSS 与 Vite，参与过大型 SaaS 控制台与音视频设备检测模块开发。'
              )
            }
            className="text-[12px] font-medium text-[#465fff] hover:underline"
          >
            填充示例正文
          </button>
        </div>
      </Modal>
    </div>
  );
}

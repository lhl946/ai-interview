import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  History,
  Plus,
  Search,
  Trash2,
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
import { formatDateTime, formatShortTime } from '../../lib/format';
import type {
  CandidateResume,
  InterviewQuestion,
  JobDescription,
  QuestionCategory,
  ResumeBatch,
} from '../../types/interview';

interface JDManagementPageProps {
  jds: JobDescription[];
  batches: ResumeBatch[];
  candidates: CandidateResume[];
  initialSelectedJdId?: string;
  listResetKey?: number;
  onActiveJdChange?: (jd: JobDescription | null) => void;
  onRefresh: () => Promise<void>;
  onOpenBatchesForJd: (jdId: string) => void;
  onOpenCompareForQuestion: (jdId: string, version: string, questionId: string) => void;
}

interface QuestionDraft {
  id: string;
  category: QuestionCategory;
  prompt: string;
  evaluationPoints: string;
  suggestedDurationSec: number;
}

const CATEGORIES: QuestionCategory[] = ['专业能力', '项目深挖', '场景题', '通用素质'];

export function JDManagementPage({
  jds,
  batches,
  candidates,
  initialSelectedJdId,
  listResetKey,
  onActiveJdChange,
  onRefresh,
  onOpenBatchesForJd,
  onOpenCompareForQuestion,
}: JDManagementPageProps) {
  const toast = useToast();
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [detailJdId, setDetailJdId] = useState<string | null>(initialSelectedJdId || null);
  const [detailTab, setDetailTab] = useState<'overview' | 'batches'>('overview');
  const [expandedQuestionIds, setExpandedQuestionIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter]);

  useEffect(() => {
    if (initialSelectedJdId) {
      setDetailJdId(initialSelectedJdId);
      setDetailTab('overview');
    }
  }, [initialSelectedJdId]);

  useEffect(() => {
    if (listResetKey && listResetKey > 0) {
      setDetailJdId(null);
    }
  }, [listResetKey]);

  const filteredJds = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return jds.filter((jd) => {
      if (statusFilter !== 'all' && jd.status !== statusFilter) return false;
      if (!q) return true;
      return (
        jd.title.toLowerCase().includes(q) ||
        jd.code.toLowerCase().includes(q) ||
        jd.department.toLowerCase().includes(q)
      );
    });
  }, [jds, debouncedSearch, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredJds.length / pageSize));
  const pagedJds = filteredJds.slice((page - 1) * pageSize, page * pageSize);

  const detailJd = useMemo(
    () => (detailJdId ? jds.find((j) => j.id === detailJdId) || null : null),
    [jds, detailJdId]
  );

  useEffect(() => {
    onActiveJdChange?.(detailJd);
  }, [detailJd, onActiveJdChange]);

  const detailJdBatches = useMemo(
    () => (detailJd ? batches.filter((b) => b.jdId === detailJd.id) : []),
    [batches, detailJd]
  );

  // Create / Edit Modal state (Status toggle stays separate per guideline)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingJd, setEditingJd] = useState<JobDescription | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [level, setLevel] = useState('');
  const [location, setLocation] = useState('');
  const [responsibilities, setResponsibilities] = useState('');
  const [requirements, setRequirements] = useState('');
  const [dimensionsText, setDimensionsText] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [questionsDraft, setQuestionsDraft] = useState<QuestionDraft[]>([]);
  const [versionModalOpen, setVersionModalOpen] = useState(false);

  const openCreateModal = () => {
    setEditingJd(null);
    setTitle('');
    setDepartment('智能交互研发部');
    setLevel('P6');
    setLocation('上海');
    setResponsibilities('');
    setRequirements('');
    setDimensionsText('专业基础、项目复杂度、沟通协作');
    setChangeNote('');
    setQuestionsDraft([
      {
        id: `draft-${Date.now()}-1`,
        category: '项目深挖',
        prompt: '',
        evaluationPoints: '',
        suggestedDurationSec: 120,
      },
    ]);
    setModalOpen(true);
  };

  const openEditModal = (jd: JobDescription) => {
    setEditingJd(jd);
    setTitle(jd.title);
    setDepartment(jd.department);
    setLevel(jd.level);
    setLocation(jd.location);
    setResponsibilities(jd.responsibilities);
    setRequirements(jd.requirements);
    setDimensionsText(jd.keyDimensions.join('、'));
    setChangeNote('');
    setQuestionsDraft(
      jd.questions.map((q) => ({
        id: q.id,
        category: q.category,
        prompt: q.prompt,
        evaluationPoints: q.evaluationPoints,
        suggestedDurationSec: q.suggestedDurationSec,
      }))
    );
    setModalOpen(true);
  };

  const handleToggleStatus = async (jd: JobDescription) => {
    const nextStatus = jd.status === 'active' ? 'inactive' : 'active';
    try {
      await api.updateJDStatus(jd.id, nextStatus);
      await onRefresh();
      toast.success(`已${nextStatus === 'active' ? '启用' : '停用'}职位「${jd.title}」`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '状态切换失败');
    }
  };

  const addQuestionRow = () => {
    setQuestionsDraft((prev) => [
      ...prev,
      {
        id: `draft-${Date.now()}-${prev.length + 1}`,
        category: '专业能力',
        prompt: '',
        evaluationPoints: '',
        suggestedDurationSec: 90,
      },
    ]);
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    setQuestionsDraft((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const removeQuestion = (index: number) => {
    setQuestionsDraft((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveJd = async () => {
    if (!title.trim()) {
      toast.warning('请填写职位名称');
      return;
    }
    if (!requirements.trim()) {
      toast.warning('请填写任职要求');
      return;
    }
    const validQuestions = questionsDraft.filter((q) => q.prompt.trim());
    if (validQuestions.length === 0) {
      toast.warning('请至少配置 1 道面试问题');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        department: department.trim(),
        level: level.trim(),
        location: location.trim(),
        responsibilities: responsibilities.trim(),
        requirements: requirements.trim(),
        keyDimensions: dimensionsText
          .split(/[、,，\n]/)
          .map((s) => s.trim())
          .filter(Boolean),
        questions: validQuestions,
        changeNote: changeNote.trim(),
      };

      if (editingJd) {
        const res = await api.updateJD(editingJd.id, payload);
        await onRefresh();
        if (detailJdId) setDetailJdId(res.jd.id);
        toast.success(
          res.versionBumped
            ? `已保存并发布版本 ${res.jd.currentVersion}，历史批次版本不受影响`
            : '职位信息已保存'
        );
      } else {
        const res = await api.createJD(payload);
        await onRefresh();
        toast.success(`已创建职位「${res.jd.title}」(${res.jd.currentVersion})`);
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {!detailJd ? (
        /* ==================== Page 1: Clean JD List ==================== */
        <section className="rounded-lg border border-[#e4e7ec] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaecf0] px-5 py-3.5">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-semibold text-[#101828]">JD 与题库列表</h2>
              <HelpTip content="点击职位行或「详情」进入独立页面查看职责、题库与版本快照；修改核心要求或题目将自动递增版本号，历史批次引用不受覆盖。" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#98a2b3]" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="搜索职位、编号、部门"
                  className="w-[190px] rounded-lg border border-[#d0d5dd] bg-white py-1.5 pr-3 pl-8 text-[12.5px] text-[#101828] placeholder:text-[#98a2b3] focus:border-[#465fff] focus:outline-none focus:ring-2 focus:ring-[#465fff]/15"
                />
              </div>

              <div className="flex items-center rounded-lg border border-[#d0d5dd] bg-[#f9fafb] p-0.5 text-[12px]">
                {(
                  [
                    ['all', '全部'],
                    ['active', '启用中'],
                    ['inactive', '已停用'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStatusFilter(val)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                      statusFilter === val
                        ? 'bg-white text-[#101828] shadow-xs'
                        : 'text-[#667085] hover:text-[#101828]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#465fff] px-3 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#364ce6] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                新建 JD
              </button>
            </div>
          </div>

          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>职位名称</TableHead>
                  <TableHead>部门 / 职级</TableHead>
                  <TableHead>版本</TableHead>
                  <TableHead>题数</TableHead>
                  <TableHead>关联批次</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedJds.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-[#667085]">
                      暂无匹配的职位 JD
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedJds.map((jd) => {
                    const jdBatches = batches.filter((b) => b.jdId === jd.id);
                    const jdCands = candidates.filter((c) => c.jdId === jd.id);

                    return (
                      <TableRow
                        key={jd.id}
                        onClick={() => {
                          setDetailJdId(jd.id);
                          setDetailTab('overview');
                        }}
                      >
                        <TableCell className="min-w-[220px]">
                          <div className="font-medium text-[#101828] hover:text-[#465fff]">
                            {jd.title}
                          </div>
                          <div className="mt-0.5 font-mono text-[12px] text-[#98a2b3] tabular-nums">
                            {jd.code} · {jd.location}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="text-[#1d2939]">{jd.department}</div>
                          <div className="text-[12px] text-[#667085]">{jd.level}</div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Badge color="brand">{jd.currentVersion}</Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          {jd.questions.length} 题
                        </TableCell>
                        <TableCell
                          className="whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ActionBadge onClick={() => onOpenBatchesForJd(jd.id)}>
                            {jdBatches.length} 批 / {jdCands.length} 人
                          </ActionBadge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {jd.status === 'active' ? (
                            <Badge color="success">启用中</Badge>
                          ) : (
                            <Badge color="gray">已停用</Badge>
                          )}
                        </TableCell>
                        <TableCell
                          className="whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-0.5">
                            <TableActionButton
                              variant="primary"
                              onClick={() => {
                                setDetailJdId(jd.id);
                                setDetailTab('overview');
                              }}
                            >
                              详情
                            </TableActionButton>
                            <TableActionButton
                              variant="default"
                              onClick={() => openEditModal(jd)}
                            >
                              编辑
                            </TableActionButton>
                            <TableActionButton
                              variant={jd.status === 'active' ? 'warning' : 'default'}
                              onClick={() => handleToggleStatus(jd)}
                            >
                              {jd.status === 'active' ? '停用' : '启用'}
                            </TableActionButton>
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
              <span className="tabular-nums">共 {filteredJds.length} 条</span>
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
      ) : (
        /* ==================== Page 2: Focused JD Detail Page ==================== */
        <section className="rounded-lg border border-[#e4e7ec] bg-white">
          {/* Unified Top Detail Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eaecf0] px-5 py-4">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setDetailJdId(null)}
                aria-label="返回 JD 列表"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#d0d5dd] bg-white text-[#475467] hover:bg-[#f9fafb] hover:text-[#101828]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-[16px] font-semibold text-[#101828]">
                    {detailJd.title}
                  </h1>
                  <Badge color="brand">{detailJd.currentVersion}</Badge>
                  {detailJd.status === 'active' ? (
                    <Badge color="success">启用中</Badge>
                  ) : (
                    <Badge color="gray">已停用</Badge>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[#667085] tabular-nums">
                  <span className="font-mono">{detailJd.code}</span>
                  <span>·</span>
                  <span>{detailJd.department}</span>
                  <span>·</span>
                  <span>{detailJd.level}</span>
                  <span>·</span>
                  <span>{detailJd.location}</span>
                  <span>·</span>
                  <span>更新于 {formatShortTime(detailJd.updatedAt)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setVersionModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-1.5 text-[12.5px] font-medium text-[#344054] hover:bg-[#f9fafb]"
              >
                <History className="h-3.5 w-3.5 text-[#667085]" />
                版本 ({detailJd.versions.length})
              </button>
              <button
                type="button"
                onClick={() => handleToggleStatus(detailJd)}
                className="rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-1.5 text-[12.5px] font-medium text-[#344054] hover:bg-[#f9fafb]"
              >
                {detailJd.status === 'active' ? '停用' : '启用'}
              </button>
              <button
                type="button"
                onClick={() => openEditModal(detailJd)}
                className="rounded-lg bg-[#465fff] px-3 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#364ce6]"
              >
                编辑 JD 与题库
              </button>
            </div>
          </div>

          {/* Clean Tab Switcher */}
          <div className="flex items-center justify-between border-b border-[#eaecf0] px-5">
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => setDetailTab('overview')}
                className={`border-b-2 py-2.5 text-[13px] font-medium transition-colors ${
                  detailTab === 'overview'
                    ? 'border-[#465fff] text-[#465fff]'
                    : 'border-transparent text-[#667085] hover:text-[#101828]'
                }`}
              >
                岗位要求与面试题 ({detailJd.questions.length})
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('batches')}
                className={`border-b-2 py-2.5 text-[13px] font-medium transition-colors ${
                  detailTab === 'batches'
                    ? 'border-[#465fff] text-[#465fff]'
                    : 'border-transparent text-[#667085] hover:text-[#101828]'
                }`}
              >
                关联简历批次 ({detailJdBatches.length})
              </button>
            </div>

            <ActionBadge onClick={() => onOpenBatchesForJd(detailJd.id)}>
              管理批次与初筛
            </ActionBadge>
          </div>

          {detailTab === 'overview' ? (
            <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <div>
                  <div className="text-[12.5px] font-semibold text-[#344054]">核心考察维度</div>
                  <div className="mt-1 text-[13px] text-[#475467]">
                    {detailJd.keyDimensions.length > 0
                      ? detailJd.keyDimensions.join('  ·  ')
                      : '未设置'}
                  </div>
                </div>
                <div className="border-t border-[#eaecf0] pt-3">
                  <div className="text-[12.5px] font-semibold text-[#344054]">岗位职责</div>
                  <div className="mt-1 whitespace-pre-line text-[13px] leading-6 text-[#475467]">
                    {detailJd.responsibilities || '暂无'}
                  </div>
                </div>
                <div className="border-t border-[#eaecf0] pt-3">
                  <div className="text-[12.5px] font-semibold text-[#344054]">任职要求</div>
                  <div className="mt-1 whitespace-pre-line text-[13px] leading-6 text-[#475467]">
                    {detailJd.requirements}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#101828]">
                    <span>面试题目</span>
                    <HelpTip content="候选人仅看到题目内容与建议时长，考察要点仅 HR 与 AI 复核可见。点击右侧可横向对比不同候选人在同一题上的回答。" />
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditModal(detailJd)}
                    className="text-[12.5px] font-medium text-[#465fff] hover:text-[#364ce6]"
                  >
                    编辑题目
                  </button>
                </div>

                <div className="divide-y divide-[#eaecf0] rounded-lg border border-[#e4e7ec]">
                  {detailJd.questions.map((q: InterviewQuestion) => {
                    const expanded = Boolean(expandedQuestionIds[q.id]);
                    return (
                      <div key={q.id} className="p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-[12px] text-[#667085]">
                            <span className="font-mono font-semibold text-[#465fff] tabular-nums">
                              Q{q.order}
                            </span>
                            <span>·</span>
                            <span>{q.category}</span>
                            <span>·</span>
                            <span className="tabular-nums">{q.suggestedDurationSec}s</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {q.evaluationPoints && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedQuestionIds((prev) => ({
                                    ...prev,
                                    [q.id]: !prev[q.id],
                                  }))
                                }
                                className="inline-flex items-center gap-0.5 text-[12px] text-[#667085] hover:text-[#101828]"
                              >
                                考察要点
                                {expanded ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}
                            <ActionBadge
                              onClick={() =>
                                onOpenCompareForQuestion(
                                  detailJd.id,
                                  detailJd.versions[0]?.version || detailJd.currentVersion,
                                  q.id
                                )
                              }
                            >
                              回答对比
                            </ActionBadge>
                          </div>
                        </div>
                        <p className="mt-1.5 text-[13px] font-medium text-[#101828]">{q.prompt}</p>
                        {expanded && q.evaluationPoints && (
                          <p className="mt-2 rounded-md bg-[#f9fafb] px-2.5 py-1.5 text-[12px] text-[#475467]">
                            {q.evaluationPoints}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>批次编号</TableHead>
                    <TableHead>批次说明</TableHead>
                    <TableHead>绑定版本</TableHead>
                    <TableHead>数量</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>上传时间</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detailJdBatches.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-[#667085]">
                        暂无简历上传批次
                      </TableCell>
                    </TableRow>
                  ) : (
                    detailJdBatches.map((batch) => (
                      <TableRow key={batch.id} onClick={() => onOpenBatchesForJd(detailJd.id)}>
                        <TableCell className="font-mono text-[12.5px] font-medium tabular-nums">
                          {batch.batchCode}
                        </TableCell>
                        <TableCell className="font-medium text-[#101828]">{batch.label}</TableCell>
                        <TableCell>
                          <Badge color="gray">{batch.jdVersion}</Badge>
                        </TableCell>
                        <TableCell className="tabular-nums">
                          共 {batch.totalCount} 份
                          {batch.failedCount > 0 && (
                            <span className="ml-1.5 text-red-600">({batch.failedCount} 失败)</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {batch.status === 'partial_failed' ? (
                            <Badge color="warning">部分失败</Badge>
                          ) : (
                            <Badge color="success">入库完成</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-[12.5px] text-[#667085] tabular-nums">
                          {formatShortTime(batch.uploadedAt)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </section>
      )}

      {/* Create / Edit JD Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!submitting) setModalOpen(false);
        }}
        title={editingJd ? `编辑 JD 与面试题目（${editingJd.currentVersion}）` : '新建职位 JD'}
        maxWidthClass="max-w-3xl"
        footer={
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#d0d5dd] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#344054]"
            >
              取消
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleSaveJd}
              className="rounded-lg bg-[#465fff] px-4 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#364ce6] disabled:opacity-50"
            >
              {submitting ? '保存中...' : editingJd ? '保存更改' : '创建 JD'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">
                职位名称 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：高级前端开发工程师"
                className="w-full rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-[13px] focus:border-[#465fff] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">所属部门</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-[13px] focus:border-[#465fff] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">职级范围</label>
              <input
                type="text"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="w-full rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-[13px] focus:border-[#465fff] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">工作地点</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-[13px] focus:border-[#465fff] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">
              核心考察维度（顿号或逗号分隔）
            </label>
            <input
              type="text"
              value={dimensionsText}
              onChange={(e) => setDimensionsText(e.target.value)}
              className="w-full rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-[13px] focus:border-[#465fff] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">岗位职责</label>
              <textarea
                rows={4}
                value={responsibilities}
                onChange={(e) => setResponsibilities(e.target.value)}
                className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-[13px] focus:border-[#465fff] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">
                任职要求 <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={4}
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                className="w-full rounded-lg border border-[#d0d5dd] px-3 py-2 text-[13px] focus:border-[#465fff] focus:outline-none"
              />
            </div>
          </div>

          {editingJd && (
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-[#344054]">
                版本变更说明（选填）
              </label>
              <input
                type="text"
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="修改核心要求或题目将自动递增版本号"
                className="w-full rounded-lg border border-[#d0d5dd] px-3 py-1.5 text-[13px] focus:border-[#465fff] focus:outline-none"
              />
            </div>
          )}

          <div className="border-t border-[#eaecf0] pt-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="text-[13.5px] font-semibold text-[#101828]">面试问题</div>
              <button
                type="button"
                onClick={addQuestionRow}
                className="inline-flex items-center gap-1 rounded-md border border-[#d0d5dd] px-2.5 py-1 text-[12px] font-medium text-[#344054] hover:border-[#465fff] hover:text-[#465fff]"
              >
                <Plus className="h-3.5 w-3.5" />
                添加题目
              </button>
            </div>

            <div className="space-y-3">
              {questionsDraft.map((q, idx) => (
                <div
                  key={q.id}
                  className="space-y-2 rounded-lg border border-[#e4e7ec] bg-[#f9fafb] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[12.5px] font-semibold text-[#465fff] tabular-nums">
                        Q{idx + 1}
                      </span>
                      <select
                        value={q.category}
                        onChange={(e) =>
                          setQuestionsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, category: e.target.value as QuestionCategory }
                                : item
                            )
                          )
                        }
                        className="rounded border border-[#d0d5dd] bg-white px-2 py-1 text-[12px]"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1 text-[12px] text-[#667085]">
                        <input
                          type="number"
                          min={30}
                          max={300}
                          step={15}
                          value={q.suggestedDurationSec}
                          onChange={(e) =>
                            setQuestionsDraft((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, suggestedDurationSec: Number(e.target.value) || 90 }
                                  : item
                              )
                            )
                          }
                          className="w-16 rounded border border-[#d0d5dd] bg-white px-1.5 py-0.5 text-center font-mono text-[12px] tabular-nums"
                        />
                        <span>秒</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveQuestion(idx, -1)}
                        aria-label="上移"
                        className="rounded p-1 text-[#667085] hover:bg-white hover:text-[#101828] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === questionsDraft.length - 1}
                        onClick={() => moveQuestion(idx, 1)}
                        aria-label="下移"
                        className="rounded p-1 text-[#667085] hover:bg-white hover:text-[#101828] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={questionsDraft.length <= 1}
                        onClick={() => removeQuestion(idx)}
                        aria-label="删除"
                        className="rounded p-1 text-red-500 hover:bg-red-50 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={q.prompt}
                    onChange={(e) =>
                      setQuestionsDraft((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, prompt: e.target.value } : item))
                      )
                    }
                    placeholder="面试题目内容"
                    className="w-full rounded-md border border-[#d0d5dd] bg-white px-2.5 py-1.5 text-[13px] focus:border-[#465fff] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={q.evaluationPoints}
                    onChange={(e) =>
                      setQuestionsDraft((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, evaluationPoints: e.target.value } : item
                        )
                      )
                    }
                    placeholder="考察要点（选填，仅 HR 与 AI 参考）"
                    className="w-full rounded-md border border-[#d0d5dd] bg-white px-2.5 py-1 text-[12px] text-[#475467] focus:border-[#465fff] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* Version Snapshot History Modal */}
      <Modal
        isOpen={versionModalOpen && Boolean(detailJd)}
        onClose={() => setVersionModalOpen(false)}
        title={`版本历史快照 · ${detailJd?.title || ''}`}
        maxWidthClass="max-w-2xl"
        footer={
          <button
            type="button"
            onClick={() => setVersionModalOpen(false)}
            className="rounded-lg border border-[#d0d5dd] bg-white px-3.5 py-1.5 text-[12.5px] font-medium text-[#344054]"
          >
            关闭
          </button>
        }
      >
        <div className="space-y-3">
          {detailJd?.versions
            .slice()
            .reverse()
            .map((v) => (
              <div key={v.version} className="rounded-lg border border-[#e4e7ec] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge color={v.version === detailJd.currentVersion ? 'brand' : 'gray'}>
                      {v.version}
                    </Badge>
                    <span className="text-[12.5px] text-[#667085] tabular-nums">
                      {formatDateTime(v.createdAt)}
                    </span>
                  </div>
                  <span className="text-[12px] text-[#667085] tabular-nums">
                    {v.questions.length} 道题
                  </span>
                </div>
                {v.changeNote && (
                  <p className="mt-1.5 text-[13px] text-[#1d2939]">{v.changeNote}</p>
                )}
              </div>
            ))}
        </div>
      </Modal>
    </div>
  );
}

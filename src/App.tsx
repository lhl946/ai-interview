import React, { useCallback, useEffect, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { AppLayout, type AdminRoute } from './layout/admin/AppLayout';
import { api, type BootstrapResponse } from './lib/api';
import { AnswerComparisonPage } from './pages/admin/AnswerComparisonPage';
import { BatchesAndScreeningPage } from './pages/admin/BatchesAndScreeningPage';
import { DashboardPage } from './pages/admin/DashboardPage';
import { InterviewReviewsPage } from './pages/admin/InterviewReviewsPage';
import { InvitationsPage } from './pages/admin/InvitationsPage';
import { JDManagementPage } from './pages/admin/JDManagementPage';
import { CandidateInterviewPage } from './pages/candidate/CandidateInterviewPage';

function getInitialTokenFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('interviewToken');
  return token && token.trim() ? token.trim() : null;
}

function AppContent() {
  const toast = useToast();

  // If opened directly with ?interviewToken=..., enter strict isolated Candidate view
  const [directCandidateMode] = useState<boolean>(() => Boolean(getInitialTokenFromUrl()));
  const [candidateToken, setCandidateToken] = useState<string | null>(() =>
    getInitialTokenFromUrl()
  );

  const [activeRoute, setActiveRoute] = useState<AdminRoute>('dashboard');
  const [data, setData] = useState<BootstrapResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(!candidateToken);
  const [loadError, setLoadError] = useState<string>('');

  // Cross-page navigation context
  const [focusJdId, setFocusJdId] = useState<string | undefined>(undefined);
  const [focusBatchId, setFocusBatchId] = useState<string | undefined>(undefined);
  const [focusSessionId, setFocusSessionId] = useState<string | undefined>(undefined);
  const [listResetKey, setListResetKey] = useState<number>(0);
  const [activeJdTitle, setActiveJdTitle] = useState<string | null>(null);
  const [activeSessionCandidate, setActiveSessionCandidate] = useState<string | null>(null);
  const [compareContext, setCompareContext] = useState<{
    jdId?: string;
    version?: string;
    questionId?: string;
  }>({});

  const refreshData = useCallback(async () => {
    try {
      const res = await api.getBootstrap();
      setData(res);
      setLoadError('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '加载系统数据失败';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!candidateToken) {
      refreshData();
    }
  }, [candidateToken, refreshData]);

  // Listen to browser back/forward for ?interviewToken
  useEffect(() => {
    const onPopState = () => {
      setCandidateToken(getInitialTokenFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openCandidatePortal = (token: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('interviewToken', token);
    window.history.pushState({}, '', url.toString());
    setCandidateToken(token);
  };

  const exitCandidatePortal = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('interviewToken');
    window.history.pushState({}, '', url.toString());
    setCandidateToken(null);
    setLoading(true);
    refreshData();
  };

  const handleSidebarNavigate = (route: AdminRoute) => {
    setFocusJdId(undefined);
    setFocusBatchId(undefined);
    setFocusSessionId(undefined);
    setActiveJdTitle(null);
    setActiveSessionCandidate(null);
    setListResetKey((k) => k + 1);
    setActiveRoute(route);
  };

  // Candidate Interview View (US-05 & US-06)
  if (candidateToken) {
    return (
      <CandidateInterviewPage
        token={candidateToken}
        onExitToAdmin={directCandidateMode ? undefined : exitCandidatePortal}
      />
    );
  }

  const routeBreadcrumbs: Record<AdminRoute, string[]> = {
    dashboard: ['AI-Interview 管理门户', '招聘工作台'],
    jds: activeJdTitle
      ? ['职位与初筛', 'JD 与题库配置', activeJdTitle]
      : ['职位与初筛', 'JD 与题库配置'],
    batches: ['职位与初筛', '简历批次与初筛'],
    invitations: ['职位与初筛', '邀请与链接管理'],
    reviews: activeSessionCandidate
      ? ['面试与复核', 'AI 面试复核', activeSessionCandidate]
      : ['面试与复核', 'AI 面试复核'],
    compare: ['面试与复核', '逐题横向对比'],
  };

  return (
    <AppLayout
      activeRoute={activeRoute}
      onNavigate={handleSidebarNavigate}
      breadcrumb={routeBreadcrumbs[activeRoute]}
      pendingScreeningCount={data?.summary.pendingScreening ?? 0}
      pendingReviewCount={data?.summary.pendingInterviewReviews ?? 0}
    >
      {loading && !data ? (
        <div className="rounded-lg border border-[#e4e7ec] bg-white p-12 text-center text-[13px] text-[#667085]">
          正在加载 AI-Interview 管理门户数据...
        </div>
      ) : loadError && !data ? (
        <div className="rounded-lg border border-red-200 bg-white p-8 text-center">
          <p className="text-[13.5px] font-medium text-red-700">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              refreshData();
            }}
            className="mt-3 rounded-lg bg-[#465fff] px-4 py-1.5 text-[12.5px] font-medium text-white"
          >
            重新加载
          </button>
        </div>
      ) : data ? (
        <>
          {activeRoute === 'dashboard' && (
            <DashboardPage
              summary={data.summary}
              jds={data.jds}
              batches={data.batches}
              candidates={data.candidates}
              invitations={data.invitations}
              sessions={data.sessions}
              onGoJDs={(jdId) => {
                setFocusJdId(jdId);
                setActiveJdTitle(null);
                setActiveRoute('jds');
              }}
              onGoBatches={(jdId, batchId) => {
                setFocusJdId(jdId);
                setFocusBatchId(batchId);
                setActiveRoute('batches');
              }}
              onGoInvitations={() => setActiveRoute('invitations')}
              onGoReviewSession={(sessionId) => {
                setFocusSessionId(sessionId);
                setActiveRoute('reviews');
              }}
              onOpenCandidatePortal={openCandidatePortal}
            />
          )}

          {activeRoute === 'jds' && (
            <JDManagementPage
              jds={data.jds}
              batches={data.batches}
              candidates={data.candidates}
              initialSelectedJdId={focusJdId}
              listResetKey={listResetKey}
              onActiveJdChange={(jd) => setActiveJdTitle(jd ? jd.title : null)}
              onRefresh={refreshData}
              onOpenBatchesForJd={(jdId) => {
                setFocusJdId(jdId);
                setFocusBatchId(undefined);
                setActiveRoute('batches');
              }}
              onOpenCompareForQuestion={(jdId, version, questionId) => {
                setCompareContext({ jdId, version, questionId });
                setActiveRoute('compare');
              }}
            />
          )}

          {activeRoute === 'batches' && (
            <BatchesAndScreeningPage
              jds={data.jds}
              batches={data.batches}
              candidates={data.candidates}
              initialJdId={focusJdId}
              initialBatchId={focusBatchId}
              listResetKey={listResetKey}
              onRefresh={refreshData}
              onGoInvitations={() => setActiveRoute('invitations')}
            />
          )}

          {activeRoute === 'invitations' && (
            <InvitationsPage
              jds={data.jds}
              candidates={data.candidates}
              invitations={data.invitations}
              onRefresh={refreshData}
              onOpenCandidatePortal={openCandidatePortal}
              onGoReviewSession={(sessionId) => {
                setFocusSessionId(sessionId);
                setActiveRoute('reviews');
              }}
            />
          )}

          {activeRoute === 'reviews' && (
            <InterviewReviewsPage
              sessions={data.sessions}
              initialSessionId={focusSessionId}
              listResetKey={listResetKey}
              onActiveSessionChange={(sess) =>
                setActiveSessionCandidate(sess ? sess.candidateName : null)
              }
              onRefresh={refreshData}
              onOpenCompare={(jdId, version, questionId) => {
                setCompareContext({ jdId, version, questionId });
                setActiveRoute('compare');
              }}
            />
          )}

          {activeRoute === 'compare' && (
            <AnswerComparisonPage
              jds={data.jds}
              batches={data.batches}
              sessions={data.sessions}
              initialJdId={compareContext.jdId}
              initialVersion={compareContext.version}
              initialQuestionId={compareContext.questionId}
              onGoReviewSession={(sessionId) => {
                setFocusSessionId(sessionId);
                setActiveRoute('reviews');
              }}
            />
          )}
        </>
      ) : null}
    </AppLayout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </ThemeProvider>
  );
}

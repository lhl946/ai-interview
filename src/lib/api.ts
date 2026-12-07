import type {
  CandidateResume,
  InterviewInvitation,
  InterviewSession,
  JobDescription,
  PortalSummary,
  ResumeBatch,
} from '../types/interview';

export interface BootstrapResponse {
  summary: PortalSummary;
  jds: JobDescription[];
  batches: ResumeBatch[];
  candidates: CandidateResume[];
  invitations: InterviewInvitation[];
  sessions: InterviewSession[];
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      typeof data?.error === 'string'
        ? data.error
        : typeof data?.message === 'string'
          ? data.message
          : `请求失败 (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const api = {
  getBootstrap: () => requestJson<BootstrapResponse>('/api/bootstrap'),

  createJD: (payload: Record<string, unknown>) =>
    requestJson<{ jd: JobDescription }>('/api/jds', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateJD: (id: string, payload: Record<string, unknown>) =>
    requestJson<{ jd: JobDescription; versionBumped: boolean }>(`/api/jds/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateJDStatus: (id: string, status: 'active' | 'inactive') =>
    requestJson<{ jd: JobDescription }>(`/api/jds/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  uploadBatch: (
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
  ) =>
    requestJson<{ batch: ResumeBatch; candidates: CandidateResume[] }>(
      `/api/jds/${jdId}/batches`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  retryCandidateParse: (candidateId: string, rawText: string, operator = 'Amei (HRBP)') =>
    requestJson<{ candidate: CandidateResume; batch?: ResumeBatch }>(
      `/api/candidates/${candidateId}/retry-parse`,
      {
        method: 'POST',
        body: JSON.stringify({ rawText, operator }),
      }
    ),

  screenCandidate: (candidateId: string) =>
    requestJson<{ candidate: CandidateResume }>(`/api/candidates/${candidateId}/screen`, {
      method: 'POST',
    }),

  screenBatchAll: (batchId: string) =>
    requestJson<{
      processed: number;
      succeeded: number;
      failed: number;
      lastError?: string;
    }>(`/api/batches/${batchId}/screen-all`, {
      method: 'POST',
    }),

  reviewCandidate: (
    candidateId: string,
    payload: {
      decision: 'approved' | 'rejected' | 'override_pass';
      note: string;
      operator?: string;
    }
  ) =>
    requestJson<{ candidate: CandidateResume }>(
      `/api/candidates/${candidateId}/human-review`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  batchApproveCandidates: (candidateIds: string[], operator = 'Amei (HRBP)') =>
    requestJson<{ updatedCount: number }>('/api/candidates/batch-approve', {
      method: 'POST',
      body: JSON.stringify({ candidateIds, operator }),
    }),

  batchCreateInvitations: (payload: {
    candidateIds: string[];
    validHours: number;
    reconnectWindowMin: number;
    createdBy?: string;
  }) =>
    requestJson<{
      invitations: InterviewInvitation[];
      skipped: Array<{ candidateId: string; reason: string }>;
    }>('/api/invitations/batch-create', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  revokeInvitation: (invitationId: string, operator = 'Amei (HRBP)') =>
    requestJson<{ invitation: InterviewInvitation }>(
      `/api/invitations/${invitationId}/revoke`,
      {
        method: 'POST',
        body: JSON.stringify({ operator }),
      }
    ),

  reissueInvitation: (invitationId: string, validHours = 24, operator = 'Amei (HRBP)') =>
    requestJson<{ invitation: InterviewInvitation }>(
      `/api/invitations/${invitationId}/reissue`,
      {
        method: 'POST',
        body: JSON.stringify({ validHours, operator }),
      }
    ),

  // Candidate-facing API
  getCandidateInterview: (token: string) =>
    requestJson<{
      valid: boolean;
      invitation: {
        id: string;
        token: string;
        candidateName: string;
        jdTitle: string;
        jdVersion: string;
        status: InterviewInvitation['status'];
        expiresAt: string;
        reconnectWindowMin: number;
        consentedAt?: string;
        deviceCheckPassedAt?: string;
        currentQuestionIndex: number;
        startedAt?: string;
        completedAt?: string;
      };
      questions: Array<{
        id: string;
        order: number;
        category: string;
        prompt: string;
        suggestedDurationSec: number;
      }>;
      answeredQuestionIds: string[];
      noticeText: string;
    }>(`/api/interview/${encodeURIComponent(token)}`),

  submitConsentAndDevice: (
    token: string,
    payload: {
      consented: boolean;
      cameraOk: boolean;
      micOk: boolean;
      fallbackDemoMode?: boolean;
      deviceSummary?: string;
    }
  ) =>
    requestJson<{ ok: boolean }>(`/api/interview/${encodeURIComponent(token)}/consent-device`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  startInterview: (token: string) =>
    requestJson<{ sessionId: string; currentQuestionIndex: number }>(
      `/api/interview/${encodeURIComponent(token)}/start`,
      { method: 'POST' }
    ),

  getQuestionTts: (token: string, questionIndex: number) =>
    requestJson<{ audioBase64: string; mimeType: string }>(
      `/api/interview/${encodeURIComponent(token)}/tts`,
      {
        method: 'POST',
        body: JSON.stringify({ questionIndex }),
      }
    ),

  submitInterviewAnswer: (token: string, payload: Record<string, unknown>) =>
    requestJson<{ answer: unknown; nextQuestionIndex: number }>(
      `/api/interview/${encodeURIComponent(token)}/answer`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  interruptInterview: (token: string, reason: string) =>
    requestJson<{ ok: boolean }>(`/api/interview/${encodeURIComponent(token)}/interrupt`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  completeInterview: (
    token: string,
    payload: {
      fullVideoBase64?: string;
      fullVideoMimeType?: string;
      totalDurationSec: number;
    }
  ) =>
    requestJson<{ ok: boolean; session: InterviewSession }>(
      `/api/interview/${encodeURIComponent(token)}/complete`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  // HR Session Review
  reviewInterviewSession: (
    sessionId: string,
    payload: {
      status: 'pass_to_next' | 'hold' | 'reject';
      comment: string;
      operator?: string;
    }
  ) =>
    requestJson<{ session: InterviewSession }>(`/api/sessions/${sessionId}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAnswerNote: (
    sessionId: string,
    questionId: string,
    payload: { hrNote?: string; hrTag?: '亮点' | '待确认' | '存疑' | '' }
  ) =>
    requestJson<{ answer: unknown }>(`/api/sessions/${sessionId}/answers/${questionId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

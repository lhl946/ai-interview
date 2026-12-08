export type JDStatus = 'active' | 'inactive';

export type QuestionCategory = '专业能力' | '项目深挖' | '场景题' | '通用素质';
export type QuestionSourceType = 'standalone' | 'ordered_group';

export interface InterviewQuestion {
  id: string;
  order: number;
  category: QuestionCategory;
  prompt: string;
  evaluationPoints: string;
  suggestedDurationSec: number;
}

export interface QuestionGroup {
  id: string;
  title: string;
  description?: string;
  /** Strictly ordered questions within this dependent group (1..N) */
  questions: InterviewQuestion[];
}

export interface JDVersionSnapshot {
  version: string;
  createdAt: string;
  title: string;
  department: string;
  level: string;
  responsibilities: string;
  requirements: string;
  keyDimensions: string[];
  /** Standalone questions (independent, can be drawn individually) */
  questions: InterviewQuestion[];
  /** Ordered dependent question groups (drawn as an atomic unit, asked in strict intra-group order) */
  questionGroups: QuestionGroup[];
  changeNote?: string;
}

export interface JobDescription {
  id: string;
  code: string;
  title: string;
  department: string;
  level: string;
  location: string;
  status: JDStatus;
  currentVersion: string;
  responsibilities: string;
  requirements: string;
  keyDimensions: string[];
  /** Standalone questions */
  questions: InterviewQuestion[];
  /** Ordered dependent question groups */
  questionGroups: QuestionGroup[];
  versions: JDVersionSnapshot[];
  createdAt: string;
  updatedAt: string;
  owner: string;
}

export interface SessionQuestionPlanItem {
  sequence: number;
  questionId: string;
  sourceType: QuestionSourceType;
  category: QuestionCategory;
  prompt: string;
  evaluationPoints: string;
  suggestedDurationSec: number;
  groupId?: string;
  groupTitle?: string;
  groupOrder?: number;
  groupSize?: number;
}

export interface SessionQuestionPlan {
  planId: string;
  jdId: string;
  jdCode: string;
  jdTitle: string;
  jdVersion: string;
  candidateId: string;
  candidateName: string;
  sessionId: string;
  invitationId: string;
  generatedAt: string;
  poolStandaloneCount: number;
  poolGroupCount: number;
  drawnStandaloneCount: number;
  drawnGroupCount: number;
  reconnectRestoredCount: number;
  lastRestoredAt?: string;
  items: SessionQuestionPlanItem[];
}

export type BatchStatus = 'processing' | 'completed' | 'partial_failed';

export interface ResumeBatch {
  id: string;
  batchCode: string;
  jdId: string;
  jdVersion: string;
  label: string;
  uploadedBy: string;
  uploadedAt: string;
  status: BatchStatus;
  totalCount: number;
  parsedCount: number;
  failedCount: number;
}

export type ParseStatus = 'parsed' | 'failed';
export type AIScreeningStatus = 'pending' | 'recommend_pass' | 'recommend_reject' | 'failed';
export type HumanReviewDecision = 'pending' | 'approved' | 'rejected' | 'override_pass';

export interface AuditLogEntry {
  id: string;
  action: string;
  operator: string;
  note: string;
  timestamp: string;
  previousState?: string;
  nextState?: string;
}

export interface CandidateResume {
  id: string;
  jdId: string;
  jdVersion: string;
  batchId: string;
  batchCode: string;
  fileName: string;
  fileSizeBytes: number;
  name: string;
  email: string;
  phone: string;
  yearsOfExperience: string;
  currentRole: string;
  education: string;
  rawText: string;
  parseStatus: ParseStatus;
  parseError?: string;
  isDuplicate?: boolean;
  duplicateOfBatchCode?: string;
  duplicateOfCandidateId?: string;
  // AI pre-screening (US-03)
  aiStatus: AIScreeningStatus;
  aiSummary?: string;
  aiStrengths?: string[];
  aiRisks?: string[];
  aiEvidenceQuotes?: string[];
  aiError?: string;
  aiScreenedAt?: string;
  // Human review (distinct from AI suggestion)
  humanDecision: HumanReviewDecision;
  humanNote?: string;
  humanReviewedBy?: string;
  humanReviewedAt?: string;
  auditLogs: AuditLogEntry[];
  createdAt: string;
}

export type InvitationStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'interrupted'
  | 'expired'
  | 'revoked';

export interface InterviewInvitation {
  id: string;
  token: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  jdId: string;
  jdTitle: string;
  jdVersion: string;
  batchId: string;
  batchCode: string;
  status: InvitationStatus;
  validHours: number;
  reconnectWindowMin: number;
  expiresAt: string;
  createdBy: string;
  createdAt: string;
  revokedAt?: string;
  revokedBy?: string;
  accessCount: number;
  lastAccessAt?: string;
  startedAt?: string;
  completedAt?: string;
  currentQuestionIndex: number;
  consentedAt?: string;
  deviceCheckPassedAt?: string;
  deviceSummary?: string;
  sessionId?: string;
}

export type TranscriptStatus = 'transcribed' | 'low_confidence' | 'failed' | 'unanswered' | 'interrupted';

export interface QuestionAnswerRecord {
  questionId: string;
  questionOrder: number;
  questionPrompt: string;
  questionCategory: QuestionCategory;
  jdVersion: string;
  sourceType?: QuestionSourceType;
  groupId?: string;
  groupTitle?: string;
  groupOrder?: number;
  groupSize?: number;
  startedAtSec: number;
  endedAtSec: number;
  durationSec: number;
  transcriptStatus: TranscriptStatus;
  transcriptText: string;
  transcriptConfidence?: number;
  audioUrl?: string;
  videoUrl?: string;
  aiQuestionSummary?: string;
  aiKeyPoints?: string[];
  aiConcernNote?: string;
  hrNote?: string;
  hrTag?: '亮点' | '待确认' | '存疑' | '';
}

export interface SuspiciousHint {
  id: string;
  timestampSec: number;
  category: '页面切换' | '长时静默' | '断线重连' | '异常中断' | '音频异常';
  detail: string;
  severity: 'info' | 'warning';
}

export type AIFitSuggestion = 'recommend_next' | 'manual_focus' | 'not_recommend' | 'pending';
export type HRInterviewReviewStatus = 'pending' | 'pass_to_next' | 'hold' | 'reject';
export type InterviewRunStatus = 'completed' | 'interrupted' | 'failed' | 'in_progress';

export interface InterviewSession {
  id: string;
  invitationId: string;
  token: string;
  candidateId: string;
  candidateName: string;
  jdId: string;
  jdTitle: string;
  jdVersion: string;
  batchId: string;
  batchCode: string;
  runStatus: InterviewRunStatus;
  startedAt: string;
  endedAt?: string;
  totalDurationSec: number;
  recordingUrl?: string;
  recordingMimeType?: string;
  /** Saved per-session drawn question plan (locked once generated, restored on reconnect) */
  questionPlan?: SessionQuestionPlan;
  answers: QuestionAnswerRecord[];
  suspiciousHints: SuspiciousHint[];
  // AI assessment (strictly advisory)
  aiFitSuggestion: AIFitSuggestion;
  aiOverallSummary?: string;
  aiStrengths?: string[];
  aiConcerns?: string[];
  aiSuspiciousNote?: string;
  aiEvaluatedAt?: string;
  // HR human review (strictly separated)
  hrReviewStatus: HRInterviewReviewStatus;
  hrReviewComment?: string;
  hrReviewedBy?: string;
  hrReviewedAt?: string;
  auditLogs: AuditLogEntry[];
}

export interface PortalSummary {
  totalJDs: number;
  activeJDs: number;
  totalBatches: number;
  totalCandidates: number;
  pendingScreening: number;
  eligibleForInvite: number;
  activeInvitations: number;
  pendingInterviewReviews: number;
}

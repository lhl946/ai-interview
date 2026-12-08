import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Mic,
  PauseCircle,
  Play,
  RefreshCw,
  Square,
  Volume2,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge/Badge';
import { HelpTip } from '../../components/ui/popover/HelpTip';
import { useToast } from '../../context/ToastContext';
import { api, type PublicPlanQuestion } from '../../lib/api';
import { formatDateTime, formatDuration } from '../../lib/format';
import type { InterviewInvitation } from '../../types/interview';

interface CandidateInterviewPageProps {
  token: string;
  onExitToAdmin?: () => void;
}

interface TokenData {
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
  planId?: string;
  isPlanLocked: boolean;
  poolInfo: {
    standaloneCount: number;
    groupCount: number;
  };
  questions: PublicPlanQuestion[];
  answeredQuestionIds: string[];
  noticeText: string;
}

type Stage = 'loading' | 'error' | 'terminal' | 'onboarding' | 'interview' | 'submitting' | 'done';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function CandidateInterviewPage({
  token,
  onExitToAdmin,
}: CandidateInterviewPageProps) {
  const toast = useToast();
  const [stage, setStage] = useState<Stage>('loading');
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState<TokenData | null>(null);
  const [planId, setPlanId] = useState<string | undefined>(undefined);
  const [planQuestions, setPlanQuestions] = useState<PublicPlanQuestion[]>([]);

  // Onboarding (US-05)
  const [consented, setConsented] = useState(false);
  const [cameraOk, setCameraOk] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [deviceError, setDeviceError] = useState('');
  const [checkingDevices, setCheckingDevices] = useState(false);
  const [fallbackDemoMode, setFallbackDemoMode] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState('');
  const [selectedAudioId, setSelectedAudioId] = useState('');
  const [starting, setStarting] = useState(false);

  // Media refs
  const streamRef = useRef<MediaStream | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const interviewVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const sessionRecorderRef = useRef<MediaRecorder | null>(null);
  const sessionChunksRef = useRef<Blob[]>([]);
  const questionRecorderRef = useRef<MediaRecorder | null>(null);
  const questionChunksRef = useRef<Blob[]>([]);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);

  // Interview runtime (US-06)
  const [currentIdx, setCurrentIdx] = useState(0);
  const [sessionElapsedSec, setSessionElapsedSec] = useState(0);
  const [questionElapsedSec, setQuestionElapsedSec] = useState(0);
  const questionStartSessionSecRef = useRef(0);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [isRecordingAnswer, setIsRecordingAnswer] = useState(false);
  const [manualText, setManualText] = useState('');
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const pendingHintsRef = useRef<
    Array<{ timestampSec: number; category: string; detail: string; severity: 'info' | 'warning' }>
  >([]);
  const blurStartRef = useRef<number | null>(null);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const stopAllMedia = useCallback(() => {
    stopAudioMeter();
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (questionRecorderRef.current && questionRecorderRef.current.state !== 'inactive') {
      try {
        questionRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (sessionRecorderRef.current && sessionRecorderRef.current.state !== 'inactive') {
      try {
        sessionRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, [stopAudioMeter]);

  useEffect(() => {
    return () => {
      stopAllMedia();
    };
  }, [stopAllMedia]);

  // Load token data
  useEffect(() => {
    let cancelled = false;
    setStage('loading');
    setLoadError('');

    api
      .getCandidateInterview(token)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setPlanId(res.planId);
        setPlanQuestions(res.questions);
        const st = res.invitation.status;
        if (st === 'expired' || st === 'revoked' || st === 'completed') {
          setStage('terminal');
        } else {
          setCurrentIdx(
            res.questions.length > 0
              ? Math.min(res.invitation.currentQuestionIndex || 0, res.questions.length - 1)
              : 0
          );
          if (res.invitation.consentedAt) setConsented(true);
          setStage('onboarding');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : '面试链接校验失败');
        setStage('error');
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  // Attach live stream to active video element whenever stage or stream changes
  useEffect(() => {
    const stream = streamRef.current;
    if (!stream) return;
    if (stage === 'onboarding' && previewVideoRef.current) {
      previewVideoRef.current.srcObject = stream;
    }
    if (stage === 'interview' && interviewVideoRef.current) {
      interviewVideoRef.current.srcObject = stream;
    }
  }, [stage, cameraOk]);

  // Session & per-question timers during interview
  useEffect(() => {
    if (stage !== 'interview') return;
    const timer = setInterval(() => {
      setSessionElapsedSec((s) => s + 1);
      setQuestionElapsedSec((q) => q + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [stage]);

  // Lightweight behavioral clue observer (strictly objective review hints)
  useEffect(() => {
    if (stage !== 'interview') return;

    const handleVisibility = () => {
      if (document.hidden) {
        blurStartRef.current = Date.now();
      } else if (blurStartRef.current) {
        const awaySec = Math.round((Date.now() - blurStartRef.current) / 1000);
        blurStartRef.current = null;
        if (awaySec >= 3) {
          pendingHintsRef.current.push({
            timestampSec: sessionElapsedSec,
            category: '页面切换',
            detail: `作答期间检测到页面切出/后台停留约 ${awaySec} 秒，随后切回面试页。`,
            severity: 'warning',
          });
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [stage, sessionElapsedSec]);

  const runDeviceCheck = async (videoId?: string, audioId?: string) => {
    setCheckingDevices(true);
    setDeviceError('');
    setFallbackDemoMode(false);
    stopAudioMeter();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraOk(false);
      setMicOk(false);
      setDeviceError(
        '当前浏览器环境不支持摄像头/麦克风接口（请使用最新版桌面端 Chrome / Edge 并在 HTTPS 环境下打开）。'
      );
      setCheckingDevices(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoId ? { deviceId: { exact: videoId } } : true,
        audio: audioId ? { deviceId: { exact: audioId } } : true,
      });

      streamRef.current = stream;
      const hasVideo = stream.getVideoTracks().length > 0;
      const hasAudio = stream.getAudioTracks().length > 0;
      setCameraOk(hasVideo);
      setMicOk(hasAudio);

      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = stream;
      }

      // Enumerate devices for switcher
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids = devices.filter((d) => d.kind === 'videoinput');
      const auds = devices.filter((d) => d.kind === 'audioinput');
      setVideoDevices(vids);
      setAudioDevices(auds);
      if (!videoId && vids[0]) setSelectedVideoId(vids[0].deviceId);
      if (!audioId && auds[0]) setSelectedAudioId(auds[0].deviceId);

      // Start Web Audio mic meter
      if (hasAudio) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const arr = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            analyser.getByteTimeDomainData(arr);
            let sum = 0;
            for (let i = 0; i < arr.length; i++) {
              const v = (arr[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / arr.length);
            setMicLevel(Math.min(100, Math.round(rms * 340)));
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      }

      toast.success('摄像头与麦克风权限校验通过');
    } catch (err) {
      setCameraOk(false);
      setMicOk(false);
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setDeviceError(
          '摄像头或麦克风权限被拒绝。请点击浏览器地址栏左侧的权限图标，允许本站点使用摄像头与麦克风后点击「重新检测」。'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setDeviceError(
          '未检测到可用的摄像头或麦克风硬件设备，请检查外接设备连接后点击「重新检测」。'
        );
      } else {
        setDeviceError(
          `设备校验未通过（${err instanceof Error ? err.message : '设备不可用'}），请检查是否被其他视频软件占用后重试。`
        );
      }
    } finally {
      setCheckingDevices(false);
    }
  };

  const playQuestionVoice = useCallback(
    async (idx: number, promptText: string) => {
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
        ttsAudioRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }

      setTtsLoading(true);
      try {
        const res = await api.getQuestionTts(token, idx);
        if (res.audioBase64 && res.mimeType) {
          const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
          ttsAudioRef.current = audio;
          audio.onplay = () => setTtsPlaying(true);
          audio.onended = () => setTtsPlaying(false);
          audio.onerror = () => setTtsPlaying(false);
          await audio.play();
        } else if ('speechSynthesis' in window) {
          const utter = new SpeechSynthesisUtterance(promptText);
          utter.lang = 'zh-CN';
          utter.onstart = () => setTtsPlaying(true);
          utter.onend = () => setTtsPlaying(false);
          utter.onerror = () => setTtsPlaying(false);
          window.speechSynthesis.speak(utter);
        }
      } catch {
        if ('speechSynthesis' in window) {
          const utter = new SpeechSynthesisUtterance(promptText);
          utter.lang = 'zh-CN';
          utter.onstart = () => setTtsPlaying(true);
          utter.onend = () => setTtsPlaying(false);
          window.speechSynthesis.speak(utter);
        }
      } finally {
        setTtsLoading(false);
      }
    },
    [token]
  );

  const startQuestionRecording = useCallback(() => {
    questionChunksRef.current = [];
    if (!streamRef.current || fallbackDemoMode) {
      setIsRecordingAnswer(true);
      return;
    }
    try {
      const audioOnlyStream = new MediaStream(streamRef.current.getAudioTracks());
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const rec = new MediaRecorder(audioOnlyStream, { mimeType: mime });
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          questionChunksRef.current.push(ev.data);
        }
      };
      rec.start(1000);
      questionRecorderRef.current = rec;
      setIsRecordingAnswer(true);
    } catch {
      setIsRecordingAnswer(true);
    }
  }, [fallbackDemoMode]);

  const stopQuestionRecordingAndCollect = useCallback((): Promise<{
    base64?: string;
    mimeType?: string;
  }> => {
    return new Promise((resolve) => {
      const rec = questionRecorderRef.current;
      if (!rec || rec.state === 'inactive') {
        setIsRecordingAnswer(false);
        resolve({});
        return;
      }
      rec.onstop = async () => {
        setIsRecordingAnswer(false);
        const blob = new Blob(questionChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        questionChunksRef.current = [];
        if (blob.size < 200) {
          resolve({});
          return;
        }
        try {
          const base64 = await blobToBase64(blob);
          resolve({ base64, mimeType: blob.type || 'audio/webm' });
        } catch {
          resolve({});
        }
      };
      try {
        rec.stop();
      } catch {
        setIsRecordingAnswer(false);
        resolve({});
      }
    });
  }, []);

  const handleStartInterview = async () => {
    if (!data) return;
    if (!consented) {
      toast.warning('请先阅读并勾选同意面试说明与音视频采集须知');
      return;
    }
    if (!(cameraOk && micOk) && !fallbackDemoMode) {
      toast.warning('请先完成摄像头与麦克风设备校验');
      return;
    }

    setStarting(true);
    try {
      const camLabel =
        videoDevices.find((d) => d.deviceId === selectedVideoId)?.label || '默认摄像头';
      const micLabel =
        audioDevices.find((d) => d.deviceId === selectedAudioId)?.label || '默认麦克风';

      await api.submitConsentAndDevice(token, {
        consented: true,
        cameraOk,
        micOk,
        fallbackDemoMode,
        deviceSummary: fallbackDemoMode
          ? '无物理设备体验模式（文本作答）'
          : `${camLabel} · ${micLabel}`,
      });

      const started = await api.startInterview(token);
      const activeQuestions = started.questions;
      const startIndex = Math.min(
        started.currentQuestionIndex || 0,
        Math.max(0, activeQuestions.length - 1)
      );
      setPlanId(started.planId);
      setPlanQuestions(activeQuestions);
      setData((prev) =>
        prev
          ? {
              ...prev,
              planId: started.planId,
              isPlanLocked: true,
              questions: activeQuestions,
              invitation: {
                ...prev.invitation,
                status: 'in_progress',
                currentQuestionIndex: startIndex,
              },
            }
          : prev
      );
      setCurrentIdx(startIndex);
      setSessionElapsedSec(0);
      setQuestionElapsedSec(0);
      questionStartSessionSecRef.current = 0;

      // Start full-session video recorder if real stream is available
      sessionChunksRef.current = [];
      if (streamRef.current && !fallbackDemoMode) {
        try {
          const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
            ? 'video/webm;codecs=vp8,opus'
            : 'video/webm';
          const sessionRec = new MediaRecorder(streamRef.current, { mimeType: mime });
          sessionRec.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              sessionChunksRef.current.push(ev.data);
            }
          };
          sessionRec.start(2000);
          sessionRecorderRef.current = sessionRec;
        } catch {
          // Non-fatal if browser denies vp8 codec
        }
      }

      setStage('interview');
      if (started.restored) {
        toast.info(
          `已恢复本场原题单 ${started.planId}（未重新抽题），从第 ${startIndex + 1} 题继续`
        );
      } else {
        toast.info(`已生成并锁定本场题单 ${started.planId}（共 ${activeQuestions.length} 题）`);
      }

      const firstQ = activeQuestions[startIndex];
      if (firstQ) {
        playQuestionVoice(startIndex, firstQ.prompt);
        startQuestionRecording();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '无法开始面试');
    } finally {
      setStarting(false);
    }
  };

  const stopSessionRecorderAndCollect = (): Promise<{ base64?: string; mimeType?: string }> => {
    return new Promise((resolve) => {
      const rec = sessionRecorderRef.current;
      if (!rec || rec.state === 'inactive') {
        resolve({});
        return;
      }
      rec.onstop = async () => {
        const blob = new Blob(sessionChunksRef.current, { type: rec.mimeType || 'video/webm' });
        sessionChunksRef.current = [];
        if (blob.size < 500 || blob.size > 28 * 1024 * 1024) {
          resolve({});
          return;
        }
        try {
          const base64 = await blobToBase64(blob);
          resolve({ base64, mimeType: blob.type || 'video/webm' });
        } catch {
          resolve({});
        }
      };
      try {
        rec.stop();
      } catch {
        resolve({});
      }
    });
  };

  const handleSubmitCurrentQuestion = async (skipped = false) => {
    if (!data) return;
    const question = planQuestions[currentIdx];
    if (!question) return;

    setSubmittingAnswer(true);
    try {
      const audioData = await stopQuestionRecordingAndCollect();
      const endSec = sessionElapsedSec;
      const startSec = questionStartSessionSecRef.current;
      const durSec = Math.max(1, endSec - startSec);

      const hintsToSend = [...pendingHintsRef.current];
      pendingHintsRef.current = [];

      await api.submitInterviewAnswer(token, {
        questionId: question.id,
        startedAtSec: startSec,
        endedAtSec: endSec,
        durationSec: durSec,
        audioBase64: skipped ? undefined : audioData.base64,
        audioMimeType: audioData.mimeType,
        manualTranscript: skipped ? '' : manualText.trim(),
        skipped,
        hints: hintsToSend,
      });

      setManualText('');
      setData((prev) =>
        prev
          ? {
              ...prev,
              answeredQuestionIds: prev.answeredQuestionIds.includes(question.id)
                ? prev.answeredQuestionIds
                : [...prev.answeredQuestionIds, question.id],
            }
          : prev
      );

      if (currentIdx + 1 < planQuestions.length) {
        const nextIdx = currentIdx + 1;
        setCurrentIdx(nextIdx);
        setQuestionElapsedSec(0);
        questionStartSessionSecRef.current = sessionElapsedSec;
        const nextQ = planQuestions[nextIdx];
        playQuestionVoice(nextIdx, nextQ.prompt);
        startQuestionRecording();
        toast.info(`已保存第 ${question.order} 题回答，进入第 ${nextQ.order} 题`);
      } else {
        // Final question finished -> upload video & trigger AI evaluation
        setStage('submitting');
        const fullVideo = await stopSessionRecorderAndCollect();
        stopAllMedia();
        await api.completeInterview(token, {
          fullVideoBase64: fullVideo.base64,
          fullVideoMimeType: fullVideo.mimeType,
          totalDurationSec: Math.max(1, sessionElapsedSec),
        });
        setStage('done');
        toast.success('面试已完成并提交，等待 HR 人工复核');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '提交本题失败，请重试');
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const handlePauseAndLeave = async () => {
    try {
      await stopQuestionRecordingAndCollect();
      stopAllMedia();
      await api.interruptInterview(token, '候选人主动暂停面试，等待在恢复时窗内重连继续');
      toast.warning('已保存当前题单与作答进度，重连后将恢复原题单并从断点继续');
      if (onExitToAdmin) {
        onExitToAdmin();
      } else {
        const refreshed = await api.getCandidateInterview(token);
        setData(refreshed);
        setPlanId(refreshed.planId);
        setPlanQuestions(refreshed.questions);
        setCurrentIdx(
          refreshed.questions.length > 0
            ? Math.min(refreshed.invitation.currentQuestionIndex || 0, refreshed.questions.length - 1)
            : 0
        );
        setStage('onboarding');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '暂停保存失败');
    }
  };

  const currentQuestion = planQuestions[currentIdx];

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-[#101828]">
      {/* Focused Candidate Header */}
      <header className="sticky top-0 z-20 border-b border-[#e4e7ec] bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#465fff] text-[12.5px] font-semibold text-white">
              AI
            </span>
            <span className="truncate text-[14.5px] font-semibold text-[#101828]">
              AI-Interview 候选人面试端
            </span>
            {data && (
              <span className="hidden text-[13px] text-[#667085] sm:inline">
                · {data.invitation.jdTitle}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {stage === 'interview' && (
              <span className="font-mono text-[13px] font-medium text-[#465fff] tabular-nums">
                总用时 {formatDuration(sessionElapsedSec)}
              </span>
            )}
            {onExitToAdmin && (
              <button
                type="button"
                onClick={() => {
                  stopAllMedia();
                  onExitToAdmin();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#344054] hover:bg-[#f9fafb] whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回 HR 管理门户
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {stage === 'loading' && (
          <div className="rounded-lg border border-[#e4e7ec] bg-white p-12 text-center text-[13.5px] text-[#667085]">
            正在校验专属面试链接，请稍候...
          </div>
        )}

        {stage === 'error' && (
          <div className="mx-auto max-w-xl rounded-lg border border-[#e4e7ec] bg-white p-8 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
            <h1 className="mt-3">面试链接无效</h1>
            <p className="mt-2 text-[13.5px] text-[#475467]">{loadError}</p>
            <p className="mt-3 text-[12.5px] text-[#667085]">
              请核对 HR 发送的完整链接，或联系招聘负责人重新生成。
            </p>
          </div>
        )}

        {stage === 'terminal' && data && (
          <div className="mx-auto max-w-xl rounded-lg border border-[#e4e7ec] bg-white p-8 text-center">
            {data.invitation.status === 'completed' ? (
              <>
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <h1 className="mt-3">本次面试已完成</h1>
                <p className="mt-2 text-[13.5px] text-[#475467]">
                  {data.invitation.candidateName}，您已于{' '}
                  <span className="tabular-nums">
                    {formatDateTime(data.invitation.completedAt)}
                  </span>{' '}
                  完成「{data.invitation.jdTitle}」第一轮 AI 面试，该一次性链接已自动失效。
                </p>
                <p className="mt-2 text-[12.5px] text-[#667085]">
                  HR 与业务面试官将对您的回答与录像进行人工复核，后续进展将由 HR 另行通知。
                </p>
              </>
            ) : data.invitation.status === 'revoked' ? (
              <>
                <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" />
                <h1 className="mt-3">该面试链接已被撤销</h1>
                <p className="mt-2 text-[13.5px] text-[#475467]">
                  您的专属面试链接已由 HR 撤销，无法继续进入面试。如需重新安排，请联系 HR 获取最新链接。
                </p>
              </>
            ) : (
              <>
                <AlertCircle className="mx-auto h-10 w-10 text-amber-600" />
                <h1 className="mt-3">该面试链接已过期</h1>
                <p className="mt-2 text-[13.5px] text-[#475467]">
                  链接有效期已于{' '}
                  <span className="tabular-nums">{formatDateTime(data.invitation.expiresAt)}</span>{' '}
                  截止。请联系 HR 为您重新发放面试链接。
                </p>
              </>
            )}
          </div>
        )}

        {/* US-05: Onboarding, Consent & Real Camera/Mic Check */}
        {stage === 'onboarding' && data && (
          <div className="space-y-5">
            {data.invitation.status === 'interrupted' && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    <span>检测到未完成的面试进度（断线重连恢复）</span>
                    {planId && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11.5px] font-medium text-amber-900">
                        已锁定题单 {planId}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[12.5px]">
                    您此前已完成 {data.answeredQuestionIds.length} / {planQuestions.length}{' '}
                    道题，重连后将直接恢复原题单并从第 {currentIdx + 1}{' '}
                    题继续作答，不会重新抽题（恢复时窗 {data.invitation.reconnectWindowMin} 分钟）。
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left: Instructions & Consent */}
              <section className="rounded-lg border border-[#e4e7ec] bg-white p-5 lg:col-span-5">
                <div className="text-[12px] font-medium text-[#465fff]">第一轮 AI 视频面试入场</div>
                <h1 className="mt-1">您好，{data.invitation.candidateName}</h1>
                <p className="mt-1 text-[13px] text-[#475467]">
                  应聘职位：{data.invitation.jdTitle}（{data.invitation.jdVersion}）
                </p>

                <div className="mt-4 divide-y divide-[#eaecf0] rounded-lg border border-[#eaecf0] bg-[#f9fafb] text-[12.5px]">
                  {data.isPlanLocked && planQuestions.length > 0 ? (
                    <>
                      {planId && (
                        <div className="flex justify-between px-3.5 py-2.5">
                          <span className="text-[#667085]">本场题单编号</span>
                          <span className="font-mono font-medium text-[#465fff]">{planId}</span>
                        </div>
                      )}
                      <div className="flex justify-between px-3.5 py-2.5">
                        <span className="text-[#667085]">本场题目数量</span>
                        <span className="font-medium text-[#101828] tabular-nums">
                          共 {planQuestions.length} 题（已锁定）
                        </span>
                      </div>
                      <div className="flex justify-between px-3.5 py-2.5">
                        <span className="text-[#667085]">预计总用时</span>
                        <span className="font-medium text-[#101828] tabular-nums">
                          约{' '}
                          {Math.ceil(
                            planQuestions.reduce((s, q) => s + q.suggestedDurationSec, 0) / 60
                          )}{' '}
                          分钟
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between px-3.5 py-2.5">
                        <span className="text-[#667085]">本场题单</span>
                        <span className="font-medium text-[#101828]">开始面试后随机生成并锁定</span>
                      </div>
                      <div className="flex justify-between px-3.5 py-2.5">
                        <span className="text-[#667085]">职位可用题库</span>
                        <span className="font-medium text-[#101828] tabular-nums">
                          {data.poolInfo.standaloneCount} 独立题 · {data.poolInfo.groupCount} 有序题组
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between px-3.5 py-2.5">
                    <span className="text-[#667085]">链接有效截止</span>
                    <span className="font-medium text-[#101828] tabular-nums">
                      {formatDateTime(data.invitation.expiresAt)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2.5">
                    <span className="text-[#667085]">推荐浏览器</span>
                    <span className="font-medium text-[#101828]">桌面端 Chrome / Edge</span>
                  </div>
                </div>

                <div className="mt-4 rounded-lg border border-[#eaecf0] bg-white p-3.5 text-[12.5px] leading-6 text-[#475467]">
                  <div className="mb-1 font-semibold text-[#101828]">面试说明与音视频采集须知</div>
                  {data.noticeText}
                </div>

                <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[13px] text-[#1d2939]">
                  <input
                    type="checkbox"
                    checked={consented}
                    onChange={(e) => setConsented(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#d0d5dd] accent-[#465fff]"
                  />
                  <span>
                    我已阅读并知晓上述面试须知，同意在本次面试期间采集摄像头画面与麦克风语音用于
                    HR 人工复核。
                  </span>
                </label>
              </section>

              {/* Right: Real Camera & Mic Check */}
              <section className="rounded-lg border border-[#e4e7ec] bg-white p-5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[15px] font-semibold text-[#101828]">
                      摄像头与麦克风设备校验
                    </h2>
                    <HelpTip content="未取得必要设备权限前不会标记面试开始，请先完成检测。如当前设备无物理摄像头/麦克风，可在检测失败后切换文字体验模式。" />
                  </div>
                  <button
                    type="button"
                    disabled={checkingDevices}
                    onClick={() => runDeviceCheck()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#465fff] bg-[#eef2ff] px-3 py-1.5 text-[12.5px] font-medium text-[#465fff] hover:bg-[#e0e7ff]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingDevices ? 'animate-spin' : ''}`} />
                    {checkingDevices ? '检测中...' : cameraOk && micOk ? '重新检测设备' : '开始检测摄像头与麦克风'}
                  </button>
                </div>

                {/* Camera Preview Frame */}
                <div className="mt-4 overflow-hidden rounded-lg border border-[#e4e7ec] bg-[#101828]">
                  <div className="relative aspect-video w-full">
                    {cameraOk ? (
                      <video
                        ref={previewVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className="h-full w-full scale-x-[-1] object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center text-slate-300">
                        <Camera className="h-9 w-9 text-slate-400" />
                        <div className="mt-2 text-[13.5px] font-medium text-white">
                          {fallbackDemoMode
                            ? '已启用无设备体验模式（仅文字作答演示）'
                            : '点击右上角「开始检测摄像头与麦克风」开启画面预览'}
                        </div>
                        <div className="mt-1 text-[12px] text-slate-400">
                          请确保面部位于画面中央且光线充足
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Device Status & Mic Meter */}
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-[#eaecf0] p-3">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="flex items-center gap-1.5 font-medium text-[#344054]">
                        <Camera className="h-3.5 w-3.5 text-[#667085]" />
                        摄像头状态
                      </span>
                      {cameraOk ? (
                        <Badge color="success">已就绪</Badge>
                      ) : fallbackDemoMode ? (
                        <Badge color="warning">演示降级</Badge>
                      ) : (
                        <Badge color="gray">未检测</Badge>
                      )}
                    </div>
                    {videoDevices.length > 0 && (
                      <select
                        value={selectedVideoId}
                        onChange={(e) => {
                          setSelectedVideoId(e.target.value);
                          runDeviceCheck(e.target.value, selectedAudioId);
                        }}
                        className="mt-2 w-full rounded border border-[#d0d5dd] bg-white px-2 py-1 text-[12px]"
                      >
                        {videoDevices.map((d, i) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label || `摄像头 ${i + 1}`}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="rounded-lg border border-[#eaecf0] p-3">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="flex items-center gap-1.5 font-medium text-[#344054]">
                        <Mic className="h-3.5 w-3.5 text-[#667085]" />
                        麦克风收音检测
                      </span>
                      {micOk ? (
                        <Badge color="success">已就绪</Badge>
                      ) : fallbackDemoMode ? (
                        <Badge color="warning">演示降级</Badge>
                      ) : (
                        <Badge color="gray">未检测</Badge>
                      )}
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-[#465fff] transition-all duration-75"
                        style={{ width: `${micOk ? Math.max(4, micLevel) : 0}%` }}
                      />
                    </div>
                    <div className="mt-1 text-[11.5px] text-[#667085]">
                      {micOk ? '请正常说话，确认蓝色音量条随声音跳动' : '检测通过后将实时显示音量'}
                    </div>
                  </div>
                </div>

                {/* Error & Recovery Guidance */}
                {deviceError && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3.5 text-[12.5px] text-red-800">
                    <div className="font-semibold">设备校验未通过</div>
                    <p className="mt-1 leading-5">{deviceError}</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => runDeviceCheck()}
                        className="rounded-md bg-white px-2.5 py-1 text-[12px] font-medium text-red-700 border border-red-200 hover:bg-red-50"
                      >
                        重新请求权限
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFallbackDemoMode(true);
                          setDeviceError('');
                          toast.info('已切换至无物理设备体验模式，可在面试页输入文字作答');
                        }}
                        className="rounded-md border border-[#d0d5dd] bg-white px-2.5 py-1 text-[12px] font-medium text-[#344054] hover:bg-[#f9fafb]"
                      >
                        当前设备无摄像头/麦克风？启用文字体验模式
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-5 flex items-center justify-end border-t border-[#eaecf0] pt-4">
                  <button
                    type="button"
                    disabled={
                      starting || !consented || (!(cameraOk && micOk) && !fallbackDemoMode)
                    }
                    onClick={handleStartInterview}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#465fff] px-5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#364ce6] disabled:opacity-45"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {starting
                      ? '正在进入面试室...'
                      : data.invitation.status === 'interrupted'
                        ? `继续面试（从第 ${currentIdx + 1} 题开始）`
                        : '校验通过，开始面试'}
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* US-06: Live Video & Voice Interview Room */}
        {stage === 'interview' && data && currentQuestion && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left: Video Feed & Controls */}
            <div className="space-y-4 lg:col-span-5">
              <div className="overflow-hidden rounded-lg border border-[#e4e7ec] bg-[#101828]">
                <div className="relative aspect-video w-full">
                  {cameraOk && !fallbackDemoMode ? (
                    <video
                      ref={interviewVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="h-full w-full scale-x-[-1] object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center text-slate-300">
                      <Camera className="h-8 w-8 text-slate-400" />
                      <span className="mt-2 text-[12.5px]">无摄像头体验模式</span>
                    </div>
                  )}
                  <div className="absolute right-3 bottom-3 left-3 flex items-center justify-between rounded-md bg-black/65 px-3 py-1.5 text-[12px] text-white backdrop-blur-xs">
                    <span>
                      {isRecordingAnswer
                        ? fallbackDemoMode
                          ? '本题作答中'
                          : '音视频录制中'
                        : '录制已暂停'}
                    </span>
                    <span className="font-mono tabular-nums">
                      本题 {formatDuration(questionElapsedSec)} / 建议{' '}
                      {formatDuration(currentQuestion.suggestedDurationSec)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[#e4e7ec] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#344054]">
                    面试进度
                    <HelpTip content="本场题单在开场时已锁定，强依赖题组按组内顺序连续作答；断线重连后将原样恢复本场题单与进度，不会重新抽题。" />
                  </span>
                  <span className="font-mono font-semibold text-[#465fff] tabular-nums">
                    第 {currentQuestion.order} / {planQuestions.length} 题
                  </span>
                </div>
                <div className="flex gap-1.5">
                  {planQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      className={`h-1.5 flex-1 rounded-full ${
                        idx < currentIdx
                          ? 'bg-emerald-500'
                          : idx === currentIdx
                            ? 'bg-[#465fff]'
                            : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>

                {/* Locked Session Plan Sequence */}
                <div className="rounded-md border border-[#eaecf0] bg-[#f9fafb] p-2.5">
                  <div className="mb-1.5 flex items-center justify-between text-[11.5px] text-[#667085]">
                    <span>本场锁定题单</span>
                    {planId && <span className="font-mono text-[#475467]">{planId}</span>}
                  </div>
                  <div className="space-y-1">
                    {planQuestions.map((q, idx) => {
                      const isDone = idx < currentIdx;
                      const isActive = idx === currentIdx;
                      return (
                        <div
                          key={q.id}
                          className={`flex items-center justify-between gap-2 rounded px-2 py-1 text-[12px] ${
                            isActive
                              ? 'bg-[#eef2ff] font-medium text-[#364ce6]'
                              : isDone
                                ? 'text-[#667085]'
                                : 'text-[#475467]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                isDone
                                  ? 'bg-emerald-500'
                                  : isActive
                                    ? 'bg-[#465fff]'
                                    : 'bg-slate-300'
                              }`}
                            />
                            <span className="font-mono text-[11.5px] tabular-nums">#{q.order}</span>
                            <span className="truncate">{q.category}</span>
                          </div>
                          <span className="shrink-0 text-[11px] text-[#667085] tabular-nums">
                            {q.sourceType === 'ordered_group'
                              ? `题组 ${q.groupOrder}/${q.groupSize}`
                              : '独立题'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handlePauseAndLeave}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#d0d5dd] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#344054] hover:bg-[#f9fafb]"
                >
                  <PauseCircle className="h-3.5 w-3.5 text-[#667085]" />
                  暂时离开并保存进度（支持断线重连）
                </button>
              </div>
            </div>

            {/* Right: Current Question, AI Voice Player & Answer Submission */}
            <div className="rounded-lg border border-[#e4e7ec] bg-white p-5 lg:col-span-7 flex flex-col justify-between space-y-5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eaecf0] pb-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge color="brand">第 {currentQuestion.order} 题</Badge>
                    <Badge color="gray">{currentQuestion.category}</Badge>
                    {currentQuestion.sourceType === 'ordered_group' ? (
                      <Badge color="brand">
                        有序题组 {currentQuestion.groupOrder}/{currentQuestion.groupSize}
                      </Badge>
                    ) : (
                      <Badge color="gray">独立题</Badge>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={ttsLoading}
                    onClick={() => playQuestionVoice(currentIdx, currentQuestion.prompt)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#d0d5dd] bg-white px-2.5 py-1 text-[12px] font-medium text-[#344054] hover:border-[#465fff] hover:text-[#465fff]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    {ttsLoading
                      ? 'AI 语音合成中...'
                      : ttsPlaying
                        ? '正在播报题目...'
                        : '重新语音播报'}
                  </button>
                </div>

                {currentQuestion.sourceType === 'ordered_group' && currentQuestion.groupTitle && (
                  <div className="mt-3 rounded-md bg-[#f5f7ff] px-3 py-1.5 text-[12px] text-[#364ce6]">
                    所属有序题组：{currentQuestion.groupTitle}（第 {currentQuestion.groupOrder} /{' '}
                    {currentQuestion.groupSize} 题，组内按预设顺序连续提问）
                  </div>
                )}

                <div className="mt-4">
                  <h2 className="text-[17px] font-semibold leading-7 text-[#101828]">
                    {currentQuestion.prompt}
                  </h2>
                </div>

                <div className="mt-4">
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <label className="text-[12.5px] font-medium text-[#344054]">
                      {fallbackDemoMode
                        ? '您的本题回答文本（必填）'
                        : '文字补充说明（选填，语音回答将自动转写）'}
                    </label>
                    <HelpTip
                      content={
                        fallbackDemoMode
                          ? '当前处于无物理设备体验模式，请在下方输入您的完整回答内容。'
                          : '请直接对着麦克风清晰作答，提交本题时系统将自动通过 AI 语音转写保存文字记录；如需补充专业术语或代码要点，也可在此输入。'
                      }
                    />
                  </div>
                  <textarea
                    rows={5}
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    placeholder={
                      fallbackDemoMode
                        ? '请输入您针对本题的详细思考与项目经验回答...'
                        : '如需补充架构关键词、量化指标或辅助说明，可在此输入...'
                    }
                    className="w-full rounded-lg border border-[#d0d5dd] p-3 text-[13px] leading-6 focus:border-[#465fff] focus:outline-none focus:ring-2 focus:ring-[#465fff]/15"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eaecf0] pt-4">
                <button
                  type="button"
                  disabled={submittingAnswer}
                  onClick={() => handleSubmitCurrentQuestion(true)}
                  className="rounded-lg border border-[#d0d5dd] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#475467] hover:bg-[#f9fafb] disabled:opacity-45"
                >
                  跳过本题（记为未作答）
                </button>

                <button
                  type="button"
                  disabled={submittingAnswer || (fallbackDemoMode && !manualText.trim())}
                  onClick={() => handleSubmitCurrentQuestion(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#465fff] px-5 py-2 text-[13px] font-medium text-white hover:bg-[#364ce6] disabled:opacity-45"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  {submittingAnswer
                    ? '正在转写并保存本题...'
                    : currentIdx + 1 < planQuestions.length
                      ? '完成本题，进入下一题'
                      : '提交最后一题并结束面试'}
                </button>
              </div>
            </div>
          </div>
        )}

        {stage === 'submitting' && (
          <div className="mx-auto max-w-xl rounded-lg border border-[#e4e7ec] bg-white p-10 text-center">
            <RefreshCw className="mx-auto h-8 w-8 animate-spin text-[#465fff]" />
            <h1 className="mt-4">正在整理面试录像与 AI 复核摘要...</h1>
            <p className="mt-2 text-[13px] text-[#667085]">
              请稍候几秒，系统正在安全保存您的逐题回答并生成 HR 复核参考材料。
            </p>
          </div>
        )}

        {stage === 'done' && data && (
          <div className="mx-auto max-w-xl rounded-lg border border-[#e4e7ec] bg-white p-8 text-center">
            <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
            <h1 className="mt-3">感谢参与，第一轮 AI 面试已完成</h1>
            <p className="mt-2 text-[13.5px] leading-6 text-[#475467]">
              {data.invitation.candidateName}，您已完成「{data.invitation.jdTitle}」本场题单
              {planId ? `（${planId}）` : ''}全部 {planQuestions.length}{' '}
              道面试题。您的音视频记录与逐题转写已安全提交给 HR 团队进行人工复核，当前专属链接已自动失效。
            </p>
            {onExitToAdmin && (
              <button
                type="button"
                onClick={onExitToAdmin}
                className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#465fff] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#364ce6]"
              >
                返回 HR 管理门户查看本次面试复核
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

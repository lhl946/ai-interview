import { GoogleGenAI, Type } from '@google/genai';
import type {
  AIFitSuggestion,
  CandidateResume,
  JDVersionSnapshot,
  QuestionAnswerRecord,
  SuspiciousHint,
} from '../src/types/interview.ts';

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('服务端未配置 GEMINI_API_KEY，请在 Settings > Secrets 中配置后再试。');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedTtsClient: GoogleGenAI | null = null;
function getTtsClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('服务端未配置 GEMINI_API_KEY，请在 Settings > Secrets 中配置后再试。');
  }
  if (!cachedTtsClient) {
    cachedTtsClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsClient;
}

export interface AIScreeningResult {
  aiStatus: 'recommend_pass' | 'recommend_reject';
  aiSummary: string;
  aiStrengths: string[];
  aiRisks: string[];
  aiEvidenceQuotes: string[];
}

export async function screenResumeWithAI(
  jd: JDVersionSnapshot,
  candidate: CandidateResume
): Promise<AIScreeningResult> {
  const ai = getClient();

  const prompt = `请作为严谨的企业 HR 初筛辅助助手，基于以下目标职位 JD（版本 ${jd.version}）对候选人简历进行客观预检。
注意：你的结论仅作为第一轮简历初筛参考建议，不是最终录用决定。请务必从简历原文中摘录具体依据，严禁编造简历中未出现的信息。

【目标职位 JD】
职位名称：${jd.title}
部门与职级：${jd.department} / ${jd.level}
核心考察维度：${jd.keyDimensions.join('、')}
岗位职责：
${jd.responsibilities}

任职要求：
${jd.requirements}

【候选人简历】
姓名：${candidate.name}
当前角色：${candidate.currentRole}
工作年限：${candidate.yearsOfExperience}
学历：${candidate.education}
简历原文：
${candidate.rawText}

请以简体中文输出结构化 JSON，明确给出 recommendation（recommend_pass 或 recommend_reject）、简要结论 summary、匹配亮点 strengths（2-4条）、差距与风险 risks（1-3条）以及直接摘录自简历的依据片段 evidenceQuotes（2-3条）。`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        '你是专业的中文招聘简历预检助手。你只做事实比对和第一轮初筛建议，用语客观克制、简洁清晰。',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          recommendation: {
            type: Type.STRING,
            description: '必须为 recommend_pass 或 recommend_reject',
          },
          summary: {
            type: Type.STRING,
            description: '1-2句客观初筛结论，说明匹配程度与核心原因',
          },
          strengths: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '与 JD 匹配的核心亮点',
          },
          risks: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '与 JD 的差距、缺失经验或待核实项',
          },
          evidenceQuotes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '从简历原文中提取的直接依据',
          },
        },
        required: ['recommendation', 'summary', 'strengths', 'risks', 'evidenceQuotes'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('AI 预检未返回有效内容，请稍后重试。');
  }

  const parsed = JSON.parse(rawText) as {
    recommendation?: string;
    summary?: string;
    strengths?: string[];
    risks?: string[];
    evidenceQuotes?: string[];
  };

  return {
    aiStatus: parsed.recommendation === 'recommend_pass' ? 'recommend_pass' : 'recommend_reject',
    aiSummary: parsed.summary || '已完成简历比对，请结合人工复核确认。',
    aiStrengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 5) : [],
    aiRisks: Array.isArray(parsed.risks) ? parsed.risks.slice(0, 5) : [],
    aiEvidenceQuotes: Array.isArray(parsed.evidenceQuotes) ? parsed.evidenceQuotes.slice(0, 4) : [],
  };
}

export async function transcribeAudioWithAI(
  base64Audio: string,
  mimeType: string
): Promise<{ text: string; lowConfidence: boolean }> {
  const ai = getClient();

  const normalizedMime = mimeType.split(';')[0].trim() || 'audio/webm';
  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: normalizedMime,
            data: base64Audio,
          },
        },
        {
          text: '请准确将这段中文面试回答音频转写为简体中文纯文本，保留原有口语意思并加上合适标点。如果音频几乎无有效语音，请仅返回空字符串。',
        },
      ],
    },
  });

  const text = (response.text ?? '').trim();
  const lowConfidence = text.length < 8;
  return { text, lowConfidence };
}

export async function synthesizeQuestionSpeech(text: string): Promise<string> {
  const ttsAi = getTtsClient();
  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text,
            speechMetadata: {
              style: '清晰、温和、专业克制的企业招聘面试官语调',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('语音合成未返回音频数据');
  }
  return base64Audio;
}

export interface AIInterviewEvaluation {
  aiFitSuggestion: AIFitSuggestion;
  aiOverallSummary: string;
  aiStrengths: string[];
  aiConcerns: string[];
  aiSuspiciousNote: string;
  questionAnalyses: Array<{
    questionId: string;
    aiQuestionSummary: string;
    aiKeyPoints: string[];
    aiConcernNote: string;
  }>;
}

export async function evaluateInterviewWithAI(
  jd: JDVersionSnapshot,
  answers: QuestionAnswerRecord[],
  suspiciousHints: SuspiciousHint[]
): Promise<AIInterviewEvaluation> {
  const ai = getClient();

  const qaText = answers
    .map(
      (a) =>
        `[题目 ${a.questionOrder} | ID:${a.questionId} | ${a.questionCategory}]
题目：${a.questionPrompt}
回答状态：${a.transcriptStatus}（耗时 ${a.durationSec} 秒）
候选人回答转写：${a.transcriptText || '（无有效转写文本）'}`
    )
    .join('\n\n');

  const hintsText =
    suspiciousHints.length > 0
      ? suspiciousHints
          .map((h) => `- [${h.timestampSec}s] ${h.category}：${h.detail}`)
          .join('\n')
      : '无异常行为提示记录。';

  const prompt = `请作为企业 HR 面试复核辅助助手，结合目标职位 JD（版本 ${jd.version}）与候选人的逐题回答转写，生成客观、可追溯的 AI 复核参考意见。

重要原则：
1. 你的输出仅作为 HR 第一轮面试复核辅助建议，严禁给出“最终录用”或“作弊成立”的定性结论。
2. 若某题状态为 unanswered / interrupted / failed（未作答、中断或转写失败），不得将其等同于低能力或低分，请在对应题目分析中明确标注“证据不完整，建议回看原录像”。
3. 对可疑行为线索，只能做客观复核提示说明，供 HR 结合录像核实。

【目标职位 JD】
职位：${jd.title}（${jd.department} / ${jd.level}）
核心考察维度：${jd.keyDimensions.join('、')}
任职要求：${jd.requirements}

【逐题回答记录】
${qaText}

【系统记录的客观行为线索】
${hintsText}

请以简体中文输出结构化 JSON。`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        '你是客观严谨的中文面试复核分析助手。结论必须基于候选人实际回答内容，不夸大、不代替 HR 作出最终决策。',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          fitSuggestion: {
            type: Type.STRING,
            description: '必须为 recommend_next、manual_focus 或 not_recommend 之一',
          },
          overallSummary: {
            type: Type.STRING,
            description: '2-3句整体适配建议总结',
          },
          strengths: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '回答中体现的核心优势',
          },
          concerns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '回答中的薄弱点或需在复试中进一步追问的事项',
          },
          suspiciousNote: {
            type: Type.STRING,
            description: '对行为线索的客观复核提示说明（若无则写“未发现需重点核查的异常行为线索”）',
          },
          questionAnalyses: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionId: { type: Type.STRING },
                summary: { type: Type.STRING },
                keyPoints: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                concernNote: { type: Type.STRING },
              },
              required: ['questionId', 'summary', 'keyPoints', 'concernNote'],
            },
          },
        },
        required: [
          'fitSuggestion',
          'overallSummary',
          'strengths',
          'concerns',
          'suspiciousNote',
          'questionAnalyses',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('AI 面试分析未返回有效结果');
  }

  const parsed = JSON.parse(rawText) as {
    fitSuggestion?: string;
    overallSummary?: string;
    strengths?: string[];
    concerns?: string[];
    suspiciousNote?: string;
    questionAnalyses?: Array<{
      questionId: string;
      summary: string;
      keyPoints: string[];
      concernNote: string;
    }>;
  };

  const validFit: AIFitSuggestion =
    parsed.fitSuggestion === 'recommend_next' ||
    parsed.fitSuggestion === 'manual_focus' ||
    parsed.fitSuggestion === 'not_recommend'
      ? parsed.fitSuggestion
      : 'manual_focus';

  return {
    aiFitSuggestion: validFit,
    aiOverallSummary: parsed.overallSummary || '已完成面试内容整理，请结合原录像人工复核。',
    aiStrengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    aiConcerns: Array.isArray(parsed.concerns) ? parsed.concerns : [],
    aiSuspiciousNote:
      parsed.suspiciousNote || '未发现需重点核查的异常行为线索（提示仅作复核参考）。',
    questionAnalyses: Array.isArray(parsed.questionAnalyses)
      ? parsed.questionAnalyses.map((item) => ({
          questionId: item.questionId,
          aiQuestionSummary: item.summary,
          aiKeyPoints: Array.isArray(item.keyPoints) ? item.keyPoints : [],
          aiConcernNote: item.concernNote || '',
        }))
      : [],
  };
}

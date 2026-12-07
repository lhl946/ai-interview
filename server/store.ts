import fs from 'fs';
import path from 'path';
import type {
  CandidateResume,
  InterviewInvitation,
  InterviewSession,
  JobDescription,
  PortalSummary,
  ResumeBatch,
} from '../src/types/interview.ts';

export interface AppStoreData {
  jds: JobDescription[];
  batches: ResumeBatch[];
  candidates: CandidateResume[];
  invitations: InterviewInvitation[];
  sessions: InterviewSession[];
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
}

function createSeedData(): AppStoreData {
  const now = new Date();
  const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3600 * 1000).toISOString();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000).toISOString();

  const jd1V1Questions = [
    {
      id: 'q-fe-1',
      order: 1,
      category: '项目深挖' as const,
      prompt: '请介绍一个你主导过的复杂前端中后台或高交互项目，你在架构拆分和性能优化上做了哪些关键决策？',
      evaluationPoints: '关注真实项目复杂度、状态管理选型、首屏与渲染性能量化指标。',
      suggestedDurationSec: 120,
    },
    {
      id: 'q-fe-2',
      order: 2,
      category: '专业能力' as const,
      prompt: '在 React 18/19 与 TypeScript 大型工程中，如何设计可复用的表单、表格组件并避免不必要的重渲染？',
      evaluationPoints: '考察类型体操务实程度、组件抽象边界、memo/受控状态与状态隔离理解。',
      suggestedDurationSec: 90,
    },
    {
      id: 'q-fe-3',
      order: 3,
      category: '场景题' as const,
      prompt: '如果业务需要在浏览器端实现音视频采集、断线重连和弱网续传，你会如何设计前端状态机和异常提示？',
      evaluationPoints: '考察 WebRTC/MediaRecorder 边界认知、异常兜底与用户体验细节。',
      suggestedDurationSec: 120,
    },
  ];

  const jd1V11Questions = [
    ...jd1V1Questions,
    {
      id: 'q-fe-4',
      order: 4,
      category: '通用素质' as const,
      prompt: '当产品需求尚不明确或后端接口延期时，你通常如何协同推进并把控上线质量？',
      evaluationPoints: '考察跨团队沟通、Mock 契约推进与风险前置意识。',
      suggestedDurationSec: 90,
    },
  ];

  const jd2Questions = [
    {
      id: 'q-pm-1',
      order: 1,
      category: '项目深挖' as const,
      prompt: '请分享一个你从 0 到 1 推进落地的 AI 或语音交互功能，你是如何界定第一期边界与验收口径的？',
      evaluationPoints: '关注需求收敛能力、技术不确定性管理与可验证指标。',
      suggestedDurationSec: 120,
    },
    {
      id: 'q-pm-2',
      order: 2,
      category: '场景题' as const,
      prompt: '在 AI 辅助审核场景中，模型存在误判风险，你如何设计人机协同流程以防止错误结论直接生效？',
      evaluationPoints: '考察人工复核门禁、审计留痕与风险分层意识。',
      suggestedDurationSec: 120,
    },
    {
      id: 'q-pm-3',
      order: 3,
      category: '专业能力' as const,
      prompt: '面对业务方提出的高并发与低延迟诉求，你会如何协同研发开展先行验证（PoC）？',
      evaluationPoints: '考察技术沟通深度与务实落地节奏。',
      suggestedDurationSec: 90,
    },
  ];

  const jds: JobDescription[] = [
    {
      id: 'jd-fe-001',
      code: 'JD-2026-001',
      title: '高级前端开发工程师（React / TypeScript）',
      department: '智能交互研发部',
      level: 'P6 / P7',
      location: '上海 / 杭州',
      status: 'active',
      currentVersion: 'v1.1',
      responsibilities:
        '1. 负责 AI 面试管理门户及候选人音视频面试端核心架构设计与开发；\n2. 建设企业级表格、表单、状态反馈等基础组件规范，保障复杂数据页面性能；\n3. 与后端及算法团队协作，完善浏览器端音视频采集、上传与弱网恢复体验。',
      requirements:
        '1. 3 年以上前端开发经验，精通 React、TypeScript 及现代构建工具（Vite）；\n2. 有中大型 B 端管理后台或音视频 Web 应用（MediaRecorder / WebRTC）实战经验；\n3. 注重代码可维护性与交互细节，具备良好的跨团队沟通和问题拆解能力。',
      keyDimensions: ['React/TS 工程深度', 'B端复杂交互与性能', '浏览器音视频与异常处理', '跨团队协作'],
      questions: jd1V11Questions,
      versions: [
        {
          version: 'v1.0',
          createdAt: hoursAgo(96),
          title: '高级前端开发工程师（React / TypeScript）',
          department: '智能交互研发部',
          level: 'P6 / P7',
          responsibilities:
            '1. 负责 AI 面试管理门户及候选人音视频面试端核心开发；\n2. 建设企业级表格与状态反馈基础组件；\n3. 配合完成浏览器音视频采集体验优化。',
          requirements:
            '1. 3 年以上前端开发经验，熟练掌握 React 与 TypeScript；\n2. 具备中后台系统建设经验，熟悉前端性能优化。',
          keyDimensions: ['React/TS 工程深度', 'B端复杂交互与性能', '浏览器音视频与异常处理'],
          questions: jd1V1Questions,
          changeNote: '初始发布版本',
        },
        {
          version: 'v1.1',
          createdAt: hoursAgo(36),
          title: '高级前端开发工程师（React / TypeScript）',
          department: '智能交互研发部',
          level: 'P6 / P7',
          responsibilities:
            '1. 负责 AI 面试管理门户及候选人音视频面试端核心架构设计与开发；\n2. 建设企业级表格、表单、状态反馈等基础组件规范，保障复杂数据页面性能；\n3. 与后端及算法团队协作，完善浏览器端音视频采集、上传与弱网恢复体验。',
          requirements:
            '1. 3 年以上前端开发经验，精通 React、TypeScript 及现代构建工具（Vite）；\n2. 有中大型 B 端管理后台或音视频 Web 应用（MediaRecorder / WebRTC）实战经验；\n3. 注重代码可维护性与交互细节，具备良好的跨团队沟通和问题拆解能力。',
          keyDimensions: ['React/TS 工程深度', 'B端复杂交互与性能', '浏览器音视频与异常处理', '跨团队协作'],
          questions: jd1V11Questions,
          changeNote: '补充第 4 题跨团队协作考察题，细化音视频弱网恢复要求',
        },
      ],
      createdAt: hoursAgo(96),
      updatedAt: hoursAgo(36),
      owner: 'Amei (HRBP)',
    },
    {
      id: 'jd-pm-002',
      code: 'JD-2026-002',
      title: 'AI 应用产品经理（语音交互方向）',
      department: 'AI 产品中心',
      level: 'P6',
      location: '上海',
      status: 'active',
      currentVersion: 'v1.0',
      responsibilities:
        '1. 负责 AI 面试与智能语音助手产品规划，梳理 B 端 HR 流程与 C 端候选人体验；\n2. 拆解迭代 User Story 与验收口径，推动算法、研发与设计团队按期交付；\n3. 持续跟进面试完播率、人工复核效率等核心业务指标。',
      requirements:
        '1. 3 年以上 B 端 SaaS 或 AI 应用产品经验，熟悉大模型/语音产品能力边界；\n2. 具备极强的文档结构化能力与跨部门推进力；\n3. 对 HR 招聘流程或人机协同审核系统有落地经验者优先。',
      keyDimensions: ['B端流程抽象', 'AI能力边界认知', '人机协同风控设计', '项目推进力'],
      questions: jd2Questions,
      versions: [
        {
          version: 'v1.0',
          createdAt: hoursAgo(72),
          title: 'AI 应用产品经理（语音交互方向）',
          department: 'AI 产品中心',
          level: 'P6',
          responsibilities:
            '1. 负责 AI 面试与智能语音助手产品规划，梳理 B 端 HR 流程与 C 端候选人体验；\n2. 拆解迭代 User Story 与验收口径，推动算法、研发与设计团队按期交付；\n3. 持续跟进面试完播率、人工复核效率等核心业务指标。',
          requirements:
            '1. 3 年以上 B 端 SaaS 或 AI 应用产品经验，熟悉大模型/语音产品能力边界；\n2. 具备极强的文档结构化能力与跨部门推进力；\n3. 对 HR 招聘流程或人机协同审核系统有落地经验者优先。',
          keyDimensions: ['B端流程抽象', 'AI能力边界认知', '人机协同风控设计', '项目推进力'],
          questions: jd2Questions,
          changeNote: '初始发布版本',
        },
      ],
      createdAt: hoursAgo(72),
      updatedAt: hoursAgo(72),
      owner: 'Amei (HRBP)',
    },
  ];

  const batches: ResumeBatch[] = [
    {
      id: 'batch-001',
      batchCode: 'B20261201-01',
      jdId: 'jd-fe-001',
      jdVersion: 'v1.0',
      label: '猎聘首批推荐（12月第1批）',
      uploadedBy: 'Amei (HRBP)',
      uploadedAt: hoursAgo(58),
      status: 'completed',
      totalCount: 3,
      parsedCount: 3,
      failedCount: 0,
    },
    {
      id: 'batch-002',
      batchCode: 'B20261203-02',
      jdId: 'jd-fe-001',
      jdVersion: 'v1.1',
      label: '内推与直聘补充批次（12月第2批）',
      uploadedBy: 'Amei (HRBP)',
      uploadedAt: hoursAgo(12),
      status: 'partial_failed',
      totalCount: 3,
      parsedCount: 2,
      failedCount: 1,
    },
    {
      id: 'batch-003',
      batchCode: 'B20261202-01',
      jdId: 'jd-pm-002',
      jdVersion: 'v1.0',
      label: 'AI 产品首轮筛选批次',
      uploadedBy: 'Jerry (招聘负责人)',
      uploadedAt: hoursAgo(26),
      status: 'completed',
      totalCount: 2,
      parsedCount: 2,
      failedCount: 0,
    },
  ];

  const candidates: CandidateResume[] = [
    {
      id: 'cand-lin',
      jdId: 'jd-fe-001',
      jdVersion: 'v1.0',
      batchId: 'batch-001',
      batchCode: 'B20261201-01',
      fileName: '林知远_高级前端工程师_6年.pdf',
      fileSizeBytes: 248320,
      name: '林知远',
      email: 'lin.zhiyuan@example.com',
      phone: '138-0012-8841',
      yearsOfExperience: '6年',
      currentRole: '资深前端开发工程师 · 云帆互动',
      education: '本科 · 浙江大学 软件工程',
      rawText:
        '林知远，6年前端开发经验，本科毕业于浙江大学软件工程。现任职于云帆互动资深前端工程师，主导企业级在线课堂与实时音视频管理后台架构升级。技术栈：React 18/19、TypeScript、Vite、Tailwind CSS、WebRTC、MediaRecorder。成果：重构 40+ 高密度数据表格页面，首屏 LCP 从 3.4s 优化至 1.1s；设计浏览器端音视频分片录制与弱网续传 SDK，异常掉线恢复率达 96.5%。',
      parseStatus: 'parsed',
      aiStatus: 'recommend_pass',
      aiSummary: '候选人具备 6 年 React/TypeScript 及 WebRTC/MediaRecorder 实战经验，与岗位职责高度匹配。',
      aiStrengths: [
        '主导过企业级管理后台与 40+ 高密度表格重构，有明确的 LCP 性能优化量化结果',
        '具备浏览器端音视频分片录制与弱网续传 SDK 设计经验，契合面试系统业务场景',
      ],
      aiRisks: ['简历中对多人团队跨部门协作流程描述偏简略，建议面试中进一步确认'],
      aiEvidenceQuotes: [
        '重构 40+ 高密度数据表格页面，首屏 LCP 从 3.4s 优化至 1.1s',
        '设计浏览器端音视频分片录制与弱网续传 SDK，异常掉线恢复率达 96.5%',
      ],
      aiScreenedAt: hoursAgo(56),
      humanDecision: 'approved',
      humanNote: '背景扎实，优先安排第一轮 AI 视频面试。',
      humanReviewedBy: 'Amei (HRBP)',
      humanReviewedAt: hoursAgo(54),
      auditLogs: [
        {
          id: 'log-lin-1',
          action: 'AI 简历预检',
          operator: '系统 AI 初筛',
          note: '基于 JD v1.0 生成建议：建议通过',
          timestamp: hoursAgo(56),
          nextState: 'recommend_pass',
        },
        {
          id: 'log-lin-2',
          action: '人工确认通过',
          operator: 'Amei (HRBP)',
          note: '背景扎实，优先安排第一轮 AI 视频面试。',
          timestamp: hoursAgo(54),
          previousState: 'pending',
          nextState: 'approved',
        },
      ],
      createdAt: hoursAgo(58),
    },
    {
      id: 'cand-chen',
      jdId: 'jd-fe-001',
      jdVersion: 'v1.0',
      batchId: 'batch-001',
      batchCode: 'B20261201-01',
      fileName: '陈思语_前端架构师_5年.pdf',
      fileSizeBytes: 192410,
      name: '陈思语',
      email: 'chen.siyu@example.com',
      phone: '139-2210-3920',
      yearsOfExperience: '5年',
      currentRole: '高级前端工程师 · 星辰数据',
      education: '硕士 · 复旦大学 计算机技术',
      rawText:
        '陈思语，5年 B 端 SaaS 前端工程经验，复旦大学计算机硕士。在星辰数据负责 BI 报表与权限管理平台组件库建设，深度使用 React、TypeScript、TanStack Table 与 Vite。推动组件设计系统落地，覆盖 18 个业务模块；参与过语音客服工单插件开发，使用 Web Audio API 实现麦克风音量监测。',
      parseStatus: 'parsed',
      aiStatus: 'recommend_pass',
      aiSummary: '具备扎实的 React/TypeScript 组件库与 B 端后台建设经验，同时具备 Web Audio 语音采集基础。',
      aiStrengths: [
        '主导 18 个业务模块的组件设计系统与权限后台开发，契合管理门户建设需求',
        '有 Web Audio API 麦克风监测开发经历',
      ],
      aiRisks: ['音视频录制与弱网续传经验较少，建议在场景题中考察其方案设计能力'],
      aiEvidenceQuotes: [
        '推动组件设计系统落地，覆盖 18 个业务模块',
        '参与过语音客服工单插件开发，使用 Web Audio API 实现麦克风音量监测',
      ],
      aiScreenedAt: hoursAgo(56),
      humanDecision: 'approved',
      humanNote: '组件工程能力突出，同意安排 AI 面试。',
      humanReviewedBy: 'Amei (HRBP)',
      humanReviewedAt: hoursAgo(53),
      auditLogs: [
        {
          id: 'log-chen-1',
          action: 'AI 简历预检',
          operator: '系统 AI 初筛',
          note: '基于 JD v1.0 生成建议：建议通过',
          timestamp: hoursAgo(56),
          nextState: 'recommend_pass',
        },
        {
          id: 'log-chen-2',
          action: '人工确认通过',
          operator: 'Amei (HRBP)',
          note: '组件工程能力突出，同意安排 AI 面试。',
          timestamp: hoursAgo(53),
          previousState: 'pending',
          nextState: 'approved',
        },
      ],
      createdAt: hoursAgo(58),
    },
    {
      id: 'cand-zhou',
      jdId: 'jd-fe-001',
      jdVersion: 'v1.0',
      batchId: 'batch-001',
      batchCode: 'B20261201-01',
      fileName: '周明轩_前端开发_1年.txt',
      fileSizeBytes: 8420,
      name: '周明轩',
      email: 'zhou.mingxuan@example.com',
      phone: '136-9910-4402',
      yearsOfExperience: '1年',
      currentRole: '初级前端开发 · 某外包公司',
      education: '本科 · 信息管理',
      rawText:
        '周明轩，1年前端开发经验，主要负责企业官网静态页面切图、jQuery 活动页维护以及简单 Vue2 表单页面修改。熟悉 HTML/CSS/JavaScript 基础语法，了解 React 基础概念，无 TypeScript 及中大型项目架构经验。',
      parseStatus: 'parsed',
      aiStatus: 'recommend_reject',
      aiSummary: '工作年限（1年）与技术栈（以静态页/jQuery 为主，无 React/TS 实战）低于高级前端岗位要求。',
      aiStrengths: ['具备基础前端页面开发与维护经验'],
      aiRisks: [
        '仅 1 年经验，未达到 JD 要求的 3 年以上要求',
        '缺少 React、TypeScript 及中大型 B 端/音视频项目实战经历',
      ],
      aiEvidenceQuotes: [
        '1年前端开发经验，主要负责企业官网静态页面切图、jQuery 活动页维护',
        '了解 React 基础概念，无 TypeScript 及中大型项目架构经验',
      ],
      aiScreenedAt: hoursAgo(56),
      humanDecision: 'pending',
      auditLogs: [
        {
          id: 'log-zhou-1',
          action: 'AI 简历预检',
          operator: '系统 AI 初筛',
          note: '基于 JD v1.0 生成建议：建议不通过（不会自动进入邀请队列）',
          timestamp: hoursAgo(56),
          nextState: 'recommend_reject',
        },
      ],
      createdAt: hoursAgo(58),
    },
    {
      id: 'cand-su',
      jdId: 'jd-fe-001',
      jdVersion: 'v1.1',
      batchId: 'batch-002',
      batchCode: 'B20261203-02',
      fileName: '苏婉清_高级前端_4年.md',
      fileSizeBytes: 14200,
      name: '苏婉清',
      email: 'su.wanqing@example.com',
      phone: '137-5520-1189',
      yearsOfExperience: '4.5年',
      currentRole: '高级前端开发工程师 · 领航协同',
      education: '本科 · 南京大学 计算机科学与技术',
      rawText:
        '苏婉清，4.5年前端开发经验，南京大学计算机本科。在领航协同负责远程视频会议 Web 客户端与企业管理后台开发。精通 React 19、TypeScript、Tailwind CSS 与 Vite；深入实践过 WebRTC 音视频设备检测、MediaRecorder 录制上传与断线自动恢复；推动前端设计系统统一规范并指导 3 名初中级工程师。',
      parseStatus: 'parsed',
      aiStatus: 'recommend_pass',
      aiSummary: '4.5 年 React/TS 与 Web 视频会议客户端经验，完全匹配 JD v1.1 的架构及音视频能力要求。',
      aiStrengths: [
        '具备远程视频会议 Web 客户端与设备校验/录制上传的完整落地经验',
        '有前端设计系统治理与跨角色协同推进经验',
      ],
      aiRisks: ['需核实弱网下大体积视频分段上传的具体容错机制'],
      aiEvidenceQuotes: [
        '深入实践过 WebRTC 音视频设备检测、MediaRecorder 录制上传与断线自动恢复',
        '推动前端设计系统统一规范并指导 3 名初中级工程师',
      ],
      aiScreenedAt: hoursAgo(11),
      humanDecision: 'approved',
      humanNote: '内推优质候选人，已生成专属面试链接等待候选人进入。',
      humanReviewedBy: 'Amei (HRBP)',
      humanReviewedAt: hoursAgo(10),
      auditLogs: [
        {
          id: 'log-su-1',
          action: 'AI 简历预检',
          operator: '系统 AI 初筛',
          note: '基于 JD v1.1 生成建议：建议通过',
          timestamp: hoursAgo(11),
          nextState: 'recommend_pass',
        },
        {
          id: 'log-su-2',
          action: '人工确认通过',
          operator: 'Amei (HRBP)',
          note: '内推优质候选人，已生成专属面试链接等待候选人进入。',
          timestamp: hoursAgo(10),
          previousState: 'pending',
          nextState: 'approved',
        },
      ],
      createdAt: hoursAgo(12),
    },
    {
      id: 'cand-zhao',
      jdId: 'jd-fe-001',
      jdVersion: 'v1.1',
      batchId: 'batch-002',
      batchCode: 'B20261203-02',
      fileName: '赵凯文_全栈前端_4年.txt',
      fileSizeBytes: 11800,
      name: '赵凯文',
      email: 'zhao.kaiwen@example.com',
      phone: '135-8834-7721',
      yearsOfExperience: '4年',
      currentRole: '前端开发工程师 · 极光医疗科技',
      education: '本科 · 华中科技大学 电子信息工程',
      rawText:
        '赵凯文，4年前端与 Node.js 开发经验。负责互联网医院在线问诊 Web 端与医生排班管理台开发，技术栈 React、TypeScript、Express、Tailwind CSS。实现过患者端摄像头/麦克风检测向导、语音问诊转写结果核对界面及高并发排班筛选表格，支持防抖检索和权限隔离。',
      parseStatus: 'parsed',
      aiStatus: 'pending',
      humanDecision: 'pending',
      auditLogs: [
        {
          id: 'log-zhao-1',
          action: '简历入库',
          operator: 'Amei (HRBP)',
          note: '来自批次 B20261203-02，等待运行 AI 预检',
          timestamp: hoursAgo(12),
        },
      ],
      createdAt: hoursAgo(12),
    },
    {
      id: 'cand-broken',
      jdId: 'jd-fe-001',
      jdVersion: 'v1.1',
      batchId: 'batch-002',
      batchCode: 'B20261203-02',
      fileName: '候选人扫描件_加密损坏.pdf',
      fileSizeBytes: 420,
      name: '未识别候选人（扫描件）',
      email: '',
      phone: '',
      yearsOfExperience: '未知',
      currentRole: '解析失败',
      education: '未知',
      rawText: '',
      parseStatus: 'failed',
      parseError: '文件为纯图片扫描件或受密码保护，未能提取有效文本内容，请补充文本或重新上传后重试。',
      aiStatus: 'failed',
      aiError: '简历正文为空，无法执行 AI 预检。',
      humanDecision: 'pending',
      auditLogs: [
        {
          id: 'log-broken-1',
          action: '简历解析失败',
          operator: '系统解析服务',
          note: '未能从加密扫描件提取文本，已标记为失败项（不会混入已筛选列表）',
          timestamp: hoursAgo(12),
        },
      ],
      createdAt: hoursAgo(12),
    },
    {
      id: 'cand-xu',
      jdId: 'jd-pm-002',
      jdVersion: 'v1.0',
      batchId: 'batch-003',
      batchCode: 'B20261202-01',
      fileName: '许嘉宁_AI产品经理_5年.txt',
      fileSizeBytes: 12900,
      name: '许嘉宁',
      email: 'xu.jianing@example.com',
      phone: '138-6601-9912',
      yearsOfExperience: '5年',
      currentRole: '高级产品经理 · 智语科技',
      education: '硕士 · 同济大学 管理科学与工程',
      rawText:
        '许嘉宁，5年企业级 SaaS 与智能语音产品经验。主导过企业智能质检与招聘初筛助手产品，从 0 到 1 定义人机协同审核门禁、人工改判留痕与风险提示规范；熟悉 ASR 转写错误率治理和业务 PoC 验证节奏，将人工初筛耗时缩短 42%。',
      parseStatus: 'parsed',
      aiStatus: 'pending',
      humanDecision: 'pending',
      auditLogs: [
        {
          id: 'log-xu-1',
          action: '简历入库',
          operator: 'Jerry (招聘负责人)',
          note: '来自批次 B20261202-01，等待运行 AI 预检',
          timestamp: hoursAgo(26),
        },
      ],
      createdAt: hoursAgo(26),
    },
    {
      id: 'cand-zheng',
      jdId: 'jd-pm-002',
      jdVersion: 'v1.0',
      batchId: 'batch-003',
      batchCode: 'B20261202-01',
      fileName: '郑浩然_B端产品经理_3年.txt',
      fileSizeBytes: 10500,
      name: '郑浩然',
      email: 'zheng.haoran@example.com',
      phone: '139-7731-2088',
      yearsOfExperience: '3年',
      currentRole: 'B端产品经理 · 汇通人力',
      education: '本科 · 上海财经大学',
      rawText:
        '郑浩然，3年 HR SaaS 招聘系统（ATS）产品经验，深度熟悉职位管理、简历流转、面试邀约及权限审核设计；尚未独立主导过大模型语音类产品，但曾参与过内部简历解析 PoC 需求梳理。',
      parseStatus: 'parsed',
      aiStatus: 'recommend_reject',
      aiSummary: '具备扎实的 HR ATS 业务理解，但缺少独立 AI 语音交互产品落地经验，AI 初筛建议暂不通过。',
      aiStrengths: ['深度理解 HR 招聘流程与 ATS 权限审核设计'],
      aiRisks: ['缺少独立的 AI / 语音交互产品从 0 到 1 实战经验'],
      aiEvidenceQuotes: [
        '3年 HR SaaS 招聘系统（ATS）产品经验',
        '尚未独立主导过大模型语音类产品',
      ],
      aiScreenedAt: hoursAgo(24),
      humanDecision: 'override_pass',
      humanNote: '用人部门认为其 HR 招聘领域经验稀缺，人工改判放行进入第一轮 AI 面试考察其 AI 思维。',
      humanReviewedBy: 'Jerry (招聘负责人)',
      humanReviewedAt: hoursAgo(20),
      auditLogs: [
        {
          id: 'log-zheng-1',
          action: 'AI 简历预检',
          operator: '系统 AI 初筛',
          note: '基于 JD v1.0 生成建议：建议不通过',
          timestamp: hoursAgo(24),
          nextState: 'recommend_reject',
        },
        {
          id: 'log-zheng-2',
          action: '人工改判放行',
          operator: 'Jerry (招聘负责人)',
          note: '用人部门认为其 HR 招聘领域经验稀缺，人工改判放行进入第一轮 AI 面试考察其 AI 思维。',
          timestamp: hoursAgo(20),
          previousState: 'pending',
          nextState: 'override_pass',
        },
      ],
      createdAt: hoursAgo(26),
    },
  ];

  const invitations: InterviewInvitation[] = [
    {
      id: 'inv-su',
      token: 'iv_suwanqing_demo2026',
      candidateId: 'cand-su',
      candidateName: '苏婉清',
      candidateEmail: 'su.wanqing@example.com',
      jdId: 'jd-fe-001',
      jdTitle: '高级前端开发工程师（React / TypeScript）',
      jdVersion: 'v1.1',
      batchId: 'batch-002',
      batchCode: 'B20261203-02',
      status: 'pending',
      validHours: 24,
      reconnectWindowMin: 15,
      expiresAt: hoursFromNow(22),
      createdBy: 'Amei (HRBP)',
      createdAt: hoursAgo(2),
      accessCount: 0,
      currentQuestionIndex: 0,
    },
    {
      id: 'inv-lin',
      token: 'iv_linzhiyuan_done01',
      candidateId: 'cand-lin',
      candidateName: '林知远',
      candidateEmail: 'lin.zhiyuan@example.com',
      jdId: 'jd-fe-001',
      jdTitle: '高级前端开发工程师（React / TypeScript）',
      jdVersion: 'v1.0',
      batchId: 'batch-001',
      batchCode: 'B20261201-01',
      status: 'completed',
      validHours: 24,
      reconnectWindowMin: 15,
      expiresAt: hoursAgo(20),
      createdBy: 'Amei (HRBP)',
      createdAt: hoursAgo(50),
      accessCount: 1,
      lastAccessAt: hoursAgo(44),
      startedAt: hoursAgo(44),
      completedAt: hoursAgo(43.8),
      currentQuestionIndex: 3,
      consentedAt: hoursAgo(44),
      deviceCheckPassedAt: hoursAgo(44),
      deviceSummary: 'FaceTime HD Camera · Built-in Microphone',
      sessionId: 'sess-lin',
    },
    {
      id: 'inv-chen',
      token: 'iv_chensiyu_done02',
      candidateId: 'cand-chen',
      candidateName: '陈思语',
      candidateEmail: 'chen.siyu@example.com',
      jdId: 'jd-fe-001',
      jdTitle: '高级前端开发工程师（React / TypeScript）',
      jdVersion: 'v1.0',
      batchId: 'batch-001',
      batchCode: 'B20261201-01',
      status: 'completed',
      validHours: 24,
      reconnectWindowMin: 15,
      expiresAt: hoursAgo(18),
      createdBy: 'Amei (HRBP)',
      createdAt: hoursAgo(48),
      accessCount: 2,
      lastAccessAt: hoursAgo(41),
      startedAt: hoursAgo(41),
      completedAt: hoursAgo(40.7),
      currentQuestionIndex: 3,
      consentedAt: hoursAgo(41),
      deviceCheckPassedAt: hoursAgo(41),
      deviceSummary: 'Logitech C920 · AirPods Pro Mic',
      sessionId: 'sess-chen',
    },
    {
      id: 'inv-expired-sample',
      token: 'iv_expired_sample03',
      candidateId: 'cand-lin',
      candidateName: '林知远（历史失效链接示例）',
      candidateEmail: 'lin.zhiyuan@example.com',
      jdId: 'jd-fe-001',
      jdTitle: '高级前端开发工程师（React / TypeScript）',
      jdVersion: 'v1.0',
      batchId: 'batch-001',
      batchCode: 'B20261201-01',
      status: 'expired',
      validHours: 12,
      reconnectWindowMin: 15,
      expiresAt: hoursAgo(38),
      createdBy: 'Amei (HRBP)',
      createdAt: hoursAgo(52),
      accessCount: 0,
      currentQuestionIndex: 0,
    },
  ];

  const sessions: InterviewSession[] = [
    {
      id: 'sess-lin',
      invitationId: 'inv-lin',
      token: 'iv_linzhiyuan_done01',
      candidateId: 'cand-lin',
      candidateName: '林知远',
      jdId: 'jd-fe-001',
      jdTitle: '高级前端开发工程师（React / TypeScript）',
      jdVersion: 'v1.0',
      batchId: 'batch-001',
      batchCode: 'B20261201-01',
      runStatus: 'completed',
      startedAt: hoursAgo(44),
      endedAt: hoursAgo(43.8),
      totalDurationSec: 278,
      answers: [
        {
          questionId: 'q-fe-1',
          questionOrder: 1,
          questionPrompt: jd1V1Questions[0].prompt,
          questionCategory: '项目深挖',
          jdVersion: 'v1.0',
          startedAtSec: 8,
          endedAtSec: 102,
          durationSec: 94,
          transcriptStatus: 'transcribed',
          transcriptText:
            '在云帆互动我主导了在线课堂管理门户的重构。当时核心痛点是 40 多个设备与排班表格页面耦合严重、首屏加载要 3.4 秒。我先按领域拆了表格容器与筛选 Hook，统一了 300ms 防抖搜索和分页重置逻辑，再通过路由懒加载和虚拟滚动把大列表渲染帧率稳在 60fps，最终首屏 LCP 降到 1.1 秒。',
          transcriptConfidence: 0.96,
          aiQuestionSummary: '清晰阐述了架构拆分思路与量化性能收益（LCP 3.4s → 1.1s），工程落地完整。',
          aiKeyPoints: ['按领域抽象表格与防抖检索 Hook', '路由懒加载与虚拟滚动', 'LCP 量化下降明显'],
          aiConcernNote: '',
          hrNote: '结构清晰，与简历描述一致。',
          hrTag: '亮点',
        },
        {
          questionId: 'q-fe-2',
          questionOrder: 2,
          questionPrompt: jd1V1Questions[1].prompt,
          questionCategory: '专业能力',
          jdVersion: 'v1.0',
          startedAtSec: 106,
          endedAtSec: 185,
          durationSec: 79,
          transcriptStatus: 'transcribed',
          transcriptText:
            '设计可复用表格和表单时，我倾向用泛型约束列配置和数据行类型，但不做过度嵌套的条件类型，保证团队可读性。重渲染控制上最重要的是状态就近下沉，比如把行内弹窗和搜索草稿态留在局部组件，配合稳定的列定义引用，避免父页面刷新带动整表重绘。',
          transcriptConfidence: 0.94,
          aiQuestionSummary: '对 TypeScript 务实类型抽象和 React 状态隔离原则理解扎实。',
          aiKeyPoints: ['泛型列配置与可读性平衡', '状态就近下沉减少重渲染'],
          aiConcernNote: '',
          hrTag: '亮点',
        },
        {
          questionId: 'q-fe-3',
          questionOrder: 3,
          questionPrompt: jd1V1Questions[2].prompt,
          questionCategory: '场景题',
          jdVersion: 'v1.0',
          startedAtSec: 190,
          endedAtSec: 274,
          durationSec: 84,
          transcriptStatus: 'transcribed',
          transcriptText:
            '我会把采集到上传拆成设备校验、录制中、分片队列上传、断线挂起和恢复五个明确状态。MediaRecorder 按每 5 秒切一个 chunk 写入 IndexedDB 暂存，网络抖动时不打断候选人作答，恢复后按序补传；若权限被拒或设备拔出，立刻停在校验态并给出明确的权限恢复指引，绝不误标面试已开始。',
          transcriptConfidence: 0.95,
          aiQuestionSummary: '音视频状态机与弱网分片续传设计完整，边界异常处理考虑周全。',
          aiKeyPoints: ['五段式状态机拆分', 'MediaRecorder 分片与本地暂存', '严格前置权限门禁'],
          aiConcernNote: '',
          hrTag: '',
        },
      ],
      suspiciousHints: [],
      aiFitSuggestion: 'recommend_next',
      aiOverallSummary:
        '候选人三道题目均作答充分、逻辑清晰，在 B 端组件性能治理及浏览器音视频弱网处理方面有扎实实战积累，建议 HR 复核后推进技术复试。',
      aiStrengths: [
        '具备清晰的量化性能优化案例与工程治理方法论',
        '对 MediaRecorder 分片录制、状态机及设备异常恢复设计非常贴合本项目诉求',
      ],
      aiConcerns: ['复试可进一步验证其团队协作与代码评审实践细节'],
      aiSuspiciousNote: '本次面试未触发页面切换、长时静默或异常中断线索（提示仅作复核参考）。',
      aiEvaluatedAt: hoursAgo(43.7),
      hrReviewStatus: 'pending',
      auditLogs: [
        {
          id: 'slog-lin-1',
          action: '完成 AI 视频面试',
          operator: '林知远',
          note: '全部 3 题作答完毕，已生成逐题转写与 AI 复核参考',
          timestamp: hoursAgo(43.8),
        },
      ],
    },
    {
      id: 'sess-chen',
      invitationId: 'inv-chen',
      token: 'iv_chensiyu_done02',
      candidateId: 'cand-chen',
      candidateName: '陈思语',
      jdId: 'jd-fe-001',
      jdTitle: '高级前端开发工程师（React / TypeScript）',
      jdVersion: 'v1.0',
      batchId: 'batch-001',
      batchCode: 'B20261201-01',
      runStatus: 'completed',
      startedAt: hoursAgo(41),
      endedAt: hoursAgo(40.7),
      totalDurationSec: 256,
      answers: [
        {
          questionId: 'q-fe-1',
          questionOrder: 1,
          questionPrompt: jd1V1Questions[0].prompt,
          questionCategory: '项目深挖',
          jdVersion: 'v1.0',
          startedAtSec: 10,
          endedAtSec: 95,
          durationSec: 85,
          transcriptStatus: 'transcribed',
          transcriptText:
            '在星辰数据我主要负责 BI 平台和权限管理门户的基础组件库建设。为了解决各业务线表格交互不一致的问题，我抽象了一套基于 Tailwind 与统一状态语义的表格和弹窗规范，覆盖了 18 个模块，减少了约 40% 的重复前端代码。',
          transcriptConfidence: 0.93,
          aiQuestionSummary: '组件规范治理能力强，但性能优化细节展开相对较少。',
          aiKeyPoints: ['跨 18 个模块的组件库落地', '重复代码减少约 40%'],
          aiConcernNote: '未提及具体的渲染性能瓶颈或量化指标，可结合复试追问。',
          hrTag: '',
        },
        {
          questionId: 'q-fe-2',
          questionOrder: 2,
          questionPrompt: jd1V1Questions[1].prompt,
          questionCategory: '专业能力',
          jdVersion: 'v1.0',
          startedAtSec: 100,
          endedAtSec: 180,
          durationSec: 80,
          transcriptStatus: 'transcribed',
          transcriptText:
            '我们用 TypeScript 严格区分纯展示 Badge 和可点击关联组件 Props，避免误用；在复杂筛选表单里采用受控与非受控分层，搜索输入统一走防抖并自动重置分页，并用 React.memo 隔离只读单元格渲染。',
          transcriptConfidence: 0.95,
          aiQuestionSummary: '组件 API 设计严谨，对 B 端筛选与分页交互细节把握到位。',
          aiKeyPoints: ['组件语义边界划分清晰', '防抖搜索与分页重置规范'],
          aiConcernNote: '',
          hrTag: '亮点',
        },
        {
          questionId: 'q-fe-3',
          questionOrder: 3,
          questionPrompt: jd1V1Questions[2].prompt,
          questionCategory: '场景题',
          jdVersion: 'v1.0',
          startedAtSec: 186,
          endedAtSec: 252,
          durationSec: 66,
          transcriptStatus: 'low_confidence',
          transcriptText:
            '音视频录制这块我之前主要用过 Web Audio 做麦克风音量检测，具体到视频断线重连，我觉得可以在前端记录当前题目索引，掉线后用同一个 token 重进续答，不过弱网分片续传目前没有实际在线上做过。',
          transcriptConfidence: 0.68,
          aiQuestionSummary: '回答诚实，具备基础状态恢复思路，但缺少音视频录制与弱网续传实战经验。',
          aiKeyPoints: ['基于 token 与题号恢复进度', '明确说明无弱网分片实战经验'],
          aiConcernNote: '该题音频收音略轻（转写置信度偏低），且中途触发页面失焦线索，建议人工核查原声/录像。',
          hrTag: '待确认',
        },
      ],
      suspiciousHints: [
        {
          id: 'hint-chen-1',
          timestampSec: 194,
          category: '页面切换',
          detail: '第 3 题作答初期检测到浏览器窗口失焦约 9 秒，随后切回面试页。',
          severity: 'warning',
        },
        {
          id: 'hint-chen-2',
          timestampSec: 205,
          category: '长时静默',
          detail: '第 3 题思考阶段连续静默 16 秒（可能为正常思考停顿，仅作复核线索）。',
          severity: 'info',
        },
      ],
      aiFitSuggestion: 'manual_focus',
      aiOverallSummary:
        '候选人 B 端组件架构与规范意识突出，但音视频录制与弱网续传实战经验偏弱，且第 3 题存在窗口切出复核线索，建议 HR 与业务面试官重点人工复核后再决定是否推进。',
      aiStrengths: ['B 端设计系统与组件边界设计能力强', '回答诚实，能明确区分已实践与未实践领域'],
      aiConcerns: [
        '缺少 MediaRecorder / 弱网分片续传实战经验',
        '第 3 题录音置信度偏低，建议回看原音频核实表达细节',
      ],
      aiSuspiciousNote:
        '系统在第 3 题（03:14）记录到 1 次约 9 秒的窗口切换与 1 次 16 秒静默。此记录仅为客观复核线索，不构成作弊判定，请人工结合录像确认。',
      aiEvaluatedAt: hoursAgo(40.6),
      hrReviewStatus: 'pending',
      auditLogs: [
        {
          id: 'slog-chen-1',
          action: '完成 AI 视频面试',
          operator: '陈思语',
          note: '全部 3 题作答完毕，包含 2 条待核查行为线索',
          timestamp: hoursAgo(40.7),
        },
      ],
    },
  ];

  return {
    jds,
    batches,
    candidates,
    invitations,
    sessions,
  };
}

let storeCache: AppStoreData | null = null;

export function loadStore(): AppStoreData {
  if (storeCache) {
    return storeCache;
  }
  ensureDirs();
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      storeCache = JSON.parse(raw) as AppStoreData;
      return storeCache;
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  storeCache = createSeedData();
  saveStore(storeCache);
  return storeCache;
}

export function saveStore(data: AppStoreData): void {
  ensureDirs();
  storeCache = data;
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function computeSummary(data: AppStoreData): PortalSummary {
  const nowMs = Date.now();
  const activeInvitations = data.invitations.filter(
    (inv) =>
      (inv.status === 'pending' || inv.status === 'in_progress' || inv.status === 'interrupted') &&
      new Date(inv.expiresAt).getTime() > nowMs
  ).length;

  const invitedCandidateIds = new Set(
    data.invitations
      .filter((inv) => inv.status !== 'revoked' && inv.status !== 'expired')
      .map((inv) => inv.candidateId)
  );

  const eligibleForInvite = data.candidates.filter(
    (c) =>
      c.parseStatus === 'parsed' &&
      (c.humanDecision === 'approved' || c.humanDecision === 'override_pass') &&
      !invitedCandidateIds.has(c.id)
  ).length;

  return {
    totalJDs: data.jds.length,
    activeJDs: data.jds.filter((j) => j.status === 'active').length,
    totalBatches: data.batches.length,
    totalCandidates: data.candidates.length,
    pendingScreening: data.candidates.filter(
      (c) => c.parseStatus === 'parsed' && c.aiStatus === 'pending'
    ).length,
    eligibleForInvite,
    activeInvitations,
    pendingInterviewReviews: data.sessions.filter(
      (s) => s.runStatus !== 'in_progress' && s.hrReviewStatus === 'pending'
    ).length,
  };
}

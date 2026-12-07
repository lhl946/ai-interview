# 前端设计系统（按 Amei 模板）

```yaml
name: "AI-Interview 管理门户"
description: "AI-Interview 项目小智硬件管理门户的前端视觉与交互设计系统（以源码现状为准，明确标注指南与实现差异）"
source:
  repository: "jackyaiwu/ai-interview"
  branch: "dev"
  commit: "4ebc28d"
  scope: "xiaozhi-admin"
colors:
  primary-blue: "#465fff"
  app-bg: "源码主题变量定义的浅灰页面底色"
  surface: "#ffffff"
  text-primary: "源码主题变量定义的主文字色"
  text-secondary: "源码主题变量定义的次级文字色"
  border: "源码主题变量定义的边界色"
  success: "按 Badge 成功语义"
  warning: "按 Badge 警告语义"
  danger: "按 Badge 错误语义"
typography:
  fontFamily: "Tailwind CSS 4 项目主题默认字体栈；中文优先、简洁易读"
  page-title:
    source: "src/index.css:44–55"
    note: "使用项目主题字号与字重，不额外引入展示字体"
  card-title:
    fontSize: "15px"
    fontWeight: 600
    source: "src/pages/admin/Devices/AuthorizedDevicesPage.tsx:219–254"
  table:
    fontSize: "13px"
    headerWeight: 600
    cellWeight: 400
    source: "src/components/ui/table/index.tsx:40–116"
  compact-control:
    fontSize: "12.5px"
    source: "src/pages/admin/Devices/AuthorizedDevicesPage.tsx:219–254"
rounded:
  note: "沿用现有 Tailwind / 组件类，不从单页推断全局固定 token"
spacing:
  breakpoints:
    sm: "640px"
    md: "768px"
    lg: "1024px"
    xl: "1280px"
    2xl: "1536px"
    source: "src/index.css:8–37"
  sidebar-expanded: "220px"
  sidebar-collapsed: "80px"
  source-layout: "src/layout/admin/AppLayout.tsx:17–25"
components:
  admin-layout:
    pageBackground: "浅灰"
    contentSurface: "白色内容区"
    sidebar: "宽屏展开 220px，收起 80px"
  table:
    alignment: "左对齐"
    overflow: "支持横向滚动"
    numeric: "数字可使用等宽数字"
  badge:
    purpose: "不可点击的状态标签"
    semantics: ["品牌", "成功", "错误", "警告", "灰色"]
    source: "src/components/ui/badge/Badge.tsx:1–69"
  action-badge:
    purpose: "可点击关联项，带箭头与悬停反馈"
    source: "src/components/ui/badge/ActionBadge.tsx:13–55"
  table-action-button:
    purpose: "表格行内操作"
    source: "src/components/ui/button/TableActionButton.tsx:35–56"
  modal:
    closeButtonDefault: false
    closeByEscapeOrBackdrop: true
    source: "src/components/ui/modal/Modal.tsx:12–75"
  toast:
    maxVisible: 3
    defaultDuration:
      success-info: "2s"
      warning-error: "4s"
    hoverPausesTimer: true
    source: "src/context/ToastContext.tsx:30–37,129–178"
  debounced-search:
    defaultDelay: "300ms"
    pageResetOnQueryChange: true
    source: "src/hooks/useDebouncedValue.ts:1–16; src/pages/admin/Devices/AuthorizedDevicesPage.tsx:219–254"
  theme:
    mode: "当前固定浅色"
    darkClass: "Provider 会清除根节点 dark 类；源码 dark: 类不代表支持暗色切换"
    source: "src/context/ThemeContext.tsx:4–26"
---

# Design System: AI-Interview 管理门户

## 1. Overview

**设计方向：克制、清晰、任务优先的管理工作台。**

本规范适用于 `xiaozhi-admin` 管理门户。界面以浅灰页面背景和白色内容区建立层级，品牌蓝用于强调操作与交互线索；优先保证设备、智能体、权限和系统管理任务可快速扫描、理解和完成。项目技术基线为 React 19、React Router 7、Vite 6、Tailwind CSS 4，Tailwind 经 PostCSS 接入（`package.json:12–28`、`postcss.config.mjs:1–5`）。

**Key Characteristics:**
- 页面简洁、中文优先，控制装饰与冗长文案（`docs/UI_UX_DESIGN_GUIDE.md:7–12`）。
- 管理页面以浅灰底色、白色内容面和响应式间距组织信息。
- 侧边导航按业务域分组，新增页面进入语义匹配的分组。
- 复用基础表格、标签、按钮、弹窗与 Toast，保持操作反馈一致。
- 本文区分指南要求与已验证实现；不将待实现规范写成现状。

## 2. Colors

主品牌色为 `#465fff`，定义于 `src/index.css:8–37`。页面底色、文字和边界颜色应使用主题中已有的 Tailwind 变量；状态色遵循基础 Badge 的语义，不在未核实 token 前臆造具体色值。

### Primary
- **品牌蓝 `#465fff`**：项目主题定义的主品牌色，用于品牌强调及与现有组件一致的交互状态。

### State Colors
- 成功、错误、警告、灰色等状态通过 `Badge` 的语义变体表达（`src/components/ui/badge/Badge.tsx:1–69`）。
- 红、黄、绿等状态色只表达对应状态，不应作为无语义装饰。

### Neutral
- 页面背景采用浅灰，主要内容区为白色；具体颜色值以当前主题变量为准。
- 主次文字、边框和辅助文字沿用 Tailwind 主题 / 现有组件定义；新增颜色 token 前应先核对主题源码。

### Named Rules
**Single Source of Color.** 优先复用项目主题变量和组件变体，避免单页另造颜色体系。

**State Color Rule.** 状态色只表达成功、警告、错误或中性状态。

## 3. Typography

字体以项目主题默认字体栈为准，中文优先；通过字号、字重与层级建立可读性，不引入未经项目采用的展示字体。主题字号定义见 `src/index.css:44–55`。

### Hierarchy
- **页面标题**：使用主题定义的标题字号与字重，保持管理页面层级统一。
- **卡片标题**：设备列表卡片标题为 15px、半粗（`src/pages/admin/Devices/AuthorizedDevicesPage.tsx:219–254`）。
- **表格**：表头和单元格均为 13px；表头半粗、内容常规（`src/components/ui/table/index.tsx:40–116`）。
- **紧凑控件**：设备页搜索与新增控件为 12.5px（`src/pages/admin/Devices/AuthorizedDevicesPage.tsx:219–254`）。
- 辅助说明用弱化文字；数字可采用等宽数字以便对齐。

### Named Rules
**Utility Type Rule.** 字体层级服务于查找、判断和操作，不使用夸张字距或展示性排版。

## 4. Layout and Responsive Behavior

- 侧栏导航按控制台、硬件设备、智能体、演练场、权限管理和系统管理分组（`src/layout/admin/AppSidebar.tsx:23–106`）。
- 宽屏侧栏展开时主内容左侧留 220px，收起时留 80px；内容区使用响应式内边距（`src/layout/admin/AppLayout.tsx:17–25`）。
- 主题断点包括 sm 640px、md 768px、lg 1024px、xl 1280px、2xl 1536px（`src/index.css:8–37`）。
- 当前主题 Provider 固定浅色并移除根节点 `dark` 类；不可将源码中存在的 `dark:` 类描述为已支持暗色模式（`src/context/ThemeContext.tsx:4–26`）。

## 5. Components

### Lists and Tables
- 主要列表内容由白色内容面承载；标题、搜索和新增动作形成清晰的卡片头部（设备页示例：`src/pages/admin/Devices/AuthorizedDevicesPage.tsx:219–254`）。
- 共用表格左对齐并支持横向滚动；表头半粗、单元格常规，辅助信息可用灰色，数字可用等宽数字（`src/components/ui/table/index.tsx:40–116`）。
- 搜索词变化时页码重置为 1；防抖 Hook 默认 300ms（`src/pages/admin/Devices/AuthorizedDevicesPage.tsx:219–254`、`src/hooks/useDebouncedValue.ts:1–16`）。

### Status and Association
- `Badge` 是不可点击的状态标签，使用品牌、成功、错误、警告、灰色等语义。
- 可点击关联项使用 `ActionBadge`，提供箭头和悬停反馈。
- 表格操作列使用 `TableActionButton`（`src/components/ui/button/TableActionButton.tsx:35–56`）。
- 多对多关联按指南使用独立穿梭框暂存，点击“保存”后统一提交（`docs/UI_UX_DESIGN_GUIDE.md:93–98`）。

### Modal and Feedback
- 通用 `Modal` 默认不显示右上角关闭按钮，支持 Esc 和点击遮罩关闭；提交期间的关闭限制由调用方 `onClose` 控制（`src/components/ui/modal/Modal.tsx:12–75`）。
- Toast 最多同时显示 3 条；成功和信息默认 2 秒，警告和错误默认 4 秒；悬停暂停倒计时（`src/context/ToastContext.tsx:30–37,129–178`）。

## 6. Guideline vs. Current Implementation

指南要求启停操作与资料编辑分离（`docs/UI_UX_DESIGN_GUIDE.md:100–101`），但设备编辑表单当前仍包含“正常／停用”单选项（`src/pages/admin/Devices/AuthorizedDevicesPage.tsx:545–568`）。这是已记录的实现差异，不应把指南要求误写为已实现行为。

## 7. Do's and Don'ts

### Do
- 复用现有布局、主题变量和 UI 基础组件。
- 保持中文文案简洁，表格与列表信息可扫读。
- 明确区分纯展示状态与可点击关联项。
- 为搜索结果变化重置分页，并在加载、空状态、错误和成功时提供明确反馈。
- 记录规范依据的分支、提交、文件路径，并标明指南要求和实现差异。

### Don't
- 不把 `dark:` 类的存在当作暗色主题已可用的证据。
- 不为未核实的设计 token 编造固定颜色或圆角数值。
- 不把规范文档要求直接描述成当前已实现行为。
- 不在普通状态标签上添加与其语义冲突的可点击交互。
```
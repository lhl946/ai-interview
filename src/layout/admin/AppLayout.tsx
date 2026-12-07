import React, { useState } from 'react';
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Columns2,
  FileStack,
  LayoutDashboard,
  Link2,
  Menu,
  Video,
  X,
} from 'lucide-react';

export type AdminRoute =
  | 'dashboard'
  | 'jds'
  | 'batches'
  | 'invitations'
  | 'reviews'
  | 'compare';

interface NavGroup {
  label: string;
  items: Array<{
    key: AdminRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
  }>;
}

interface AppLayoutProps {
  activeRoute: AdminRoute;
  onNavigate: (route: AdminRoute) => void;
  breadcrumb: string[];
  pendingScreeningCount?: number;
  pendingReviewCount?: number;
  topRightAction?: React.ReactNode;
  children: React.ReactNode;
}

export function AppLayout({
  activeRoute,
  onNavigate,
  breadcrumb,
  pendingScreeningCount = 0,
  pendingReviewCount = 0,
  topRightAction,
  children,
}: AppLayoutProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navGroups: NavGroup[] = [
    {
      label: '控制台',
      items: [{ key: 'dashboard', label: '招聘工作台', icon: LayoutDashboard }],
    },
    {
      label: '职位与初筛',
      items: [
        { key: 'jds', label: 'JD 与题库配置', icon: Briefcase },
        {
          key: 'batches',
          label: '简历批次与初筛',
          icon: FileStack,
          badgeCount: pendingScreeningCount,
        },
        { key: 'invitations', label: '邀请与链接管理', icon: Link2 },
      ],
    },
    {
      label: '面试与复核',
      items: [
        {
          key: 'reviews',
          label: 'AI 面试复核',
          icon: Video,
          badgeCount: pendingReviewCount,
        },
        { key: 'compare', label: '逐题横向对比', icon: Columns2 },
      ],
    },
  ];

  const renderNavItems = (isMobile = false) => (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {navGroups.map((group) => (
        <div key={group.label}>
          {(!collapsed || isMobile) && (
            <div className="mb-1.5 px-2.5 text-[11px] font-medium text-[#98a2b3]">
              {group.label}
            </div>
          )}
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activeRoute === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    onNavigate(item.key);
                    if (isMobile) setMobileOpen(false);
                  }}
                  title={collapsed && !isMobile ? item.label : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#eef2ff] text-[#465fff]'
                      : 'text-[#344054] hover:bg-[#f2f4f7] hover:text-[#101828]'
                  } ${collapsed && !isMobile ? 'justify-center px-0' : ''}`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-[#465fff]' : 'text-[#667085]'}`}
                  />
                  {(!collapsed || isMobile) && (
                    <>
                      <span className="flex-1 truncate text-left">{item.label}</span>
                      {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                        <span className="tabular-nums text-[11.5px] font-medium text-[#465fff]">
                          {item.badgeCount}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-[#101828]">
      {/* Desktop Sidebar: 220px expanded, 80px collapsed */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-[#e4e7ec] bg-white transition-[width] duration-200 lg:flex ${
          collapsed ? 'w-[80px]' : 'w-[220px]'
        }`}
      >
        <div
          className={`flex h-14 items-center border-b border-[#eaecf0] px-4 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {!collapsed ? (
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="flex items-center gap-2 text-left whitespace-nowrap"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#465fff] text-[13px] font-semibold text-white">
                AI
              </span>
              <span className="text-[14.5px] font-semibold tracking-tight text-[#101828]">
                AI-Interview
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              aria-label="返回工作台"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#465fff] text-[13px] font-semibold text-white"
            >
              AI
            </button>
          )}
        </div>

        {renderNavItems(false)}

        <div className="border-t border-[#eaecf0] p-3">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] text-[#667085] transition-colors hover:bg-[#f2f4f7] hover:text-[#101828] ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4 shrink-0" />
                <span>收起侧栏</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#101828]/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="flex h-full w-[240px] flex-col bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between border-b border-[#eaecf0] px-4">
              <span className="text-[14.5px] font-semibold text-[#101828]">AI-Interview</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1 text-[#667085] hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavItems(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area: 220px / 80px left offset on lg+ */}
      <div
        className={`flex min-h-screen flex-col transition-[padding] duration-200 ${
          collapsed ? 'lg:pl-[80px]' : 'lg:pl-[220px]'
        }`}
      >
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[#e4e7ec] bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="打开导航菜单"
              className="rounded-md p-1.5 text-[#475467] hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-[#667085]">
              {breadcrumb.map((crumb, idx) => (
                <React.Fragment key={`${crumb}-${idx}`}>
                  {idx > 0 && <span className="text-[#d0d5dd]">/</span>}
                  <span
                    className={`truncate ${
                      idx === breadcrumb.length - 1
                        ? 'font-medium text-[#101828]'
                        : 'text-[#667085]'
                    }`}
                  >
                    {crumb}
                  </span>
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {topRightAction}
            <div className="hidden items-center gap-2 border-l border-[#eaecf0] pl-3 sm:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#eef2ff] text-[12px] font-semibold text-[#465fff]">
                HR
              </span>
              <span className="text-[12.5px] font-medium text-[#344054] whitespace-nowrap">
                Amei (HRBP)
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

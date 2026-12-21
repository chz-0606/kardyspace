import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { m } from 'motion/react';
import { KeyRound, Menu, Moon, Search, Sparkles, Sun, X } from 'lucide-react';
import { SITE_CONFIG, TOP_NAV_ITEMS } from '@/config/site';
import { SPRING_SNAPPY } from '@/lib/motion';
import { useTheme } from '@/hooks/useTheme';
import { useCover } from '@/hooks/useCover';
import { useAuth } from '@/hooks/useAuth';
import { IS_MOCK_MODE } from '@/lib/api';
import { AmbientGradientBg } from './AmbientGradientBg';
import { useCommandPalette } from '@/hooks/useCommandPalette';

// 按需懒加载全局搜索浮层（首次按 Ctrl+K 或点搜索按钮时才拉取 cmdk）
const CommandPalette = lazy(() =>
  import('./CommandPalette').then((mod) => ({ default: mod.CommandPalette })),
);

/**
 * 全站公用外壳（AppShell v2）
 * - isolate 堆叠上下文让晨光渐变层稳定位于页面底色之上、卡片之下
 * - 搭配异步 domMax 后，layoutId="top-nav-pill" 呈现真正的物理弹簧胶囊滑移
 */
export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { theme, source, toggleTheme } = useTheme();
  const { phase: coverPhase, isCoverActive } = useCover();
  const { authenticated } = useAuth();
  const { open, setOpen } = useCommandPalette(isCoverActive);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNav = TOP_NAV_ITEMS.filter((i) => i.enabled);

  const isNavActive = (route: string, matchExact: boolean) => {
    if (matchExact) return location.pathname === route;
    return location.pathname.startsWith(route);
  };

  const shellRevealClass =
    coverPhase === 'returning' || coverPhase === 'cover'
      ? 'blur-[3px] transition-[filter] duration-400 ease-out'
      : coverPhase === 'entering'
        ? 'blur-0 transition-[filter] duration-500 ease-out'
        : '';

  return (
    <div
      aria-hidden={isCoverActive || undefined}
      inert={isCoverActive || undefined}
      className={`relative isolate min-h-screen flex flex-col ${shellRevealClass}`}
    >
      <AmbientGradientBg />

      {/* 顶部悬浮磨砂玻璃导航栏 */}
      <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3">
        <div className="max-w-7xl mx-auto glass-card rounded-2xl px-3.5 sm:px-5 py-2 flex items-center justify-between gap-2">
          {/* 左侧品牌 */}
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-2.5 group min-h-[40px] shrink-0"
            aria-label={`${SITE_CONFIG.title}，返回首页`}
          >
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-life via-sky-600 to-explore text-white flex items-center justify-center font-mono text-sm font-bold shadow-sm transition-transform group-hover:scale-105">
              K
            </span>
            <span className="leading-tight">
              <span className="block text-sm sm:text-base font-bold tracking-tight text-ink">
                {SITE_CONFIG.title}
              </span>
              <span className="hidden xl:block text-[10px] font-mono tracking-widest text-muted">
                {SITE_CONFIG.subtitle}
              </span>
            </span>
          </Link>

          {/* 桌面端主导航（单行直白，共享弹簧胶囊滑移） */}
          <nav aria-label="主导航" className="hidden lg:flex items-center gap-0.5">
            {visibleNav.map((item) => {
              const active = isNavActive(item.route, item.matchExact);
              return (
                <Link
                  key={item.route}
                  to={item.route}
                  aria-current={active ? 'page' : undefined}
                  className="relative px-2.5 xl:px-3 min-h-[36px] inline-flex items-center rounded-xl text-sm font-medium transition-colors"
                >
                  {active && (
                    <m.span
                      layoutId="top-nav-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-xl bg-life-soft border border-life/25 -z-10"
                    />
                  )}
                  <span className={active ? 'text-life font-semibold' : 'text-muted hover:text-ink'}>
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* 右侧功能区 */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="打开全站搜索面板"
              className="min-h-[38px] min-w-[38px] px-2.5 rounded-xl border border-line bg-surface-subtle hover:bg-surface-solid text-muted hover:text-ink inline-flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">搜全站</span>
              <kbd className="hidden xl:inline-block font-mono text-[11px] px-1.5 py-0.5 rounded bg-surface-solid border border-line">
                Ctrl K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? '切换到深色暗房模式' : '切换到晨光浅色模式'}
              title={
                theme === 'light'
                  ? `当前晨光浅色（${source === 'manual' ? '已手动切换' : '跟随系统'}），点击切至深色暗房`
                  : `当前深色暗房（${source === 'auto-night' ? '18:00 后自动夜间' : source === 'auto-system' ? '跟随系统' : '已手动切换'}），点击切至晨光浅色`
              }
              className="min-h-[38px] min-w-[38px] rounded-xl border border-line bg-surface-subtle hover:bg-surface-solid text-muted hover:text-ink inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <Link
              to={authenticated ? '/desk/write' : '/login'}
              aria-label={authenticated ? '进入我的书桌运维台' : '站主登录'}
              title={authenticated ? '我的书桌（增删改内容）' : '站主登录管理'}
              className={`min-h-[38px] px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
                authenticated
                  ? 'border-explore/40 bg-explore-soft text-explore'
                  : 'border-line bg-surface-subtle hover:bg-surface-solid text-ink'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{authenticated ? '书桌' : '管理'}</span>
            </Link>

            {/* 移动端折叠菜单按钮 */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="展开导航菜单"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden min-h-[38px] min-w-[38px] rounded-xl border border-line bg-surface-subtle text-ink inline-flex items-center justify-center cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* 移动端下拉导航 */}
        {mobileMenuOpen && (
          <nav
            aria-label="移动端导航"
            className="lg:hidden max-w-7xl mx-auto mt-2 glass-card rounded-2xl p-3 grid grid-cols-3 sm:grid-cols-5 gap-1.5"
          >
            {visibleNav.map((item) => {
              const active = isNavActive(item.route, item.matchExact);
              return (
                <Link
                  key={item.route}
                  to={item.route}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`min-h-[42px] rounded-xl flex items-center justify-center text-xs font-medium ${
                    active ? 'bg-life-soft text-life font-semibold border border-life/25' : 'bg-surface-subtle/60 text-ink'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      {/* 页面主体 */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-6 sm:py-8">
        {children}
      </main>

      {/* 极简页脚 */}
      <footer className="mt-12 border-t border-line/60 bg-surface/40 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{SITE_CONFIG.footer.copyright}</span>
            {IS_MOCK_MODE && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-life-soft text-life font-mono text-[11px]">
                <Sparkles className="w-3 h-3" /> 本地演示模式
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono">
            <Link to="/studio" className="hover:text-ink transition-colors">
              项目档案
            </Link>
            {SITE_CONFIG.social.map((s) => (
              <a
                key={s.label}
                href={s.href}
                target="_blank"
                rel="noreferrer"
                className="hover:text-ink transition-colors"
              >
                {s.label}
              </a>
            ))}
            {SITE_CONFIG.footer.icpNumber && (
              <a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer" className="hover:text-ink">
                {SITE_CONFIG.footer.icpNumber}
              </a>
            )}
            {SITE_CONFIG.footer.psbNumber && <span>{SITE_CONFIG.footer.psbNumber}</span>}
          </div>
        </div>
      </footer>

      {open && (
        <Suspense fallback={null}>
          <CommandPalette open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </div>
  );
}

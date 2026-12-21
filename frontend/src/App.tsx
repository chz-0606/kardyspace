import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { domMax, LazyMotion } from 'motion/react';
import { AuthProvider } from '@/hooks/useAuth';
import { CoverProvider } from '@/hooks/useCover';
import { ToastProvider } from '@/components/common/ToastProvider';
import { AppShell } from '@/components/layout/AppShell';

// 使用 domMax（已打包至独立 vendor-motion 长期缓存 chunk），完整解锁 layoutId 共享滑移与物理 drag 手势

// 按路由异步懒加载，确保首屏轻快
const HomeMapPage = lazy(() => import('@/pages/HomeMapPage'));
const StartAboutPage = lazy(() => import('@/pages/StartAboutPage'));
const LibraryPage = lazy(() => import('@/pages/LibraryPage'));
const RiverPage = lazy(() => import('@/pages/RiverPage'));
const DarkroomPage = lazy(() => import('@/pages/DarkroomPage'));
const TimelinePage = lazy(() => import('@/pages/TimelinePage'));
const ToolsPage = lazy(() => import('@/pages/ToolsPage'));
const StudioPage = lazy(() => import('@/pages/StudioPage'));
const MediaShelfPage = lazy(() => import('@/pages/MediaShelfPage'));
const DropBoxPage = lazy(() => import('@/pages/DropBoxPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const DeskLayoutPage = lazy(() => import('@/pages/desk/DeskLayoutPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

export function App() {
  return (
    <LazyMotion features={domMax}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <CoverProvider>
              <AppShell>
              <Suspense
                fallback={
                  <div className="py-24 text-center text-xs font-mono text-muted">
                    正在加载页面...
                  </div>
                }
              >
                <Routes>
                  <Route path="/" element={<HomeMapPage />} />
                  <Route path="/start" element={<StartAboutPage />} />
                  <Route path="/library" element={<LibraryPage />} />
                  <Route path="/library/:slug" element={<LibraryPage />} />
                  <Route path="/river" element={<RiverPage />} />
                  <Route path="/river/:slug" element={<RiverPage />} />
                  <Route path="/darkroom" element={<DarkroomPage />} />
                  <Route path="/darkroom/roll/:slug" element={<DarkroomPage />} />
                  <Route path="/timeline" element={<TimelinePage />} />
                  <Route path="/shelf" element={<MediaShelfPage />} />
                  <Route path="/drop" element={<DropBoxPage />} />
                  <Route path="/tools" element={<ToolsPage />} />
                  <Route path="/tools/:toolKey" element={<ToolsPage />} />
                  <Route path="/studio" element={<StudioPage />} />
                  <Route path="/studio/:slug" element={<StudioPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/desk" element={<DeskLayoutPage />} />
                  <Route path="/desk/:section" element={<DeskLayoutPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
              </AppShell>
            </CoverProvider>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </LazyMotion>
  );
}

export default App;

import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { domAnimation, LazyMotion } from 'motion/react';
import { AuthProvider } from '@/hooks/useAuth';
import { AppShell } from '@/components/layout/AppShell';

// 按路由异步懒加载，确保首页首屏包体轻快
const HomeMapPage = lazy(() => import('@/pages/HomeMapPage'));
const StartAboutPage = lazy(() => import('@/pages/StartAboutPage'));
const LibraryPage = lazy(() => import('@/pages/LibraryPage'));
const RiverPage = lazy(() => import('@/pages/RiverPage'));
const DarkroomPage = lazy(() => import('@/pages/DarkroomPage'));
const TimelinePage = lazy(() => import('@/pages/TimelinePage'));
const ToolsPage = lazy(() => import('@/pages/ToolsPage'));
const StudioPage = lazy(() => import('@/pages/StudioPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const DeskLayoutPage = lazy(() => import('@/pages/desk/DeskLayoutPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

export function App() {
  return (
    <LazyMotion features={domAnimation}>
      <AuthProvider>
        <BrowserRouter>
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
        </BrowserRouter>
      </AuthProvider>
    </LazyMotion>
  );
}

export default App;

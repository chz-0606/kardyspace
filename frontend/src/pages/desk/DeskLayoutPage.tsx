import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { m } from 'motion/react';
import {
  Bookmark,
  Calendar,
  Camera,
  FileEdit,
  Film,
  LogOut,
  Send,
  UserCog,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { api, IS_MOCK_MODE } from '@/lib/api';
import { getTodayParts } from '@/lib/date';
import { PAGE_TRANSITION } from '@/lib/motion';
import { InteractiveCalendar } from '@/components/calendar/InteractiveCalendar';
import { DeskEntriesTab } from './DeskEntriesTab';
import { DeskPhotosTab } from './DeskPhotosTab';
import { DeskResourcesTab } from './DeskResourcesTab';
import { DeskProfileTab } from './DeskProfileTab';
import type {
  OwnerCalendarItem,
  OwnerEntry,
  OwnerPhoto,
  OwnerPhotoRoll,
  OwnerResource,
  OwnerShelfItem,
  PublicProfile,
  PublicTimelineResponse,
} from '@/types/api';

const TABS = [
  { key: 'write', label: '内容与储物间', icon: FileEdit },
  { key: 'calendar', label: '互动日历', icon: Calendar },
  { key: 'photos', label: '摄影与胶卷', icon: Camera },
  { key: 'resources', label: '公私书签', icon: Bookmark },
  { key: 'profile', label: '封面与名片', icon: UserCog },
] as const;

/**
 * 🔑 我的书桌（/desk/:section）v2 —— 全量个人运维中心
 * - 互动日历直接复用 <InteractiveCalendar defaultMode="owner" />，告别两套割裂界面
 * - 顶部快捷直达多元私藏架（/shelf）与跨设备云中转站（/drop）的页内管理
 * - 不再静默吞掉接口报错，数据刷新失败会明确提示并可重试
 */
export default function DeskLayoutPage() {
  const { section = 'write' } = useParams();
  const { authenticated, loading, username, logout } = useAuth();
  const today = useMemo(() => getTodayParts(), []);

  const [entries, setEntries] = useState<OwnerEntry[]>([]);
  const [rolls, setRolls] = useState<OwnerPhotoRoll[]>([]);
  const [photos, setPhotos] = useState<OwnerPhoto[]>([]);
  const [calendar, setCalendar] = useState<OwnerCalendarItem[]>([]);
  const [resources, setResources] = useState<OwnerResource[]>([]);
  const [shelf, setShelf] = useState<OwnerShelfItem[]>([]);
  const [profile, setProfile] = useState<PublicProfile | null>(null);

  // 书桌内共享互动日历状态
  const [calYear, setCalYear] = useState(today.year);
  const [calMonth, setCalMonth] = useState(today.month);
  const [calSelected, setCalSelected] = useState(today.iso);
  const [calTimeline, setCalTimeline] = useState<PublicTimelineResponse | null>(null);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const refreshAll = useCallback(() => {
    Promise.allSettled([
      api.getOwnerEntries().then(setEntries),
      api.getOwnerPhotoRolls().then(setRolls),
      api.getOwnerPhotos().then(setPhotos),
      api.getOwnerCalendar().then(setCalendar),
      api.getOwnerResources().then(setResources),
      api.getOwnerShelf().then(setShelf),
      api.getProfile().then(setProfile),
    ]).then((results) => {
      const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
      if (failed) {
        setErrorMsg(failed.reason instanceof Error ? failed.reason.message : '部分后台数据加载失败，请稍后刷新');
      }
    });
  }, []);

  const refreshCalTimeline = useCallback(() => {
    api
      .getTimeline(calYear, calMonth, calSelected)
      .then(setCalTimeline)
      .catch(() => {});
  }, [calYear, calMonth, calSelected]);

  useEffect(() => {
    if (authenticated) refreshAll();
  }, [authenticated, refreshAll]);

  useEffect(() => {
    if (authenticated && section === 'calendar') refreshCalTimeline();
  }, [authenticated, section, refreshCalTimeline]);

  const handleSuccess = (msg: string) => {
    setErrorMsg('');
    setStatusMsg(msg);
    refreshAll();
  };

  const handleError = (msg: string) => {
    setStatusMsg('');
    setErrorMsg(msg);
  };

  if (loading) {
    return <div className="py-16 text-center text-xs text-muted">核对站主身份中...</div>;
  }
  if (!authenticated) {
    return <Navigate to="/login" replace />;
  }

  const activeTab = section === 'vault' ? 'write' : section;

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-5">
      <header className="glass-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="text-explore font-semibold">OWNER OPS · 仅 {username} 可见</span>
            <span className="px-2 py-0.5 rounded-full bg-life-soft text-life text-[10px]">
              {IS_MOCK_MODE ? '本地持久化演示库' : '已直连 FastAPI 后端'}
            </span>
          </div>
          <h1 className="text-xl font-bold text-ink mt-1">我的书桌 · 全站运维中心</h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {TABS.map(({ key, label, icon: Icon }) => (
            <Link
              key={key}
              to={`/desk/${key}`}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                activeTab === key
                  ? 'bg-ink text-canvas border-ink'
                  : 'bg-surface-solid/80 border-line text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </Link>
          ))}
          <Link
            to="/shelf"
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-line bg-surface-solid/80 text-xs text-muted hover:text-ink inline-flex items-center gap-1.5"
          >
            <Film className="w-3.5 h-3.5 text-explore" /> 私藏架({shelf.length})
          </Link>
          <Link
            to="/drop"
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-line bg-surface-solid/80 text-xs text-muted hover:text-ink inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5 text-life" /> 云中转
          </Link>
          <button
            type="button"
            onClick={() => {
              logout().catch((err) =>
                handleError(err instanceof Error ? `退出失败：${err.message}` : '退出登录失败，请检查网络后重试'),
              );
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-line text-xs text-muted hover:text-explore inline-flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> 退出
          </button>
        </div>
      </header>

      {/* 全站统计概览条 */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
        {[
          { label: '文章 / 储物间', count: entries.length, to: '/desk/write' },
          { label: '胶卷 / 照片', count: `${rolls.length}卷 · ${photos.length}张`, to: '/desk/photos' },
          { label: '日历安排', count: `${calendar.filter((c) => !c.is_done).length} 待办 / ${calendar.length}`, to: '/desk/calendar' },
          { label: '公私书签', count: resources.length, to: '/desk/resources' },
          { label: '兴趣私藏', count: shelf.length, to: '/shelf' },
          { label: '/now 焦点', count: `${profile?.now.focus.length ?? 0} 条`, to: '/desk/profile' },
        ].map((stat) => (
          <Link
            key={stat.label}
            to={stat.to}
            className="glass-card rounded-xl px-3.5 py-2.5 hover:border-life transition-colors"
          >
            <div className="text-[11px] text-muted truncate">{stat.label}</div>
            <div className="text-sm font-bold font-mono text-ink mt-0.5 tabular-nums">{stat.count}</div>
          </Link>
        ))}
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-life-soft border border-life/30 px-4 py-2.5 text-xs font-medium text-life flex items-center justify-between gap-2">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg('')} className="cursor-pointer shrink-0">
            关闭
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-explore-soft border border-explore/35 px-4 py-2.5 text-xs font-medium text-explore flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer shrink-0">
            关闭
          </button>
        </div>
      )}

      {activeTab === 'write' && (
        <DeskEntriesTab
          entries={entries}
          initialFilter={section === 'vault' ? 'vault' : 'all'}
          onChanged={handleSuccess}
          onError={handleError}
        />
      )}

      {activeTab === 'calendar' && (
        <InteractiveCalendar
          year={calYear}
          month={calMonth}
          selectedDate={calSelected}
          timeline={calTimeline}
          defaultMode="owner"
          onChangeMonth={(y, mVal, nextSel) => {
            setCalYear(y);
            setCalMonth(mVal);
            if (nextSel) setCalSelected(nextSel);
          }}
          onSelectDate={setCalSelected}
          onDataMutated={() => {
            refreshAll();
            refreshCalTimeline();
          }}
        />
      )}

      {activeTab === 'photos' && (
        <DeskPhotosTab rolls={rolls} photos={photos} onChanged={handleSuccess} onError={handleError} />
      )}

      {activeTab === 'resources' && (
        <DeskResourcesTab resources={resources} onChanged={handleSuccess} onError={handleError} />
      )}

      {activeTab === 'profile' && (
        <DeskProfileTab profile={profile} onChanged={handleSuccess} onError={handleError} />
      )}
    </m.div>
  );
}

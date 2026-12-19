import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { m } from 'motion/react';
import {
  Bookmark,
  Calendar,
  Camera,
  FileEdit,
  LogOut,
  UserCog,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { api, IS_MOCK_MODE } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';
import { DeskEntriesTab } from './DeskEntriesTab';
import { DeskPhotosTab } from './DeskPhotosTab';
import { DeskCalendarTab } from './DeskCalendarTab';
import { DeskResourcesTab } from './DeskResourcesTab';
import { DeskProfileTab } from './DeskProfileTab';
import type {
  OwnerCalendarItem,
  OwnerEntry,
  OwnerPhoto,
  OwnerPhotoRoll,
  OwnerResource,
  PublicProfile,
} from '@/types/api';

const TABS = [
  { key: 'write', label: '内容与储物间', icon: FileEdit },
  { key: 'photos', label: '摄影与胶卷', icon: Camera },
  { key: 'calendar', label: '日历与计划', icon: Calendar },
  { key: 'resources', label: '共享资源', icon: Bookmark },
  { key: 'profile', label: '名片与 /now', icon: UserCog },
] as const;

/**
 * 🔑 我的书桌（/desk/:section）——全量个人运维后台
 * 支持站主登录后对全站所有内容进行可视化增、删、改、公私切换与定时解锁管理。
 */
export default function DeskLayoutPage() {
  const { section = 'write' } = useParams();
  const { authenticated, loading, username, logout } = useAuth();

  const [entries, setEntries] = useState<OwnerEntry[]>([]);
  const [rolls, setRolls] = useState<OwnerPhotoRoll[]>([]);
  const [photos, setPhotos] = useState<OwnerPhoto[]>([]);
  const [calendar, setCalendar] = useState<OwnerCalendarItem[]>([]);
  const [resources, setResources] = useState<OwnerResource[]>([]);
  const [profile, setProfile] = useState<PublicProfile | null>(null);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const refreshAll = useCallback(() => {
    api.getOwnerEntries().then(setEntries).catch(() => {});
    api.getOwnerPhotoRolls().then(setRolls).catch(() => {});
    api.getOwnerPhotos().then(setPhotos).catch(() => {});
    api.getOwnerCalendar().then(setCalendar).catch(() => {});
    api.getOwnerResources().then(setResources).catch(() => {});
    api.getProfile().then(setProfile).catch(() => {});
  }, []);

  useEffect(() => {
    if (authenticated) refreshAll();
  }, [authenticated, refreshAll]);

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

  // 兼容旧路径 /desk/vault：直接进入内容管理并预筛「私人储物间」
  const activeTab = section === 'vault' ? 'write' : section;

  return (
    <m.div {...PAGE_TRANSITION} className="space-y-5">
      <header className="glass-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="text-explore font-semibold">OWNER OPS · 仅 {username} 可见</span>
            <span className="px-2 py-0.5 rounded-full bg-life-soft text-life text-[10px]">
              {IS_MOCK_MODE ? '本地持久化演示库（改动实时生效）' : '已直连 FastAPI 后端'}
            </span>
          </div>
          <h1 className="text-xl font-bold text-ink mt-1">我的书桌 · 全站内容运维中心</h1>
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
          <button
            type="button"
            onClick={() => logout()}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-line text-xs text-muted hover:text-explore inline-flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> 退出
          </button>
        </div>
      </header>

      {/* 全站统计概览条 */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
        {[
          { label: '文章 / 笔记 / 储物间', count: entries.length, to: '/desk/write' },
          { label: '胶卷 / 照片', count: `${rolls.length} 卷 · ${photos.length} 张`, to: '/desk/photos' },
          { label: '学习计划节点', count: `${calendar.filter((c) => !c.is_done).length} 待办 / ${calendar.length}`, to: '/desk/calendar' },
          { label: '共享资源条目', count: resources.length, to: '/desk/resources' },
          { label: '/now 近期焦点', count: `${profile?.now.focus.length ?? 0} 条`, to: '/desk/profile' },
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

      {activeTab === 'photos' && (
        <DeskPhotosTab rolls={rolls} photos={photos} onChanged={handleSuccess} onError={handleError} />
      )}

      {activeTab === 'calendar' && (
        <DeskCalendarTab calendar={calendar} onChanged={handleSuccess} onError={handleError} />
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

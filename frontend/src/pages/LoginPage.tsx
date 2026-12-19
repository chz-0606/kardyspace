import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'motion/react';
import { KeyRound, Lock } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { IS_MOCK_MODE } from '@/lib/api';
import { PAGE_TRANSITION } from '@/lib/motion';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [username, setUsername] = useState('kardy');
  const [password, setPassword] = useState(IS_MOCK_MODE ? 'demo-pass' : '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username, password);
      navigate('/desk/write', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请检查账号密码');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <m.div {...PAGE_TRANSITION} className="max-w-md mx-auto py-12">
      <div className="glass-card rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-explore-soft text-explore inline-flex items-center justify-center">
            <KeyRound className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-ink">进入我的书桌</h1>
            <p className="text-xs text-muted">仅站主单账号登录 · 不开放对外注册</p>
          </div>
        </div>

        {IS_MOCK_MODE && (
          <div className="rounded-xl bg-life-soft/70 border border-life/25 px-3.5 py-2.5 text-xs text-life">
            当前处于本地演示数据模式，直接点「登录」即可体验私人书桌全部交互。
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block space-y-1.5 text-xs">
            <span className="text-muted font-medium">站主账号</span>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface-solid px-3.5 py-2.5 text-sm text-ink outline-none focus:border-life"
            />
          </label>
          <label className="block space-y-1.5 text-xs">
            <span className="text-muted font-medium">密码</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface-solid px-3.5 py-2.5 text-sm text-ink outline-none focus:border-life"
            />
          </label>

          {error && <p className="text-xs text-explore font-medium">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[42px] rounded-xl bg-ink text-canvas text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer disabled:opacity-60"
          >
            <Lock className="w-4 h-4" /> {submitting ? '验证中...' : '解锁私人书桌'}
          </button>
        </form>
      </div>
    </m.div>
  );
}

import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto py-20 text-center space-y-4">
      <div className="w-14 h-14 mx-auto rounded-2xl bg-life-soft text-life inline-flex items-center justify-center">
        <Compass className="w-7 h-7" />
      </div>
      <h1 className="text-2xl font-bold text-ink">404 · 这个页面去逛街了</h1>
      <p className="text-sm text-muted">也许路径拼错了，或者这条内容已经被站主收起来了。</p>
      <Link
        to="/"
        className="inline-flex items-center justify-center min-h-[42px] px-5 py-2 rounded-xl bg-ink text-canvas text-sm font-semibold"
      >
        回到首页
      </Link>
    </div>
  );
}

import { useEffect, useState } from 'react';

/**
 * 独立东八区电子时钟组件
 * - 独立维护每秒定时器，彻底消除父级首页每秒整体重渲染
 */
export function LiveClock({ className = '' }: { className?: string }) {
  const [clockStr, setClockStr] = useState('');

  useEffect(() => {
    const updateClock = () => {
      setClockStr(
        new Date().toLocaleTimeString('zh-CN', {
          timeZone: 'Asia/Shanghai',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, []);

  return <span className={className}>UTC+8 · {clockStr || '--:--:--'}</span>;
}

import { useEffect, useState } from 'react';

/**
 * 全局 Ctrl+K / Cmd+K 搜索面板快捷键 Hook
 * 安全细节：当焦点处于输入框/编辑器内时，仅响应带修饰键的 Ctrl+K / Cmd+K，不劫持普通按键。
 */
export function useCommandPalette() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return { open, setOpen };
}

import { useEffect, useState } from 'react';

/**
 * 全局 Ctrl+K / Cmd+K 搜索面板快捷键 Hook
 * 安全细节：当焦点处于输入框/编辑器内时，仅响应带修饰键的 Ctrl+K / Cmd+K；开屏封面激活期间禁用全局快捷键。
 */
export function useCommandPalette(disabled = false) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (disabled) {
      setOpen(false);
      return;
    }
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
  }, [disabled]);

  return { open, setOpen };
}

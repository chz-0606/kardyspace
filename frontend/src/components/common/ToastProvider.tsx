import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { SPRING_SNAPPY } from '@/lib/motion';

type ToastTone = 'success' | 'error' | 'info';

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (opts: string | ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue>({ toast: () => {} });

/**
 * Sonner 风格触感操作反馈胶囊（支持撤销按钮与物理弹入）
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seqRef = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (input: string | ToastOptions) => {
      const opts: ToastOptions = typeof input === 'string' ? { message: input } : input;
      const id = seqRef.current++;
      const tone: ToastTone = opts.tone ?? 'success';
      setItems((prev) => [...prev.slice(-2), { ...opts, id, tone }]);
      const delay = opts.durationMs ?? (opts.actionLabel ? 4200 : 2800);
      window.setTimeout(() => dismiss(id), delay);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] flex flex-col items-center gap-2 pointer-events-none px-4 w-full max-w-md"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <m.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.95 }}
              transition={SPRING_SNAPPY}
              className="pointer-events-auto glass-card rounded-2xl px-4 py-2.5 shadow-xl flex items-center gap-2.5 text-xs font-medium text-ink border border-line/80 bg-surface-solid/95"
            >
              {item.tone === 'success' && <CheckCircle2 className="w-4 h-4 text-life shrink-0" />}
              {item.tone === 'error' && <AlertCircle className="w-4 h-4 text-explore shrink-0" />}
              {item.tone === 'info' && <Info className="w-4 h-4 text-sky-500 shrink-0" />}
              <span className="leading-snug">{item.message}</span>
              {item.actionLabel && item.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    item.onAction?.();
                    dismiss(item.id);
                  }}
                  className="ml-1 px-2.5 py-1 rounded-lg bg-life-soft text-life font-semibold hover:opacity-90 cursor-pointer shrink-0"
                >
                  {item.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="关闭提示"
                className="p-0.5 text-muted hover:text-ink cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </m.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

import { useEffect, useRef } from 'react';

/**
 * 晨光浅色流光渐变背景层（Mesh Gradient + 细腻点阵纹理 + 缓动光团 + 鼠标呼吸折射光晕）
 * - 即使在 1920px 宽屏上也能感受到通透立体的晨光渐变氛围，绝不死白
 * - 桌面端移动鼠标时在背景底层呈现极轻盈的折射柔光跟随（rAF + CSS 变量，零重渲染）
 * - 自动遵循 prefers-reduced-motion 与触屏设备跳过鼠标追踪
 */
export function AmbientGradientBg() {
  const cursorLayerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (coarse || reduced) return;

    let rafId = 0;
    const onMove = (e: PointerEvent) => {
      const { clientX, clientY } = e;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const el = cursorLayerRef.current;
        if (!el) return;
        el.style.setProperty('--bg-mx', `${clientX}px`);
        el.style.setProperty('--bg-my', `${clientY}px`);
        el.style.setProperty('--bg-mo', '1');
      });
    };
    const onLeave = () => {
      if (cursorLayerRef.current) {
        cursorLayerRef.current.style.setProperty('--bg-mo', '0');
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
      style={{ background: 'var(--mesh-gradient)' }}
    >
      {/* 细腻建筑点阵纹理，给浅色渐变增加高级纸张与工程精度感 */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(var(--dot-grid-color) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          maskImage: 'radial-gradient(ellipse 90% 80% at 50% 35%, black 55%, transparent 100%)',
        }}
      />

      {/* 全局鼠标柔光折射层（隔着磨砂玻璃产生通透流光反馈） */}
      <div
        ref={cursorLayerRef}
        className="absolute inset-0 transition-opacity duration-500 ease-out"
        style={{
          opacity: 'var(--bg-mo, 0)',
          background: 'var(--cursor-ambient)',
        }}
      />

      {/* 三团缓动柔光球 */}
      <div
        className="aura-blob absolute -top-28 -left-20 h-[36rem] w-[36rem] rounded-full blur-[110px]"
        style={{ background: 'var(--glow-orb-1)' }}
      />
      <div
        className="aura-blob absolute top-16 -right-24 h-[32rem] w-[34rem] rounded-full blur-[115px]"
        style={{ background: 'var(--glow-orb-2)', animationDelay: '-5s' }}
      />
      <div
        className="aura-blob absolute -bottom-36 left-1/3 h-[30rem] w-[38rem] rounded-full blur-[120px]"
        style={{ background: 'var(--glow-orb-3)', animationDelay: '-10s' }}
      />
    </div>
  );
}

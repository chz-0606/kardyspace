/**
 * 晨光浅色流光渐变背景层（Mesh Gradient + 细腻点阵纹理 + 缓动光团）
 * - 即使在 1920px 宽屏上也能感受到通透立体的晨光渐变氛围，绝不死白
 * - 自动遵循 prefers-reduced-motion 停止光团漂移
 */
export function AmbientGradientBg() {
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

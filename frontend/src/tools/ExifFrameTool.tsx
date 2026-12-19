import { useEffect, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';

/**
 * 极简摄影白边相框生成器（纯浏览器 Canvas 处理，照片绝不上传服务器）
 * - 支持拖选本地照片、自定义相机型号与拍摄参数铭牌、一键导出高清 PNG
 */
export default function ExifFrameTool() {
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [camera, setCamera] = useState('SONY A7C II');
  const [params, setParams] = useState('50mm · f/1.8 · 1/500s · ISO 100');
  const [caption, setCaption] = useState('Kardy · 2026.12');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgSrc) return;
    const img = new Image();
    img.onload = () => {
      const maxW = 1400;
      const scale = Math.min(1, maxW / img.width);
      const iw = Math.round(img.width * scale);
      const ih = Math.round(img.height * scale);
      const pad = Math.round(iw * 0.045);
      const footerH = Math.round(Math.max(88, iw * 0.1));

      canvas.width = iw + pad * 2;
      canvas.height = ih + pad + footerH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#fdfcf9';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, pad, pad, iw, ih);

      const baseY = pad + ih + Math.round(footerH * 0.56);
      ctx.fillStyle = '#182421';
      ctx.font = `700 ${Math.max(16, Math.round(iw * 0.022))}px ui-monospace, Consolas, monospace`;
      ctx.textAlign = 'left';
      ctx.fillText(camera, pad, baseY - 6);

      ctx.fillStyle = '#64748b';
      ctx.font = `500 ${Math.max(13, Math.round(iw * 0.016))}px ui-monospace, Consolas, monospace`;
      ctx.fillText(caption, pad, baseY + 18);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#334155';
      ctx.fillText(params, canvas.width - pad, baseY + 6);
    };
    img.src = imgSrc;
  }, [imgSrc, camera, params, caption]);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImgSrc(String(reader.result));
    reader.readAsDataURL(file);
  };

  const download = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = 'kardy-framed-photo.png';
    link.href = canvas.toDataURL('image/png', 0.95);
    link.click();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="block space-y-1 text-xs">
          <span className="text-muted">相机机身 / 品牌</span>
          <input
            value={camera}
            onChange={(e) => setCamera(e.target.value)}
            className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 font-mono text-ink"
          />
        </label>
        <label className="block space-y-1 text-xs">
          <span className="text-muted">拍摄参数</span>
          <input
            value={params}
            onChange={(e) => setParams(e.target.value)}
            className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 font-mono text-ink"
          />
        </label>
        <label className="block space-y-1 text-xs">
          <span className="text-muted">角落签名 / 日期</span>
          <input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 font-mono text-ink"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="min-h-[40px] px-4 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
          <Upload className="w-4 h-4" /> 选择本地相机照片（纯本地处理）
          <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
        </label>
        {imgSrc && (
          <button
            type="button"
            onClick={download}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-life-soft text-life border border-life/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> 导出带白边相框 PNG
          </button>
        )}
      </div>

      {imgSrc ? (
        <div className="rounded-2xl border border-line bg-surface-subtle p-4 flex justify-center">
          <canvas ref={canvasRef} className="max-w-full max-h-[480px] rounded-lg shadow-lg" />
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-line bg-surface-subtle/50 p-10 text-center text-xs text-muted">
          选择一张本地照片后，这里会立刻渲染白边相机相框预览（全程不经过服务器）。
        </div>
      )}
    </div>
  );
}

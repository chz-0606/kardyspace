import { useState } from 'react';
import { Camera, Film, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { api, IS_MOCK_MODE } from '@/lib/api';
import type { OwnerPhoto, OwnerPhotoRoll, Visibility } from '@/types/api';

interface DeskPhotosTabProps {
  rolls: OwnerPhotoRoll[];
  photos: OwnerPhoto[];
  onChanged: (msg: string) => void;
  onError: (msg: string) => void;
}

export function DeskPhotosTab({ rolls, photos, onChanged, onError }: DeskPhotosTabProps) {
  // 新建胶卷表单
  const [rollTitle, setRollTitle] = useState('');
  const [rollLocation, setRollLocation] = useState('');
  const [rollDate, setRollDate] = useState(new Date().toISOString().slice(0, 10));
  const [rollDesc, setRollDesc] = useState('');
  const [rollVisibility, setRollVisibility] = useState<Visibility>('public');

  // 上传照片表单
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [photoRollId, setPhotoRollId] = useState<string>('');
  const [seriesTag, setSeriesTag] = useState('');
  const [backNote, setBackNote] = useState('');
  const [dominantColor, setDominantColor] = useState<'warm' | 'blue' | 'green' | 'mono' | 'neutral'>('warm');
  const [focalLength, setFocalLength] = useState('50mm');
  const [aperture, setAperture] = useState('f/1.8');
  const [photoLocation, setPhotoLocation] = useState('');
  const [photoVisibility, setPhotoVisibility] = useState<Visibility>('public');
  const [featuredInFilm, setFeaturedInFilm] = useState(true);
  const [uploading, setUploading] = useState(false);

  // 编辑已有照片态
  const [editingPhoto, setEditingPhoto] = useState<OwnerPhoto | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const handleCreateRoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rollTitle.trim()) return;
    try {
      const created = await api.createOwnerPhotoRoll({
        title: rollTitle.trim(),
        location: rollLocation.trim(),
        shot_date: rollDate || null,
        description: rollDesc.trim(),
        visibility: rollVisibility,
      });
      setRollTitle('');
      setRollLocation('');
      setRollDesc('');
      onChanged(`已新建胶卷「${created.title}」`);
    } catch (err) {
      onError(err instanceof Error ? err.message : '新建胶卷失败');
    }
  };

  const handleDeleteRoll = async (roll: OwnerPhotoRoll) => {
    try {
      await api.deleteOwnerPhotoRoll(roll.id);
      onChanged(`已删除胶卷「${roll.title}」`);
    } catch (err) {
      onError(err instanceof Error ? err.message : '删除胶卷失败（请确认卷内没有照片）');
    }
  };

  const handleFileChange = (file: File | null) => {
    setSelectedFile(file);
    if (!file) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
  };

  const handleUploadPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      onError('请先选择一张相机照片文件');
      return;
    }
    setUploading(true);
    try {
      const media = await api.uploadMedia(selectedFile, photoVisibility);
      await api.createOwnerPhoto({
        media_id: media.id,
        title: seriesTag.trim() || selectedFile.name.replace(/\.[^.]+$/, ''),
        roll_id: photoRollId ? Number(photoRollId) : null,
        series_tag: seriesTag.trim() || '日常随拍',
        back_note: backNote.trim(),
        featured_in_film: featuredInFilm,
        visibility: photoVisibility,
        mock_preview: {
          thumb_url: media.thumb_url,
          display_url: media.display_url,
          width: media.width,
          height: media.height,
          dominant_color: dominantColor,
          exif_public: {
            camera: 'Sony A7C II',
            focal_length: focalLength.trim() || '50mm',
            aperture: aperture.trim() || 'f/1.8',
            location: photoLocation.trim() || undefined,
          },
        },
      });
      setSelectedFile(null);
      setPreviewUrl('');
      setSeriesTag('');
      setBackNote('');
      setPhotoLocation('');
      onChanged('照片已上传并入库暗房（自动生成缩略图并剥离 GPS 隐私）');
    } catch (err) {
      onError(err instanceof Error ? err.message : '上传照片失败');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEditPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPhoto) return;
    try {
      await api.updateOwnerPhoto(editingPhoto.id, {
        roll_id: editingPhoto.roll_id,
        series_tag: editingPhoto.series_tag,
        back_note: editingPhoto.back_note,
        visibility: editingPhoto.visibility,
        featured_in_film: editingPhoto.featured_in_film,
        dominant_color: editingPhoto.dominant_color,
      });
      setEditingPhoto(null);
      onChanged('已更新照片信息');
    } catch (err) {
      onError(err instanceof Error ? err.message : '更新照片失败');
    }
  };

  const handleDeletePhoto = async (id: number) => {
    try {
      await api.deleteOwnerPhoto(id);
      setConfirmDeleteId(null);
      if (editingPhoto?.id === id) setEditingPhoto(null);
      onChanged('已从暗房移除该照片');
    } catch (err) {
      onError(err instanceof Error ? err.message : '删除照片失败');
    }
  };

  return (
    <div className="space-y-6">
      {/* 上行：左上传新照片 + 右新建与管理胶卷 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 上传照片 */}
        <form onSubmit={handleUploadPhoto} className="lg:col-span-7 glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink inline-flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-life" /> 上传新照片到摄影暗房
              </h2>
              <p className="text-xs text-muted mt-0.5">
                {IS_MOCK_MODE
                  ? '演示模式：本地自动压缩画幅并持久保存，立即在首页和摄影暗房生效。'
                  : '真实后端模式：自动串行生成 WebP 缩略图/展示图，纠正 EXIF 旋转并剥离 GPS。'}
              </p>
            </div>
          </div>

          <label className="block rounded-2xl border-2 border-dashed border-line hover:border-life bg-surface-subtle/60 p-4 text-center cursor-pointer transition-colors">
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              className="hidden"
            />
            {previewUrl ? (
              <div className="flex flex-col sm:flex-row items-center gap-4 text-left">
                <img src={previewUrl} alt="预览" className="w-36 h-24 object-cover rounded-xl border border-line" />
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-ink">{selectedFile?.name}</div>
                  <div className="text-muted">点击此处重新选择照片文件</div>
                </div>
              </div>
            ) : (
              <div className="py-4 space-y-1.5">
                <Camera className="w-6 h-6 text-life mx-auto" />
                <div className="text-xs font-semibold text-ink">点击选择本地相机照片（JPG / PNG / WebP）</div>
                <div className="text-[11px] text-muted">自动保留横竖构图比例，不裁切</div>
              </div>
            )}
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-muted">所属胶卷</span>
              <select
                value={photoRollId}
                onChange={(e) => setPhotoRollId(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              >
                <option value="">单张散片（不归卷）</option>
                {rolls.map((r) => (
                  <option key={r.id} value={String(r.id)}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-muted">系列标签</span>
              <input
                value={seriesTag}
                onChange={(e) => setSeriesTag(e.target.value)}
                placeholder="例如：校园黄昏 / 扫街"
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              />
            </label>

            <label className="space-y-1">
              <span className="text-muted">可见性</span>
              <select
                value={photoVisibility}
                onChange={(e) => setPhotoVisibility(e.target.value as Visibility)}
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              >
                <option value="public">公开展示</option>
                <option value="private">仅自己可见</option>
              </select>
            </label>
          </div>

          {IS_MOCK_MODE && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-muted">色系归类</span>
                <select
                  value={dominantColor}
                  onChange={(e) => setDominantColor(e.target.value as typeof dominantColor)}
                  className="w-full rounded-xl border border-line bg-surface-solid px-2.5 py-2 text-ink"
                >
                  <option value="warm">暖色黄昏</option>
                  <option value="blue">蓝调冷色</option>
                  <option value="green">自然绿意</option>
                  <option value="mono">黑白影调</option>
                  <option value="neutral">中性灰调</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-muted">焦段</span>
                <input
                  value={focalLength}
                  onChange={(e) => setFocalLength(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-solid px-2.5 py-2 font-mono text-ink"
                />
              </label>
              <label className="space-y-1">
                <span className="text-muted">光圈</span>
                <input
                  value={aperture}
                  onChange={(e) => setAperture(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-solid px-2.5 py-2 font-mono text-ink"
                />
              </label>
              <label className="space-y-1">
                <span className="text-muted">拍摄地点</span>
                <input
                  value={photoLocation}
                  onChange={(e) => setPhotoLocation(e.target.value)}
                  placeholder="校园西河堤"
                  className="w-full rounded-xl border border-line bg-surface-solid px-2.5 py-2 text-ink"
                />
              </label>
            </div>
          )}

          <textarea
            rows={2}
            value={backNote}
            onChange={(e) => setBackNote(e.target.value)}
            placeholder="照片背面手记（点击灯箱「翻看背面」时展示的拍摄故事）"
            className="w-full rounded-xl border border-line bg-surface-solid p-3 text-xs text-ink"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={featuredInFilm}
                onChange={(e) => setFeaturedInFilm(e.target.checked)}
                className="accent-life"
              />
              入选时间轴精选胶片
            </label>
            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
            >
              {uploading ? '处理并入库中...' : '上传并发布到暗房'}
            </button>
          </div>
        </form>

        {/* 胶卷管理 */}
        <div className="lg:col-span-5 glass-card rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-ink inline-flex items-center gap-1.5">
            <Film className="w-4 h-4 text-explore" /> 胶卷管理（{rolls.length}）
          </h2>

          <form onSubmit={handleCreateRoll} className="space-y-2.5 text-xs pb-4 border-b border-line">
            <input
              required
              value={rollTitle}
              onChange={(e) => setRollTitle(e.target.value)}
              placeholder="新建胶卷标题（如：卷 #09 · 冬日银杏与晚风）"
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={rollLocation}
                onChange={(e) => setRollLocation(e.target.value)}
                placeholder="地点（如：校园南门）"
                className="rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              />
              <input
                type="date"
                value={rollDate}
                onChange={(e) => setRollDate(e.target.value)}
                className="rounded-xl border border-line bg-surface-solid px-3 py-2 font-mono text-ink"
              />
            </div>
            <div className="flex gap-2">
              <input
                value={rollDesc}
                onChange={(e) => setRollDesc(e.target.value)}
                placeholder="一句话胶卷说明（选填）"
                className="flex-1 rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              />
              <select
                value={rollVisibility}
                onChange={(e) => setRollVisibility(e.target.value as Visibility)}
                className="rounded-xl border border-line bg-surface-solid px-2.5 py-2 text-ink"
              >
                <option value="public">公开</option>
                <option value="private">私密</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full min-h-[36px] rounded-xl bg-life-soft text-life border border-life/30 font-semibold inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" /> 新建胶卷
            </button>
          </form>

          <div className="space-y-2 max-h-[240px] overflow-y-auto">
            {rolls.map((r) => {
              const count = photos.filter((p) => p.roll_id === r.id).length;
              return (
                <div
                  key={r.id}
                  className="rounded-xl border border-line bg-surface-solid/80 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-ink truncate">{r.title}</div>
                    <div className="text-[11px] font-mono text-muted">
                      {r.shot_date || '无日期'} · {count} 张 · {r.visibility === 'public' ? '公开' : '私密'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteRoll(r)}
                    className="shrink-0 text-[11px] text-muted hover:text-explore inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 删除
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 编辑弹窗/面板 */}
      {editingPhoto && (
        <form onSubmit={handleSaveEditPhoto} className="glass-card rounded-2xl p-5 border-2 border-life/50 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink">编辑照片 #{editingPhoto.id}</h3>
            <button
              type="button"
              onClick={() => setEditingPhoto(null)}
              className="text-xs text-muted hover:text-ink cursor-pointer"
            >
              取消
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-muted">系列标签</span>
              <input
                value={editingPhoto.series_tag}
                onChange={(e) => setEditingPhoto({ ...editingPhoto, series_tag: e.target.value })}
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              />
            </label>
            <label className="space-y-1">
              <span className="text-muted">所属胶卷</span>
              <select
                value={editingPhoto.roll_id ? String(editingPhoto.roll_id) : ''}
                onChange={(e) =>
                  setEditingPhoto({ ...editingPhoto, roll_id: e.target.value ? Number(e.target.value) : null })
                }
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              >
                <option value="">单张散片</option>
                {rolls.map((r) => (
                  <option key={r.id} value={String(r.id)}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-muted">可见性</span>
              <select
                value={editingPhoto.visibility}
                onChange={(e) => setEditingPhoto({ ...editingPhoto, visibility: e.target.value as Visibility })}
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              >
                <option value="public">公开展示</option>
                <option value="private">仅自己可见</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={editingPhoto.featured_in_film}
                onChange={(e) => setEditingPhoto({ ...editingPhoto, featured_in_film: e.target.checked })}
                className="accent-life"
              />
              入选精选胶片
            </label>
          </div>
          <textarea
            rows={2}
            value={editingPhoto.back_note}
            onChange={(e) => setEditingPhoto({ ...editingPhoto, back_note: e.target.value })}
            placeholder="照片背面手记..."
            className="w-full rounded-xl border border-line bg-surface-solid p-3 text-xs text-ink"
          />
          <button
            type="submit"
            className="min-h-[36px] px-4 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer"
          >
            保存照片改动
          </button>
        </form>
      )}

      {/* 底部：全部照片库管理 */}
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-ink">已入库照片（{photos.length} 张 · 支持编辑与删除）</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
          {photos.map((p) => {
            const roll = rolls.find((r) => r.id === p.roll_id);
            return (
              <div key={p.id} className="rounded-xl border border-line bg-surface-solid/85 overflow-hidden flex flex-col">
                <div className="aspect-[16/10] overflow-hidden shrink-0 bg-slate-900 relative">
                  <img src={p.thumb_url} alt={p.series_tag || p.title} className="w-full h-full object-cover" />
                  <span
                    className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-semibold backdrop-blur-md ${
                      p.visibility === 'public' ? 'bg-black/60 text-emerald-300' : 'bg-black/75 text-amber-300'
                    }`}
                  >
                    {p.visibility === 'public' ? '公开' : '私密'}
                  </span>
                </div>
                <div className="p-3 space-y-2 flex-1 flex flex-col justify-between text-xs">
                  <div>
                    <div className="font-bold text-ink truncate">{p.series_tag || p.title}</div>
                    <div className="text-[11px] text-muted truncate">{roll?.title || '散片'}</div>
                    {p.back_note && <p className="text-[11px] text-muted line-clamp-2 mt-1">{p.back_note}</p>}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-line/60">
                    <button
                      type="button"
                      onClick={() => setEditingPhoto(p)}
                      className="text-life font-semibold inline-flex items-center gap-1 cursor-pointer hover:underline"
                    >
                      <Pencil className="w-3 h-3" /> 编辑
                    </button>
                    {confirmDeleteId === p.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeletePhoto(p.id)}
                          className="px-2 py-0.5 rounded bg-explore text-white text-[11px] font-semibold cursor-pointer"
                        >
                          确认删除
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[11px] text-muted cursor-pointer"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(p.id)}
                        className="text-muted hover:text-explore inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> 删除
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

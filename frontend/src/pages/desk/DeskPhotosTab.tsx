import { useEffect, useState } from 'react';
import { Camera, Film, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { api, IS_MOCK_MODE } from '@/lib/api';
import { getTodayIso } from '@/lib/date';
import type { OwnerPhoto, OwnerPhotoRoll, Visibility } from '@/types/api';

interface DeskPhotosTabProps {
  rolls: OwnerPhotoRoll[];
  photos: OwnerPhoto[];
  onChanged: (msg: string) => void;
  onError: (msg: string) => void;
}

/**
 * 暗房摄影与胶卷全量运维（v2）
 * - 支持多选图片单张顺序排队上传（带进度条与 25MB 预检、释放 ObjectURL、不泄露原始文件名）
 * - 支持编辑已有胶卷（标题/地点/日期/封面/公开状态）+ 删卷二次确认
 * - 站主私密照片经 /api/owner/media/{id}/thumb 鉴权预览，绝不 404，并展示最终有效公开态
 */
export function DeskPhotosTab({ rolls, photos, onChanged, onError }: DeskPhotosTabProps) {
  // 新建/编辑胶卷表单
  const [editingRollId, setEditingRollId] = useState<number | null>(null);
  const [rollTitle, setRollTitle] = useState('');
  const [rollLocation, setRollLocation] = useState('');
  const [rollDate, setRollDate] = useState(getTodayIso());
  const [rollDesc, setRollDesc] = useState('');
  const [rollVisibility, setRollVisibility] = useState<Visibility>('public');
  const [rollCoverPhotoId, setRollCoverPhotoId] = useState<string>('');
  const [confirmDeleteRollId, setConfirmDeleteRollId] = useState<number | null>(null);

  // 批量顺序上传表单
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [photoRollId, setPhotoRollId] = useState<string>('');
  const [seriesTag, setSeriesTag] = useState('');
  const [backNote, setBackNote] = useState('');
  const [dominantColor, setDominantColor] = useState<'warm' | 'blue' | 'green' | 'mono' | 'neutral'>('warm');
  const [focalLength, setFocalLength] = useState('50mm');
  const [aperture, setAperture] = useState('f/1.8');
  const [photoLocation, setPhotoLocation] = useState('');
  const [photoVisibility, setPhotoVisibility] = useState<Visibility>('public');
  const [featuredInFilm, setFeaturedInFilm] = useState(true);
  const [uploadProgress, setUploadProgress] = useState<string>('');

  // 编辑已有照片态
  const [editingPhoto, setEditingPhoto] = useState<OwnerPhoto | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // 释放 ObjectURL 防止内存泄漏
  useEffect(() => {
    return () => {
      previewUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [previewUrls]);

  const resetRollForm = () => {
    setEditingRollId(null);
    setRollTitle('');
    setRollLocation('');
    setRollDate(getTodayIso());
    setRollDesc('');
    setRollVisibility('public');
    setRollCoverPhotoId('');
  };

  const loadRollForEdit = (r: OwnerPhotoRoll) => {
    setEditingRollId(r.id);
    setRollTitle(r.title);
    setRollLocation(r.location);
    setRollDate(r.shot_date ? r.shot_date.slice(0, 10) : getTodayIso());
    setRollDesc(r.description);
    setRollVisibility(r.visibility);
    setRollCoverPhotoId(r.cover_photo_id ? String(r.cover_photo_id) : '');
  };

  const handleSaveRoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rollTitle.trim()) return;
    try {
      const payload = {
        title: rollTitle.trim(),
        location: rollLocation.trim(),
        shot_date: rollDate || null,
        description: rollDesc.trim(),
        visibility: rollVisibility,
        cover_photo_id: rollCoverPhotoId ? Number(rollCoverPhotoId) : null,
      };
      if (editingRollId) {
        await api.updateOwnerPhotoRoll(editingRollId, payload);
        onChanged(`已更新胶卷「${payload.title}」`);
      } else {
        await api.createOwnerPhotoRoll(payload);
        onChanged(`已新建胶卷「${payload.title}」`);
      }
      resetRollForm();
    } catch (err) {
      onError(err instanceof Error ? err.message : '保存胶卷失败');
    }
  };

  const handleDeleteRoll = async (roll: OwnerPhotoRoll) => {
    try {
      await api.deleteOwnerPhotoRoll(roll.id);
      setConfirmDeleteRollId(null);
      if (editingRollId === roll.id) resetRollForm();
      onChanged(`已删除胶卷「${roll.title}」`);
    } catch (err) {
      onError(err instanceof Error ? err.message : '删除胶卷失败（请先移出卷内照片）');
    }
  };

  const handleFilesChange = (files: FileList | null) => {
    previewUrls.forEach((u) => URL.revokeObjectURL(u));
    if (!files || files.length === 0) {
      setSelectedFiles([]);
      setPreviewUrls([]);
      return;
    }
    const list = Array.from(files);
    const oversized = list.find((f) => f.size > 25 * 1024 * 1024);
    if (oversized) {
      setSelectedFiles([]);
      setPreviewUrls([]);
      onError(`「${oversized.name}」超过 25 MB 上限，已清空待传队列，请压缩后重选`);
      return;
    }
    setSelectedFiles(list);
    setPreviewUrls(list.slice(0, 4).map((f) => URL.createObjectURL(f)));
  };

  const handleUploadPhotos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0) {
      onError('请先选择至少一张 JPG / PNG / WebP 照片');
      return;
    }
    const chosenRoll = rolls.find((r) => String(r.id) === photoRollId);
    const totalCount = selectedFiles.length;
    const remaining = [...selectedFiles];
    let successCount = 0;
    try {
      while (remaining.length > 0) {
        const f = remaining[0];
        setUploadProgress(`正在串行处理第 ${successCount + 1} / ${totalCount} 张...`);
        const media = await api.uploadMedia(f, photoVisibility, 'photo');
        // 修复 P1-5：绝不拿本地原始文件名当公开标题，防隐私泄露
        const safeTitle = seriesTag.trim() || chosenRoll?.title || '光影切片';
        await api.createOwnerPhoto({
          media_id: media.id,
          title: safeTitle,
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
              camera: 'Camera',
              focal_length: focalLength.trim() || '50mm',
              aperture: aperture.trim() || 'f/1.8',
              location: photoLocation.trim() || undefined,
            },
          },
        });
        remaining.shift();
        successCount += 1;
      }
      previewUrls.forEach((u) => URL.revokeObjectURL(u));
      setSelectedFiles([]);
      setPreviewUrls([]);
      setSeriesTag('');
      setBackNote('');
      setPhotoLocation('');
      onChanged(`已顺序入库 ${successCount} 张照片（自动生成 WebP 派生图并剥离 GPS 隐私）`);
    } catch (err) {
      previewUrls.forEach((u) => URL.revokeObjectURL(u));
      setSelectedFiles(remaining);
      setPreviewUrls(remaining.slice(0, 4).map((f) => URL.createObjectURL(f)));
      if (successCount > 0) {
        onChanged(`已成功入库前 ${successCount} 张；剩余 ${remaining.length} 张留在队列可继续重试`);
      }
      onError(
        `已完成 ${successCount} / ${totalCount} 张（剩余 ${remaining.length} 张未传）；失败原因：${
          err instanceof Error ? err.message : '上传中断'
        }`,
      );
    } finally {
      setUploadProgress('');
    }
  };

  const handleSaveEditPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPhoto) return;
    try {
      await api.updateOwnerPhoto(editingPhoto.id, {
        title: editingPhoto.title,
        roll_id: editingPhoto.roll_id,
        series_tag: editingPhoto.series_tag,
        back_note: editingPhoto.back_note,
        visibility: editingPhoto.visibility,
        featured_in_film: editingPhoto.featured_in_film,
        dominant_color: editingPhoto.dominant_color,
      });
      setEditingPhoto(null);
      onChanged('已更新照片信息与可见性');
    } catch (err) {
      onError(err instanceof Error ? err.message : '更新照片失败');
    }
  };

  const handleDeletePhoto = async (id: number) => {
    try {
      await api.deleteOwnerPhoto(id);
      setConfirmDeleteId(null);
      if (editingPhoto?.id === id) setEditingPhoto(null);
      onChanged('已从暗房移除该照片（原公开直链已同步失效）');
    } catch (err) {
      onError(err instanceof Error ? err.message : '删除照片失败');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 左侧：支持多图顺序上传 */}
        <form onSubmit={handleUploadPhotos} className="lg:col-span-7 glass-card rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-ink inline-flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-life" /> 上传照片到暗房（支持多选顺序队列）
            </h2>
            <p className="text-xs text-muted mt-0.5">
              仅接受静态 JPG / PNG / WebP（单张 ≤ 25 MB），绝不暴露原始本地文件名。
            </p>
          </div>

          <label className="block rounded-2xl border-2 border-dashed border-line hover:border-life bg-surface-subtle/60 p-4 text-center cursor-pointer transition-colors">
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleFilesChange(e.target.files)}
              className="hidden"
            />
            {selectedFiles.length > 0 ? (
              <div className="space-y-2">
                <div className="flex flex-wrap justify-center gap-2">
                  {previewUrls.map((u, idx) => (
                    <img key={idx} src={u} alt="预览" className="w-24 h-16 object-cover rounded-xl border border-line" />
                  ))}
                </div>
                <div className="text-xs font-bold text-ink">
                  已选中 {selectedFiles.length} 张图片（点击重新选择）
                </div>
              </div>
            ) : (
              <div className="py-4 space-y-1.5">
                <Camera className="w-6 h-6 text-life mx-auto" />
                <div className="text-xs font-semibold text-ink">点击选择单张或多张相机照片</div>
                <div className="text-[11px] text-muted">自动保留横竖画幅比例，后台单任务串行处理防爆内存</div>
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
              <span className="text-muted">系列标签 / 公开名称</span>
              <input
                value={seriesTag}
                onChange={(e) => setSeriesTag(e.target.value)}
                placeholder="例如：冬日黄昏 / 街头光影"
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
                  <option value="neutral">清透中性</option>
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
                  placeholder="西河堤"
                  className="w-full rounded-xl border border-line bg-surface-solid px-2.5 py-2 text-ink"
                />
              </label>
            </div>
          )}

          <textarea
            rows={2}
            value={backNote}
            onChange={(e) => setBackNote(e.target.value)}
            placeholder="照片背面手记（点击灯箱「翻看背面」时展示）"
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
              disabled={Boolean(uploadProgress) || selectedFiles.length === 0}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
            >
              {uploadProgress || (selectedFiles.length > 0 ? `顺序上传 ${selectedFiles.length} 张照片` : '请先选择照片')}
            </button>
          </div>
        </form>

        {/* 右侧：胶卷新建、编辑与二次确认删除 */}
        <div className="lg:col-span-5 glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink inline-flex items-center gap-1.5">
              <Film className="w-4 h-4 text-explore" /> {editingRollId ? '编辑胶卷' : `胶卷管理（${rolls.length}）`}
            </h2>
            {editingRollId && (
              <button type="button" onClick={resetRollForm} className="text-xs text-muted hover:text-ink cursor-pointer">
                取消编辑
              </button>
            )}
          </div>

          <form onSubmit={handleSaveRoll} className="space-y-2.5 text-xs pb-4 border-b border-line">
            <input
              required
              value={rollTitle}
              onChange={(e) => setRollTitle(e.target.value)}
              placeholder="胶卷标题（如：卷 #09 · 冬日银杏与晚风）"
              className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={rollLocation}
                onChange={(e) => setRollLocation(e.target.value)}
                placeholder="地点"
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
                placeholder="一句话说明（选填）"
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
            {editingRollId && (
              <select
                value={rollCoverPhotoId}
                onChange={(e) => setRollCoverPhotoId(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-solid px-3 py-2 text-ink"
              >
                <option value="">自动选取卷内首张公开照片作为封面</option>
                {photos
                  .filter((p) => p.roll_id === editingRollId)
                  .map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      封面指定：#{p.id} {p.series_tag || p.title}
                    </option>
                  ))}
              </select>
            )}
            <button
              type="submit"
              className="w-full min-h-[36px] rounded-xl bg-life-soft text-life border border-life/30 font-semibold inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" /> {editingRollId ? '保存胶卷修改' : '新建胶卷'}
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
                      {r.shot_date?.slice(0, 10) || '无日期'} · {count} 张 · {r.visibility === 'public' ? '公开' : '私密'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => loadRollForEdit(r)}
                      className="text-life hover:underline cursor-pointer"
                    >
                      编辑
                    </button>
                    {confirmDeleteRollId === r.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDeleteRoll(r)}
                          className="px-2 py-0.5 rounded bg-explore text-white text-[11px] font-semibold cursor-pointer"
                        >
                          确认删除
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRollId(null)}
                          className="text-[11px] text-muted cursor-pointer"
                        >
                          取消
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRollId(r.id)}
                        className="text-muted hover:text-explore cursor-pointer"
                      >
                        删除
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 编辑照片弹窗面板 */}
      {editingPhoto && (
        <form onSubmit={handleSaveEditPhoto} className="glass-card rounded-2xl p-5 border-2 border-life/50 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink">编辑照片 #{editingPhoto.id}</h3>
            <button type="button" onClick={() => setEditingPhoto(null)} className="text-xs text-muted hover:text-ink cursor-pointer">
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
              <span className="text-muted">可见性（改公开自动联动媒体）</span>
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

      {/* 底部：照片库管理网格 */}
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-ink">已入库照片（{photos.length} 张 · 私密图仅站主可预览）</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
          {photos.map((p) => {
            const roll = rolls.find((r) => r.id === p.roll_id);
            const effPublic = p.effective_public ?? (p.visibility === 'public' && (!roll || roll.visibility === 'public'));
            return (
              <div key={p.id} className="rounded-xl border border-line bg-surface-solid/85 overflow-hidden flex flex-col">
                <div className="aspect-[16/10] overflow-hidden shrink-0 bg-surface-subtle relative">
                  <img src={p.thumb_url} alt={p.series_tag || p.title} className="w-full h-full object-cover" />
                  <span
                    className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-semibold backdrop-blur-md ${
                      effPublic ? 'bg-black/60 text-emerald-300' : 'bg-black/75 text-amber-300'
                    }`}
                  >
                    {effPublic ? '对外公开' : p.visibility === 'public' ? '所在胶卷私密' : '仅自己可见'}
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

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Loader2, RefreshCw, Shuffle, Sparkles, X } from 'lucide-react';
import { base64ToBlobUrl, ferrofinApi, formatError, toDataUri } from '../api/client';
import { computeShuffleExcludes, formatBytes } from '../api/format';
import type {
  CoverCatalogDto,
  CoverGenerateRequestDto,
  CoverGenerateResultDto,
} from '../api/types';

export interface CoverTargetLibrary {
  id: string;
  name: string;
}

interface CoverGeneratorSheetProps {
  open: boolean;
  libraries: CoverTargetLibrary[];
  initialLibraryId?: string;
  onClose: () => void;
  onApplied: (libraryId: string) => void;
}

const DEFAULT_CFG: CoverGenerateRequestDto = {
  StyleIndex: 1,
  Animated: true,
  AnimationFormat: 'webp',
  AnimationDuration: 10,
  AnimationFps: 12,
  TitleZh: '',
  TitleEn: '',
  MainFont: 'auto',
  SubFont: 'auto',
  AccentColor: '',
  BlurSize: 50,
  ColorRatio: 0.8,
  AutoRotateDays: 0,
};

const AUTO_ROTATE_OPTIONS: { days: number; label: string }[] = [
  { days: 0, label: '关闭' },
  { days: 1, label: '1天一次' },
  { days: 3, label: '3天一次' },
  { days: 7, label: '7天一次' },
  { days: 30, label: '30天一次' },
];

function formatDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatNextRotation(lastIso: string | undefined, days: number): string {
  if (!lastIso || days <= 0) return '';
  const d = new Date(lastIso);
  if (Number.isNaN(d.getTime())) return '';
  return formatDateTime(new Date(d.getTime() + days * 86_400_000).toISOString());
}

function nextRandomSeed(): number {
  return Math.floor(Math.random() * 2_000_000_000) + 1;
}

export function CoverGeneratorSheet({
  open,
  libraries,
  initialLibraryId,
  onClose,
  onApplied,
}: CoverGeneratorSheetProps) {
  const [libId, setLibId] = useState('');
  const [catalog, setCatalog] = useState<CoverCatalogDto | null>(null);
  const [cfg, setCfg] = useState<CoverGenerateRequestDto>(DEFAULT_CFG);
  const [rendering, setRendering] = useState<'preview' | 'generate' | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [result, setResult] = useState<CoverGenerateResultDto | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'blob' | 'data'>('blob');
  const [imgError, setImgError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const seenIdsRef = useRef<string[]>([]);
  const wasOpenRef = useRef(false);
  const modalBodyRef = useRef<HTMLDivElement | null>(null);

  const activeLib = useMemo(
    () => libraries.find((l) => l.id === libId) || libraries[0],
    [libraries, libId]
  );

  const activeStyle = useMemo(
    () => catalog?.Styles.find((s) => s.Index === cfg.StyleIndex) || catalog?.Styles[0] || null,
    [catalog, cfg.StyleIndex]
  );

  // Only initialize target library on open transition so background list refreshes never wipe preview.
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setLibId(initialLibraryId || libraries[0]?.id || '');
      setResult(null);
      setPreviewSrc(null);
      setImgError(null);
      setError(null);
      setNotice(null);
      seenIdsRef.current = [];
    }
    wasOpenRef.current = open;
  }, [open, initialLibraryId, libraries]);

  // Decode Base64 result into a native Blob URL (with automatic fallback to data: URI).
  useEffect(() => {
    if (!result?.DataBase64) {
      setPreviewSrc(null);
      setImgError(null);
      return;
    }
    setImgError(null);
    if (previewMode === 'blob') {
      try {
        const blobUrl = base64ToBlobUrl(result.MimeType, result.DataBase64);
        setPreviewSrc(blobUrl);
        return () => {
          URL.revokeObjectURL(blobUrl);
        };
      } catch {
        setPreviewMode('data');
        setPreviewSrc(toDataUri(result.MimeType, result.DataBase64));
        return undefined;
      }
    }
    setPreviewSrc(toDataUri(result.MimeType, result.DataBase64));
    return undefined;
  }, [result, previewMode]);

  useEffect(() => {
    if (!open || catalog) return;
    let cancelled = false;
    ferrofinApi
      .get<CoverCatalogDto>('/Ferrofin/LibraryCover/Styles')
      .then((data) => {
        if (!cancelled) setCatalog(data);
      })
      .catch((err) => {
        if (!cancelled) setError(`加载封面风格失败：${formatError(err)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [open, catalog]);

  useEffect(() => {
    if (!open || !libId) return;
    let cancelled = false;
    setResult(null);
    setError(null);
    setNotice(null);
    seenIdsRef.current = [];
    ferrofinApi
      .get<CoverGenerateRequestDto>(`/Ferrofin/LibraryCover/${encodeURIComponent(libId)}/Config`)
      .then((saved) => {
        if (!cancelled) {
          setCfg({
            ...DEFAULT_CFG,
            ...saved,
            TitleZh: saved.TitleZh ?? '',
            TitleEn: saved.TitleEn ?? '',
            AccentColor: saved.AccentColor ?? '',
            AutoRotateDays: saved.AutoRotateDays ?? 0,
            LastRotatedAt: saved.LastRotatedAt,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setCfg(DEFAULT_CFG);
      });
    return () => {
      cancelled = true;
    };
  }, [open, libId]);

  const runRender = useCallback(
    async (action: 'preview' | 'generate', opts?: { seed?: number; shuffle?: boolean }) => {
      if (!libId) return;
      setRendering(action);
      setError(null);
      setNotice(null);
      try {
        let excludeItemIds: string[] | undefined;
        let pinItemIds: string[] | undefined;

        if (opts?.shuffle) {
          const lastBatch = result?.SampledItemIds ?? [];
          seenIdsRef.current = computeShuffleExcludes(
            seenIdsRef.current,
            lastBatch,
            result?.PoolCount ?? 0
          );
          excludeItemIds = seenIdsRef.current;
        } else if (result?.SampledItemIds && result.SampledItemIds.length > 0) {
          pinItemIds = result.SampledItemIds;
        }

        const payload: CoverGenerateRequestDto = {
          StyleIndex: cfg.StyleIndex,
          Animated: cfg.Animated,
          AnimationFormat: cfg.AnimationFormat,
          AnimationDuration: cfg.AnimationDuration,
          AnimationFps: cfg.AnimationFps,
          MainFont: cfg.MainFont || 'auto',
          SubFont: cfg.SubFont || 'auto',
          BlurSize: cfg.BlurSize,
          ColorRatio: cfg.ColorRatio,
          AutoRotateDays: cfg.AutoRotateDays ?? 0,
        };
        if (cfg.TitleZh?.trim()) payload.TitleZh = cfg.TitleZh.trim();
        if (cfg.TitleEn?.trim()) payload.TitleEn = cfg.TitleEn.trim();
        if (cfg.AccentColor?.trim()) payload.AccentColor = cfg.AccentColor.trim();
        const seed = opts?.seed ?? cfg.Seed;
        if (seed !== undefined) payload.Seed = seed;
        if (excludeItemIds && excludeItemIds.length > 0) payload.ExcludeItemIds = excludeItemIds;
        if (pinItemIds && pinItemIds.length > 0) payload.PinItemIds = pinItemIds;

        const endpoint = action === 'preview' ? 'Preview' : 'Generate';
        const data = await ferrofinApi.post<CoverGenerateResultDto>(
          `/Ferrofin/LibraryCover/${encodeURIComponent(libId)}/${endpoint}`,
          payload,
          { timeoutMs: 180_000 }
        );

        if (data.SampledItemIds && data.SampledItemIds.length > 0) {
          seenIdsRef.current = Array.from(new Set([...seenIdsRef.current, ...data.SampledItemIds]));
        }
        setPreviewMode('blob');
        setImgError(null);
        setResult(data);
        setCfg((prev) => ({
          ...prev,
          Seed: data.Seed,
          ...(action === 'generate' && data.Applied ? { LastRotatedAt: new Date().toISOString() } : {}),
        }));
        modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        if (action === 'generate' && data.Applied) {
          setNotice(
            `已应用「${data.StyleName}」${data.Animated ? '动态' : '静态'}封面（${data.MimeType
              .replace('image/', '')
              .toUpperCase()} · ${formatBytes(data.SizeBytes)}）`
          );
          onApplied(libId);
        }
      } catch (err) {
        setError(formatError(err));
      } finally {
        setRendering(null);
      }
    },
    [libId, cfg, result, onApplied]
  );

  const saveSchedule = useCallback(async () => {
    if (!libId) return;
    setSavingSchedule(true);
    setError(null);
    setNotice(null);
    try {
      const payload: CoverGenerateRequestDto = {
        StyleIndex: cfg.StyleIndex,
        Animated: cfg.Animated,
        AnimationFormat: cfg.AnimationFormat,
        AnimationDuration: cfg.AnimationDuration,
        AnimationFps: cfg.AnimationFps,
        MainFont: cfg.MainFont || 'auto',
        SubFont: cfg.SubFont || 'auto',
        BlurSize: cfg.BlurSize,
        ColorRatio: cfg.ColorRatio,
        AutoRotateDays: cfg.AutoRotateDays ?? 0,
      };
      if (cfg.TitleZh?.trim()) payload.TitleZh = cfg.TitleZh.trim();
      if (cfg.TitleEn?.trim()) payload.TitleEn = cfg.TitleEn.trim();
      if (cfg.AccentColor?.trim()) payload.AccentColor = cfg.AccentColor.trim();
      if (cfg.Seed !== undefined) payload.Seed = cfg.Seed;

      const saved = await ferrofinApi.post<CoverGenerateRequestDto>(
        `/Ferrofin/LibraryCover/${encodeURIComponent(libId)}/Config`,
        payload
      );
      const days = saved.AutoRotateDays ?? 0;
      setCfg((prev) => ({
        ...prev,
        AutoRotateDays: days,
        LastRotatedAt: saved.LastRotatedAt,
      }));
      setNotice(days > 0 ? `已保存：每 ${days} 天自动轮换此媒体库封面` : '已保存：关闭自动定时轮换');
    } catch (err) {
      setError(`保存轮换设置失败：${formatError(err)}`);
    } finally {
      setSavingSchedule(false);
    }
  }, [libId, cfg]);

  const busy = Boolean(rendering) || savingSchedule;
  const autoRotateDays = cfg.AutoRotateDays ?? 0;
  const lastRotatedLabel = formatDateTime(cfg.LastRotatedAt);
  const nextRotatedLabel = formatNextRotation(cfg.LastRotatedAt, autoRotateDays);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => !rendering && onClose()}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="row">
            <Sparkles size={17} color="var(--cyan-main)" />
            <strong>动态封面生成器</strong>
          </div>
          <button
            className="btn btn-icon"
            type="button"
            disabled={Boolean(rendering)}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" ref={modalBodyRef}>
          {libraries.length > 1 && (
            <div className="field">
              <label>目标媒体库</label>
              <select
                className="select"
                value={libId}
                disabled={Boolean(rendering)}
                onChange={(e) => setLibId(e.target.value)}
              >
                {libraries.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="cover-preview-frame">
            {previewSrc ? (
              <img
                key={previewSrc}
                src={previewSrc}
                alt="封面预览"
                className="cover-preview-img"
                onError={() => {
                  if (previewMode === 'blob') {
                    setPreviewMode('data');
                  } else {
                    setImgError(
                      `预览图渲染失败（${result?.MimeType || 'unknown'} · ${formatBytes(
                        result?.SizeBytes
                      )}）`
                    );
                  }
                }}
              />
            ) : (
              <div className="cover-preview-placeholder">
                <Sparkles size={28} color="var(--cyan-main)" />
                <span className="muted">
                  点击「快速预览」或直接「生成并应用」{activeLib ? `（${activeLib.name}）` : ''}
                </span>
              </div>
            )}
            {rendering && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'rgba(15, 22, 30, 0.58)',
                  color: '#fff',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: 12,
                  textAlign: 'center',
                }}
              >
                <Loader2 size={28} className="spin" />
                <span style={{ fontSize: 12 }}>
                  {rendering === 'preview'
                    ? '正在全库随机采样并渲染预览…'
                    : cfg.Animated
                      ? '正在渲染并编码动图（约 5–30 秒）…'
                      : '正在渲染 1080p 静态封面…'}
                </span>
              </div>
            )}
          </div>

          {imgError && <div className="banner error">{imgError}</div>}

          <div className="row-wrap">
            <button
              className="btn btn-sm"
              type="button"
              disabled={Boolean(rendering) || !libId}
              onClick={() => void runRender('preview')}
            >
              <RefreshCw size={13} />
              快速预览
            </button>
            <button
              className="btn btn-sm"
              type="button"
              disabled={Boolean(rendering) || !libId}
              onClick={() => {
                const seed = nextRandomSeed();
                setCfg((prev) => ({ ...prev, Seed: seed }));
                void runRender('preview', { seed, shuffle: true });
              }}
            >
              <Shuffle size={13} />
              换一批素材
            </button>
            {result && (
              <span className="chip cyan">
                {result.StyleName} · 采样 {result.SourceCount}
                {result.PoolCount ? `/${result.PoolCount}` : ''} 部 · {formatBytes(result.SizeBytes)}
              </span>
            )}
          </div>

          {notice && <div className="banner success">{notice}</div>}
          {error && <div className="banner error">{error}</div>}

          <div className="field">
            <label>选择风格（共 {catalog?.Styles.length ?? 16} 套）</label>
            <div className="style-grid">
              {(catalog?.Styles ?? []).map((s) => (
                <button
                  key={s.Index}
                  type="button"
                  disabled={Boolean(rendering)}
                  className={`style-tile ${s.Index === cfg.StyleIndex ? 'active' : ''}`}
                  onClick={() => setCfg((prev) => ({ ...prev, StyleIndex: s.Index }))}
                >
                  <div style={{ fontSize: 12, fontWeight: 700 }}>
                    {s.Index}. {s.Name}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--ink-muted)' }}>
                    {s.Poster ? '竖版' : '横版'} · {s.Slots}图
                  </div>
                </button>
              ))}
            </div>
            {activeStyle && (
              <div className="muted">
                「{activeStyle.Name}」{activeStyle.Description}｜动效：{activeStyle.Motion}
              </div>
            )}
          </div>

          <div className="switch-row">
            <div>
              <strong>动态封面</strong>
              <div className="muted">关闭则生成 1080p 高清静态 JPEG</div>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={cfg.Animated}
                disabled={Boolean(rendering)}
                onChange={(e) => setCfg((prev) => ({ ...prev, Animated: e.target.checked }))}
              />
              <span className="switch-track" />
            </label>
          </div>

          {cfg.Animated && (
            <div className="col" style={{ paddingLeft: 10, borderLeft: '2px solid var(--cyan-soft)' }}>
              <div className="field">
                <label>动图格式</label>
                <select
                  className="select"
                  value={cfg.AnimationFormat}
                  disabled={Boolean(rendering)}
                  onChange={(e) => setCfg((prev) => ({ ...prev, AnimationFormat: e.target.value }))}
                >
                  <option value="webp">Animated WebP（推荐 · 高画质小体积）</option>
                  <option value="gif">GIF 动图（全端通用）</option>
                </select>
              </div>
              <div className="row">
                <div className="field" style={{ flex: 1 }}>
                  <label>时长：{cfg.AnimationDuration} 秒</label>
                  <input
                    type="range"
                    min={4}
                    max={20}
                    value={cfg.AnimationDuration}
                    disabled={Boolean(rendering)}
                    onChange={(e) =>
                      setCfg((prev) => ({ ...prev, AnimationDuration: Number(e.target.value) }))
                    }
                  />
                </div>
                <div className="field" style={{ flex: 1 }}>
                  <label>帧率：{cfg.AnimationFps} FPS</label>
                  <input
                    type="range"
                    min={8}
                    max={20}
                    value={cfg.AnimationFps}
                    disabled={Boolean(rendering)}
                    onChange={(e) =>
                      setCfg((prev) => ({ ...prev, AnimationFps: Number(e.target.value) }))
                    }
                  />
                </div>
              </div>
            </div>
          )}

          <div className="row">
            <div className="field" style={{ flex: 1 }}>
              <label>主标题</label>
              <input
                className="input"
                placeholder={activeLib?.name || '媒体库名'}
                value={cfg.TitleZh || ''}
                disabled={Boolean(rendering)}
                onChange={(e) => setCfg((prev) => ({ ...prev, TitleZh: e.target.value }))}
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label>副标题 / 英文</label>
              <input
                className="input"
                placeholder="可选"
                value={cfg.TitleEn || ''}
                disabled={Boolean(rendering)}
                onChange={(e) => setCfg((prev) => ({ ...prev, TitleEn: e.target.value }))}
              />
            </div>
          </div>

          <div className="row">
            <div className="field" style={{ flex: 1 }}>
              <label>主标题字体</label>
              <select
                className="select"
                value={cfg.MainFont}
                disabled={Boolean(rendering)}
                onChange={(e) => setCfg((prev) => ({ ...prev, MainFont: e.target.value }))}
              >
                {(catalog?.Fonts ?? [{ Key: 'auto', Label: '跟随风格默认', Cjk: true }]).map((f) => (
                  <option key={f.Key} value={f.Key}>
                    {f.Label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label>副标题字体</label>
              <select
                className="select"
                value={cfg.SubFont}
                disabled={Boolean(rendering)}
                onChange={(e) => setCfg((prev) => ({ ...prev, SubFont: e.target.value }))}
              >
                {(catalog?.Fonts ?? [{ Key: 'auto', Label: '跟随风格默认', Cjk: true }]).map((f) => (
                  <option key={f.Key} value={f.Key}>
                    {f.Label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="row">
            <div className="field" style={{ flex: 1 }}>
              <label>主题强调色（留空自动取图配色）</label>
              <input
                className="input mono"
                placeholder="#1496a8"
                value={cfg.AccentColor || ''}
                disabled={Boolean(rendering)}
                onChange={(e) => setCfg((prev) => ({ ...prev, AccentColor: e.target.value }))}
              />
            </div>
            <input
              type="color"
              style={{ width: 42, height: 40, marginTop: 18, borderRadius: 8, border: 'none' }}
              value={/^#[0-9a-fA-F]{6}$/.test(cfg.AccentColor || '') ? cfg.AccentColor : '#1496a8'}
              disabled={Boolean(rendering)}
              onChange={(e) => setCfg((prev) => ({ ...prev, AccentColor: e.target.value }))}
            />
          </div>

          <div className="row">
            <div className="field" style={{ flex: 1 }}>
              <label>背景模糊：{cfg.BlurSize}</label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={cfg.BlurSize}
                disabled={Boolean(rendering)}
                onChange={(e) => setCfg((prev) => ({ ...prev, BlurSize: Number(e.target.value) }))}
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label>色调融合：{Math.round(cfg.ColorRatio * 100)}%</label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={cfg.ColorRatio}
                disabled={busy}
                onChange={(e) =>
                  setCfg((prev) => ({ ...prev, ColorRatio: Number(e.target.value) }))
                }
              />
            </div>
          </div>

          <div
            className="col"
            style={{
              gap: 8,
              padding: 10,
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--bg-soft, rgba(127,127,127,0.06))',
            }}
          >
            <div className="row-between">
              <div className="row" style={{ gap: 6 }}>
                <Clock size={14} color="var(--cyan-main)" />
                <strong>自动定时轮换</strong>
              </div>
              <button
                className="btn btn-sm"
                type="button"
                disabled={busy || !libId}
                onClick={() => void saveSchedule()}
              >
                {savingSchedule ? '保存中…' : '保存轮换设置'}
              </button>
            </div>
            <div className="row-wrap" style={{ gap: 6 }}>
              {AUTO_ROTATE_OPTIONS.map((opt) => {
                const selected = autoRotateDays === opt.days;
                return (
                  <button
                    key={opt.days}
                    type="button"
                    className={`btn btn-sm ${selected ? 'btn-primary' : ''}`}
                    disabled={busy}
                    onClick={() => setCfg((prev) => ({ ...prev, AutoRotateDays: opt.days }))}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div className="muted" style={{ fontSize: 12 }}>
              {autoRotateDays > 0
                ? lastRotatedLabel
                  ? `每 ${autoRotateDays} 天自动换图 · 上次：${lastRotatedLabel} · 下次预计：${nextRotatedLabel}`
                  : `已开启每 ${autoRotateDays} 天自动轮换（后台将自动抽取新海报更新）`
                : '已关闭自动轮换，仅在点击生成时更新封面'}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn" type="button" disabled={busy} onClick={onClose}>
            关闭
          </button>
          <button
            className="btn btn-primary"
            type="button"
            disabled={busy || !libId}
            onClick={() => void runRender('generate')}
          >
            <Sparkles size={15} />
            {rendering === 'generate'
              ? '生成中…'
              : cfg.Animated
                ? '生成动态封面并应用'
                : '生成静态封面并应用'}
          </button>
        </div>
      </div>
    </div>
  );
}

import { type ReactNode, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight } from 'lucide-react';
import type {
  LibraryOptionInfoDto,
  LibraryOptionsDto,
  LibraryOptionsResultDto,
  TypeOptionConfigDto,
} from '../api/types';

interface LibraryOptionsEditorProps {
  collectionType?: string;
  value: LibraryOptionsDto;
  available: LibraryOptionsResultDto | null;
  loadingAvailable?: boolean;
  onChange: (next: LibraryOptionsDto) => void;
}

const LANGUAGE_OPTIONS = [
  { value: '', label: '跟随系统默认' },
  { value: 'zh', label: '中文 (zh)' },
  { value: 'en', label: '英语 (en)' },
  { value: 'ja', label: '日语 (ja)' },
  { value: 'ko', label: '韩语 (ko)' },
  { value: 'fr', label: '法语 (fr)' },
  { value: 'de', label: '德语 (de)' },
  { value: 'es', label: '西班牙语 (es)' },
  { value: 'ru', label: '俄语 (ru)' },
];

const COUNTRY_OPTIONS = [
  { value: '', label: '跟随系统默认' },
  { value: 'CN', label: '中国大陆 (CN)' },
  { value: 'TW', label: '中国台湾 (TW)' },
  { value: 'HK', label: '中国香港 (HK)' },
  { value: 'US', label: '美国 (US)' },
  { value: 'JP', label: '日本 (JP)' },
  { value: 'KR', label: '韩国 (KR)' },
  { value: 'GB', label: '英国 (GB)' },
  { value: 'FR', label: '法国 (FR)' },
  { value: 'DE', label: '德国 (DE)' },
];

const REFRESH_INTERVAL_OPTIONS = [
  { value: 0, label: '从不自动刷新' },
  { value: 30, label: '每 30 天' },
  { value: 60, label: '每 60 天' },
  { value: 90, label: '每 90 天' },
];

const EMBEDDED_SUBTITLE_OPTIONS = [
  { value: 'AllowAll', label: '全部允许' },
  { value: 'AllowText', label: '仅允许文本字幕' },
  { value: 'AllowImage', label: '仅允许图形字幕' },
  { value: 'AllowNone', label: '禁用全部内嵌字幕' },
];

const TYPE_LABELS: Record<string, string> = {
  Movie: '电影',
  Series: '剧集',
  Season: '季',
  Episode: '分集',
  MusicAlbum: '音乐专辑',
  MusicArtist: '艺术家',
  Audio: '音频',
  MusicVideo: '音乐视频',
  Book: '书籍',
  BoxSet: '合集',
  Video: '视频',
  Photo: '照片',
};

function normalizeEmbeddedSubtitles(raw: string | number | undefined): string {
  if (raw === 0 || raw === '0') return 'AllowAll';
  if (raw === 1 || raw === '1') return 'AllowText';
  if (raw === 2 || raw === '2') return 'AllowImage';
  if (raw === 3 || raw === '3') return 'AllowNone';
  if (typeof raw === 'string' && raw) return raw;
  return 'AllowAll';
}

function mergeOrderedNames(
  availableList: LibraryOptionInfoDto[] | undefined,
  order: string[] | null | undefined
): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  const add = (n?: string) => {
    if (!n || seen.has(n)) return;
    seen.add(n);
    names.push(n);
  };
  for (const n of order ?? []) add(n);
  for (const item of availableList ?? []) add(item.Name);
  return names;
}

function moveItem(list: string[], index: number, delta: -1 | 1): string[] {
  const next = [...list];
  const target = index + delta;
  if (target < 0 || target >= next.length) return next;
  const tmp = next[index];
  next[index] = next[target];
  next[target] = tmp;
  return next;
}

function SectionCard({
  title,
  subtitle,
  defaultOpen = false,
  children,
}: {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div
      className="card col"
      style={{ padding: 12, gap: open ? 10 : 0, background: 'var(--bg-subtle)' }}
    >
      <button
        type="button"
        className="row-between"
        onClick={() => setOpen((v) => !v)}
        style={{
          border: 'none',
          background: 'transparent',
          padding: 0,
          color: 'var(--ink-primary)',
          cursor: 'pointer',
          textAlign: 'left',
          width: '100%',
        }}
      >
        <div>
          <strong style={{ fontSize: 13 }}>{title}</strong>
          {subtitle && <div className="muted">{subtitle}</div>}
        </div>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </button>
      {open && <div className="col" style={{ gap: 8 }}>{children}</div>}
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="switch-row" style={{ padding: '6px 0' }}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{label}</div>
        {hint && <div className="muted">{hint}</div>}
      </div>
      <label className="switch">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="switch-track" />
      </label>
    </div>
  );
}

function ProviderOrderList({
  title,
  orderedNames,
  enabledSet,
  onToggle,
  onMove,
}: {
  title: string;
  orderedNames: string[];
  enabledSet: Set<string>;
  onToggle: (name: string, enabled: boolean) => void;
  onMove: (index: number, delta: -1 | 1) => void;
}) {
  if (orderedNames.length === 0) return null;
  return (
    <div className="col" style={{ gap: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)' }}>{title}</div>
      {orderedNames.map((name, idx) => {
        const enabled = enabledSet.has(name);
        return (
          <div
            key={name}
            className="row-between"
            style={{
              background: 'var(--bg-paper)',
              border: '1px solid var(--border-hairline)',
              borderRadius: 10,
              padding: '7px 10px',
            }}
          >
            <label className="row" style={{ gap: 8, cursor: 'pointer', flex: 1, minWidth: 0 }}>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => onToggle(name, e.target.checked)}
              />
              <span
                style={{
                  fontSize: 13,
                  fontWeight: enabled ? 600 : 400,
                  color: enabled ? 'var(--ink-primary)' : 'var(--ink-muted)',
                  wordBreak: 'break-word',
                }}
              >
                {name}
              </span>
            </label>
            <div className="row" style={{ gap: 4 }}>
              <button
                type="button"
                className="btn btn-icon"
                style={{ width: 28, height: 28 }}
                disabled={idx === 0}
                onClick={() => onMove(idx, -1)}
                title="上移优先级"
              >
                <ArrowUp size={13} />
              </button>
              <button
                type="button"
                className="btn btn-icon"
                style={{ width: 28, height: 28 }}
                disabled={idx === orderedNames.length - 1}
                onClick={() => onMove(idx, 1)}
                title="下移优先级"
              >
                <ArrowDown size={13} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function LibraryOptionsEditor({
  collectionType,
  value,
  available,
  loadingAvailable,
  onChange,
}: LibraryOptionsEditorProps) {
  const patch = (partial: Partial<LibraryOptionsDto>) => {
    onChange({ ...value, ...partial });
  };

  const cType = (collectionType || '').toLowerCase();
  const isMovie = cType === 'movies' || cType === '';
  const isTv = cType === 'tvshows' || cType === '';
  const isMusic = cType === 'music';
  const isPhotos = cType === 'homevideos' || cType === 'photos' || cType === '';

  const curLang = value.PreferredMetadataLanguage ?? '';
  const curCountry = value.MetadataCountryCode ?? '';
  const curInterval = Number(value.AutomaticRefreshIntervalDays ?? 0);
  const curEmbeddedSub = normalizeEmbeddedSubtitles(value.AllowEmbeddedSubtitles);

  const langChoices = LANGUAGE_OPTIONS.some((l) => l.value === curLang)
    ? LANGUAGE_OPTIONS
    : [...LANGUAGE_OPTIONS, { value: curLang, label: `当前设置 (${curLang})` }];
  const countryChoices = COUNTRY_OPTIONS.some((c) => c.value === curCountry)
    ? COUNTRY_OPTIONS
    : [...COUNTRY_OPTIONS, { value: curCountry, label: `当前设置 (${curCountry})` }];
  const intervalChoices = REFRESH_INTERVAL_OPTIONS.some((r) => r.value === curInterval)
    ? REFRESH_INTERVAL_OPTIONS
    : [...REFRESH_INTERVAL_OPTIONS, { value: curInterval, label: `每 ${curInterval} 天` }];

  const getTypeConfig = (typeName: string): TypeOptionConfigDto => {
    const existing = (value.TypeOptions ?? []).find((t) => t.Type === typeName);
    if (existing) return existing;
    const avail = (available?.TypeOptions ?? []).find((t) => t.Type === typeName);
    return {
      Type: typeName,
      MetadataFetchers: (avail?.MetadataFetchers ?? [])
        .filter((f) => f.DefaultEnabled && f.Name)
        .map((f) => f.Name as string),
      MetadataFetcherOrder: (avail?.MetadataFetchers ?? [])
        .map((f) => f.Name)
        .filter(Boolean) as string[],
      ImageFetchers: (avail?.ImageFetchers ?? [])
        .filter((f) => f.DefaultEnabled && f.Name)
        .map((f) => f.Name as string),
      ImageFetcherOrder: (avail?.ImageFetchers ?? [])
        .map((f) => f.Name)
        .filter(Boolean) as string[],
      SimilarItemProviders: (avail?.SimilarItemProviders ?? [])
        .filter((f) => f.DefaultEnabled && f.Name)
        .map((f) => f.Name as string),
      SimilarItemProviderOrder: (avail?.SimilarItemProviders ?? [])
        .map((f) => f.Name)
        .filter(Boolean) as string[],
      ImageOptions: avail?.DefaultImageOptions ?? [],
    };
  };

  const updateTypeConfig = (typeName: string, updater: (cur: TypeOptionConfigDto) => TypeOptionConfigDto) => {
    const list = [...(value.TypeOptions ?? [])];
    const idx = list.findIndex((t) => t.Type === typeName);
    const updated = updater(getTypeConfig(typeName));
    if (idx >= 0) {
      list[idx] = updated;
    } else {
      list.push(updated);
    }
    patch({ TypeOptions: list });
  };

  const availableReaders = available?.MetadataReaders ?? [];
  const readerOrder = mergeOrderedNames(availableReaders, value.LocalMetadataReaderOrder);
  const disabledReaders = new Set(value.DisabledLocalMetadataReaders ?? []);
  const enabledReaders = new Set(readerOrder.filter((n) => !disabledReaders.has(n)));

  const availableSavers = available?.MetadataSavers ?? [];
  const activeSavers = new Set(
    value.MetadataSavers ??
      availableSavers.filter((s) => s.DefaultEnabled && s.Name).map((s) => s.Name as string)
  );

  const availableSubFetchers = available?.SubtitleFetchers ?? [];
  const subOrder = mergeOrderedNames(availableSubFetchers, value.SubtitleFetcherOrder);
  const disabledSub = new Set(value.DisabledSubtitleFetchers ?? []);
  const enabledSub = new Set(subOrder.filter((n) => !disabledSub.has(n)));

  const availableSegProviders = available?.MediaSegmentProviders ?? [];
  const segOrder = mergeOrderedNames(availableSegProviders, value.MediaSegmentProviderOrder);
  const disabledSeg = new Set(value.DisabledMediaSegmentProviders ?? []);
  const enabledSeg = new Set(segOrder.filter((n) => !disabledSeg.has(n)));

  const typeOptionDefs =
    available?.TypeOptions && available.TypeOptions.length > 0
      ? available.TypeOptions
      : (value.TypeOptions ?? []).map((t) => ({
          Type: t.Type,
          MetadataFetchers: (t.MetadataFetcherOrder ?? t.MetadataFetchers ?? []).map((n) => ({
            Name: n,
            DefaultEnabled: true,
          })),
          ImageFetchers: (t.ImageFetcherOrder ?? t.ImageFetchers ?? []).map((n) => ({
            Name: n,
            DefaultEnabled: true,
          })),
          SimilarItemProviders: (t.SimilarItemProviderOrder ?? t.SimilarItemProviders ?? []).map(
            (n) => ({
              Name: n,
              DefaultEnabled: true,
            })
          ),
        }));

  return (
    <div className="col" style={{ gap: 10 }}>
      <SectionCard title="常规与监控选项" subtitle="媒体库开关、实时监控与本地元数据保存" defaultOpen>
        <ToggleRow
          label="启用此媒体库"
          hint="关闭后将隐藏该媒体库并暂停扫描"
          checked={value.Enabled ?? true}
          onChange={(v) => patch({ Enabled: v })}
        />
        <ToggleRow
          label="启用实时监控"
          hint="监听目录文件变化并自动触发增量入库"
          checked={Boolean(value.EnableRealtimeMonitor)}
          onChange={(v) => patch({ EnableRealtimeMonitor: v })}
        />
        <ToggleRow
          label="启用互联网元数据刮削"
          hint="允许从在线刮削器获取海报与影片简介"
          checked={value.EnableInternetProviders ?? true}
          onChange={(v) => patch({ EnableInternetProviders: v })}
        />
        <ToggleRow
          label="将图稿与元数据保存到媒体目录"
          hint="刮削后的封面与图片写入对应媒体文件夹"
          checked={Boolean(value.SaveLocalMetadata)}
          onChange={(v) => patch({ SaveLocalMetadata: v })}
        />
        {isMovie && (
          <ToggleRow
            label="自动添加到合集"
            hint="依据 TMDB 合集信息自动归组系列电影"
            checked={Boolean(value.AutomaticallyAddToCollection)}
            onChange={(v) => patch({ AutomaticallyAddToCollection: v })}
          />
        )}
        {isTv && (
          <ToggleRow
            label="自动合并同名剧集"
            hint="跨目录同名剧集合并为同一条目"
            checked={value.EnableAutomaticSeriesGrouping ?? true}
            onChange={(v) => patch({ EnableAutomaticSeriesGrouping: v })}
          />
        )}
        {isPhotos && (
          <ToggleRow
            label="包含照片文件"
            hint="扫描并展示目录中的图片文件"
            checked={value.EnablePhotos ?? true}
            onChange={(v) => patch({ EnablePhotos: v })}
          />
        )}
        {isMusic && (
          <ToggleRow
            label="启用音频响度 (LUFS) 分析"
            hint="扫描音乐时计算响度以便音量均衡"
            checked={Boolean(value.EnableLUFSScan)}
            onChange={(v) => patch({ EnableLUFSScan: v })}
          />
        )}
      </SectionCard>

      <SectionCard title="语言与自动刷新" subtitle="首选元数据语言、地区和定期刷新周期" defaultOpen>
        <div className="field">
          <label>首选元数据下载语言</label>
          <select
            className="select"
            value={curLang}
            onChange={(e) => patch({ PreferredMetadataLanguage: e.target.value })}
          >
            {langChoices.map((l) => (
              <option key={l.value || '__default'} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>国家 / 地区</label>
          <select
            className="select"
            value={curCountry}
            onChange={(e) => patch({ MetadataCountryCode: e.target.value })}
          >
            {countryChoices.map((c) => (
              <option key={c.value || '__default'} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>自动刷新元数据间隔</label>
          <select
            className="select"
            value={curInterval}
            onChange={(e) => patch({ AutomaticRefreshIntervalDays: Number(e.target.value) })}
          >
            {intervalChoices.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        {isTv && (
          <div className="field">
            <label>第 0 季（特别篇）显示名称</label>
            <input
              className="input"
              placeholder="Specials"
              value={value.SeasonZeroDisplayName ?? 'Specials'}
              onChange={(e) => patch({ SeasonZeroDisplayName: e.target.value })}
            />
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="刮削器与图片获取器"
        subtitle={
          loadingAvailable
            ? '正在加载服务端可用刮削器…'
            : '勾选启用并调整优先级顺序（越靠上越优先）'
        }
      >
        {typeOptionDefs.length === 0 ? (
          <div className="muted">当前媒体库类型暂无可配置的刮削器</div>
        ) : (
          typeOptionDefs.map((def) => {
            const typeName = def.Type || 'Item';
            const cfg = getTypeConfig(typeName);
            const metaOrder = mergeOrderedNames(def.MetadataFetchers, cfg.MetadataFetcherOrder);
            const metaEnabled = new Set(cfg.MetadataFetchers ?? []);
            const imgOrder = mergeOrderedNames(def.ImageFetchers, cfg.ImageFetcherOrder);
            const imgEnabled = new Set(cfg.ImageFetchers ?? []);
            const simOrder = mergeOrderedNames(def.SimilarItemProviders, cfg.SimilarItemProviderOrder);
            const simEnabled = new Set(cfg.SimilarItemProviders ?? []);
            if (metaOrder.length === 0 && imgOrder.length === 0 && simOrder.length === 0) {
              return null;
            }
            return (
              <div
                key={typeName}
                className="col"
                style={{
                  gap: 8,
                  paddingTop: 6,
                  borderTop: '1px solid var(--border-hairline)',
                }}
              >
                <div className="row-between">
                  <strong style={{ fontSize: 13 }}>
                    {TYPE_LABELS[typeName] || typeName}
                  </strong>
                  <span className="chip">{typeName}</span>
                </div>
                <ProviderOrderList
                  title="元数据下载器"
                  orderedNames={metaOrder}
                  enabledSet={metaEnabled}
                  onToggle={(name, checked) =>
                    updateTypeConfig(typeName, (c) => {
                      const nextOrder = mergeOrderedNames(def.MetadataFetchers, c.MetadataFetcherOrder);
                      const set = new Set(c.MetadataFetchers ?? []);
                      if (checked) set.add(name);
                      else set.delete(name);
                      return {
                        ...c,
                        MetadataFetcherOrder: nextOrder,
                        MetadataFetchers: nextOrder.filter((n) => set.has(n)),
                      };
                    })
                  }
                  onMove={(idx, delta) =>
                    updateTypeConfig(typeName, (c) => {
                      const nextOrder = moveItem(metaOrder, idx, delta);
                      const set = new Set(c.MetadataFetchers ?? []);
                      return {
                        ...c,
                        MetadataFetcherOrder: nextOrder,
                        MetadataFetchers: nextOrder.filter((n) => set.has(n)),
                      };
                    })
                  }
                />
                <ProviderOrderList
                  title="图片获取器"
                  orderedNames={imgOrder}
                  enabledSet={imgEnabled}
                  onToggle={(name, checked) =>
                    updateTypeConfig(typeName, (c) => {
                      const nextOrder = mergeOrderedNames(def.ImageFetchers, c.ImageFetcherOrder);
                      const set = new Set(c.ImageFetchers ?? []);
                      if (checked) set.add(name);
                      else set.delete(name);
                      return {
                        ...c,
                        ImageFetcherOrder: nextOrder,
                        ImageFetchers: nextOrder.filter((n) => set.has(n)),
                      };
                    })
                  }
                  onMove={(idx, delta) =>
                    updateTypeConfig(typeName, (c) => {
                      const nextOrder = moveItem(imgOrder, idx, delta);
                      const set = new Set(c.ImageFetchers ?? []);
                      return {
                        ...c,
                        ImageFetcherOrder: nextOrder,
                        ImageFetchers: nextOrder.filter((n) => set.has(n)),
                      };
                    })
                  }
                />
                <ProviderOrderList
                  title="相似内容推荐提供方"
                  orderedNames={simOrder}
                  enabledSet={simEnabled}
                  onToggle={(name, checked) =>
                    updateTypeConfig(typeName, (c) => {
                      const nextOrder = mergeOrderedNames(
                        def.SimilarItemProviders,
                        c.SimilarItemProviderOrder
                      );
                      const set = new Set(c.SimilarItemProviders ?? []);
                      if (checked) set.add(name);
                      else set.delete(name);
                      return {
                        ...c,
                        SimilarItemProviderOrder: nextOrder,
                        SimilarItemProviders: nextOrder.filter((n) => set.has(n)),
                      };
                    })
                  }
                  onMove={(idx, delta) =>
                    updateTypeConfig(typeName, (c) => {
                      const nextOrder = moveItem(simOrder, idx, delta);
                      const set = new Set(c.SimilarItemProviders ?? []);
                      return {
                        ...c,
                        SimilarItemProviderOrder: nextOrder,
                        SimilarItemProviders: nextOrder.filter((n) => set.has(n)),
                      };
                    })
                  }
                />
              </div>
            );
          })
        )}
      </SectionCard>

      <SectionCard title="NFO 与内嵌元数据" subtitle="本地 NFO 读取/保存器和文件内嵌标题">
        {readerOrder.length > 0 && (
          <ProviderOrderList
            title="本地元数据读取器"
            orderedNames={readerOrder}
            enabledSet={enabledReaders}
            onToggle={(name, checked) => {
              const disabled = new Set(value.DisabledLocalMetadataReaders ?? []);
              if (checked) disabled.delete(name);
              else disabled.add(name);
              patch({
                LocalMetadataReaderOrder: readerOrder,
                DisabledLocalMetadataReaders: Array.from(disabled),
              });
            }}
            onMove={(idx, delta) => {
              patch({ LocalMetadataReaderOrder: moveItem(readerOrder, idx, delta) });
            }}
          />
        )}
        {availableSavers.length > 0 && (
          <div className="col" style={{ gap: 6 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)' }}>
              元数据保存器（写入 NFO 等本地文件）
            </div>
            {availableSavers.map((saver) => {
              const name = saver.Name || '';
              if (!name) return null;
              const checked = activeSavers.has(name);
              return (
                <ToggleRow
                  key={name}
                  label={name}
                  checked={checked}
                  onChange={(on) => {
                    const next = new Set(activeSavers);
                    if (on) next.add(name);
                    else next.delete(name);
                    patch({ MetadataSavers: Array.from(next) });
                  }}
                />
              );
            })}
          </div>
        )}
        <ToggleRow
          label="优先使用内嵌标题"
          hint="读取视频文件内嵌标题而非文件名"
          checked={Boolean(value.EnableEmbeddedTitles)}
          onChange={(v) => patch({ EnableEmbeddedTitles: v })}
        />
        <ToggleRow
          label="优先使用内嵌花絮标题"
          checked={Boolean(value.EnableEmbeddedExtrasTitles)}
          onChange={(v) => patch({ EnableEmbeddedExtrasTitles: v })}
        />
        {isTv && (
          <ToggleRow
            label="优先使用内嵌分集信息"
            checked={Boolean(value.EnableEmbeddedEpisodeInfos)}
            onChange={(v) => patch({ EnableEmbeddedEpisodeInfos: v })}
          />
        )}
      </SectionCard>

      <SectionCard title="字幕与媒体片段" subtitle="内嵌字幕策略、在线字幕下载与片头跳过">
        <div className="field">
          <label>允许内嵌字幕</label>
          <select
            className="select"
            value={curEmbeddedSub}
            onChange={(e) => patch({ AllowEmbeddedSubtitles: e.target.value })}
          >
            {EMBEDDED_SUBTITLE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        {subOrder.length > 0 && (
          <ProviderOrderList
            title="在线字幕下载器"
            orderedNames={subOrder}
            enabledSet={enabledSub}
            onToggle={(name, checked) => {
              const disabled = new Set(value.DisabledSubtitleFetchers ?? []);
              if (checked) disabled.delete(name);
              else disabled.add(name);
              patch({
                SubtitleFetcherOrder: subOrder,
                DisabledSubtitleFetchers: Array.from(disabled),
              });
            }}
            onMove={(idx, delta) => {
              patch({ SubtitleFetcherOrder: moveItem(subOrder, idx, delta) });
            }}
          />
        )}
        <ToggleRow
          label="将下载的字幕保存到媒体旁边"
          checked={value.SaveSubtitlesWithMedia ?? true}
          onChange={(v) => patch({ SaveSubtitlesWithMedia: v })}
        />
        <ToggleRow
          label="仅下载哈希完全匹配的字幕"
          checked={value.RequirePerfectSubtitleMatch ?? true}
          onChange={(v) => patch({ RequirePerfectSubtitleMatch: v })}
        />
        <ToggleRow
          label="已有内嵌字幕时跳过下载"
          checked={Boolean(value.SkipSubtitlesIfEmbeddedSubtitlesPresent)}
          onChange={(v) => patch({ SkipSubtitlesIfEmbeddedSubtitlesPresent: v })}
        />
        <ToggleRow
          label="默认音轨匹配语言时跳过下载"
          checked={value.SkipSubtitlesIfAudioTrackMatches ?? true}
          onChange={(v) => patch({ SkipSubtitlesIfAudioTrackMatches: v })}
        />
        {segOrder.length > 0 && (
          <ProviderOrderList
            title="媒体片段 / 片头跳过提供程序"
            orderedNames={segOrder}
            enabledSet={enabledSeg}
            onToggle={(name, checked) => {
              const disabled = new Set(value.DisabledMediaSegmentProviders ?? []);
              if (checked) disabled.delete(name);
              else disabled.add(name);
              patch({
                MediaSegmentProviderOrder: segOrder,
                DisabledMediaSegmentProviders: Array.from(disabled),
              });
            }}
            onMove={(idx, delta) => {
              patch({ MediaSegmentProviderOrder: moveItem(segOrder, idx, delta) });
            }}
          />
        )}
      </SectionCard>

      <SectionCard title="章节图与 Trickplay 预览图" subtitle="进度条缩略图与章节封面提取">
        <ToggleRow
          label="启用章节图片提取"
          hint="为视频章节生成缩略图"
          checked={Boolean(value.EnableChapterImageExtraction)}
          onChange={(v) => patch({ EnableChapterImageExtraction: v })}
        />
        <ToggleRow
          label="扫描媒体库时提取章节图片"
          checked={Boolean(value.ExtractChapterImagesDuringLibraryScan)}
          onChange={(v) => patch({ ExtractChapterImagesDuringLibraryScan: v })}
        />
        <ToggleRow
          label="启用 Trickplay 进度条预览图"
          hint="拖动进度条时显示画面预览缩略图"
          checked={Boolean(value.EnableTrickplayImageExtraction)}
          onChange={(v) => patch({ EnableTrickplayImageExtraction: v })}
        />
        <ToggleRow
          label="扫描媒体库时生成 Trickplay 预览图"
          checked={Boolean(value.ExtractTrickplayImagesDuringLibraryScan)}
          onChange={(v) => patch({ ExtractTrickplayImagesDuringLibraryScan: v })}
        />
        <ToggleRow
          label="将 Trickplay 预览图保存到媒体目录"
          checked={Boolean(value.SaveTrickplayWithMedia)}
          onChange={(v) => patch({ SaveTrickplayWithMedia: v })}
        />
      </SectionCard>
    </div>
  );
}

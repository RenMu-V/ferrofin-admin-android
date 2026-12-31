import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Search, Trash2, X } from 'lucide-react';

interface StructuredConfigFormProps {
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  searchable?: boolean;
  emptyText?: string;
}

interface FieldMeta {
  label: string;
  hint?: string;
  multiline?: boolean;
  options?: Array<{ value: string; label: string }>;
}

const FIELD_META: Record<string, FieldMeta> = {
  // General System
  ServerName: { label: '服务器名称' },
  UICulture: { label: '界面默认语言', hint: '例如 zh-CN / en-US' },
  PreferredMetadataLanguage: { label: '首选元数据语言', hint: '例如 zh / en' },
  MetadataCountryCode: { label: '元数据国家/地区代码', hint: '例如 CN / US' },
  CachePath: { label: '缓存目录路径' },
  MetadataPath: { label: '元数据目录路径' },
  QuickConnectAvailable: { label: '启用快速连接 (QuickConnect)' },
  EnableMetrics: { label: '启用指标采集 (Metrics)' },
  EnableSlowResponseWarning: { label: '启用慢响应警告日志' },
  SlowResponseThresholdMs: { label: '慢响应警告阈值 (毫秒)' },
  LogFileRetentionDays: { label: '日志文件保留天数' },
  ActivityLogRetentionDays: { label: '活动日志保留天数' },
  AllowClientLogUpload: { label: '允许客户端上传日志' },
  MinResumePct: { label: '最小续播进度 (%)' },
  MaxResumePct: { label: '最大续播进度 (%)', hint: '超过该进度视为已看完' },
  MinResumeDurationSeconds: { label: '最短续播记录时长 (秒)' },
  MinAudiobookResume: { label: '有声书最小续播时长 (秒)' },
  MaxAudiobookResume: { label: '有声书结尾判定剩余时长 (秒)' },
  InactiveSessionThreshold: { label: '非活跃会话超时 (秒)' },
  LibraryMonitorDelay: { label: '实时监控防抖延迟 (秒)' },
  LibraryUpdateDuration: { label: '媒体库更新等待时长 (秒)' },
  LibraryScanFanoutConcurrency: { label: '媒体库扫描并发数' },
  LibraryMetadataRefreshConcurrency: { label: '元数据刷新并发数' },
  ParallelImageEncodingLimit: { label: '并发图片编码数限制' },
  ImageExtractionTimeoutMs: { label: '图片提取超时 (毫秒)' },
  CacheSize: { label: '缓存容量' },
  ImageSavingConvention: {
    label: '图片保存命名规范',
    options: [
      { value: 'Legacy', label: 'Legacy (传统命名)' },
      { value: 'Compatible', label: 'Compatible (兼容命名)' },
    ],
  },
  SaveMetadataHidden: { label: '以隐藏文件保存元数据' },
  EnableFolderView: { label: '启用文件夹视图' },
  EnableGroupingMoviesIntoCollections: { label: '自动将电影归组合集' },
  EnableGroupingShowsIntoCollections: { label: '自动将剧集归组合集' },
  DisplaySpecialsWithinSeasons: { label: '在季内穿插显示特别篇' },
  EnableExternalContentInSuggestions: { label: '在推荐中显示外部内容' },
  RemoteClientBitrateLimit: { label: '远程客户端码率上限 (bps)', hint: '0 表示不限制' },
  CorsHosts: { label: '允许跨域来源 (CORS Hosts)' },
  SortReplaceCharacters: { label: '排序替换字符' },
  SortRemoveCharacters: { label: '排序忽略字符' },
  SortRemoveWords: { label: '排序忽略前缀词' },
  DummyChapterDuration: { label: '虚拟章节间隔时长 (秒)' },
  ChapterImageResolution: {
    label: '章节缩略图分辨率',
    options: [
      { value: 'MatchSource', label: '匹配源视频' },
      { value: 'P144', label: '144p' },
      { value: 'P240', label: '240p' },
      { value: 'P360', label: '360p' },
      { value: 'P480', label: '480p' },
      { value: 'P720', label: '720p' },
      { value: 'P1080', label: '1080p' },
      { value: 'P1440', label: '1440p' },
      { value: 'P2160', label: '2160p (4K)' },
    ],
  },
  EnableLegacyAuthorization: { label: '允许旧版认证头兼容' },
  IsStartupWizardCompleted: { label: '已完成初始化向导' },
  IsPortAuthorized: { label: '端口已授权' },
  EnableNormalizedItemByNameIds: { label: '启用规范化条目 ID' },
  EnableCaseSensitiveItemIds: { label: '区分大小写条目 ID' },
  DisableLiveTvChannelUserDataName: { label: '禁用直播频道用户数据名称关联' },
  SkipDeserializationForBasicTypes: { label: '基础类型跳过反序列化' },
  TrickplayOptions: { label: 'Trickplay 预览图全局设置' },
  PluginRepositories: { label: '插件仓库列表' },
  PathSubstitutions: { label: '路径映射替换规则' },
  MetadataOptions: { label: '全局按类型元数据配置' },
  CastReceiverApplications: { label: '投屏接收端应用列表' },
  ContentTypes: { label: '自定义内容类型' },
  CodecsUsed: { label: '已记录编码器' },

  // Trickplay nested
  EnableHwAcceleration: { label: '启用硬件解码加速' },
  EnableHwEncoding: { label: '启用硬件 MJPEG 编码' },
  EnableKeyFrameOnlyExtraction: { label: '仅从关键帧提取（大幅提速）' },
  ScanBehavior: {
    label: '扫描行为',
    options: [
      { value: 'NonBlocking', label: '后台非阻塞生成' },
      { value: 'Blocking', label: '阻塞等待扫描完成' },
    ],
  },
  ProcessPriority: {
    label: 'FFmpeg 进程优先级',
    options: [
      { value: 'Normal', label: '正常 (Normal)' },
      { value: 'Idle', label: '空闲 (Idle)' },
      { value: 'High', label: '高 (High)' },
      { value: 'RealTime', label: '实时 (RealTime)' },
      { value: 'BelowNormal', label: '低于正常 (BelowNormal)' },
      { value: 'AboveNormal', label: '高于正常 (AboveNormal)' },
    ],
  },
  Interval: { label: '截帧间隔 (毫秒)' },
  WidthResolutions: { label: '输出宽度分辨率列表 (px)' },
  TileWidth: { label: '雪碧图横向格数' },
  TileHeight: { label: '雪碧图纵向格数' },
  Qscale: { label: 'FFmpeg 画面质量 (qscale)' },
  JpegQuality: { label: 'JPEG 压缩质量 (1-100)' },
  ProcessThreads: { label: '处理线程数' },
  FullChroma: { label: '4:4:4 全色度输出 (Ferrofin)' },

  // Branding
  LoginDisclaimer: { label: '登录页公告 / 免责声明', multiline: true },
  CustomCss: { label: '自定义 CSS 样式', multiline: true },
  SplashscreenEnabled: { label: '启用启动画面 (Splashscreen)' },

  // Network
  BaseUrl: { label: '基础 URL 前缀 (BaseUrl)', hint: '反向代理子路径，默认留空' },
  EnableHttps: { label: '启用内置 HTTPS' },
  RequireHttps: { label: '强制要求 HTTPS 访问' },
  CertificatePath: { label: 'TLS 证书路径' },
  CertificatePassword: { label: 'TLS 证书密码' },
  InternalHttpPort: { label: '内部 HTTP 端口' },
  InternalHttpsPort: { label: '内部 HTTPS 端口' },
  PublicHttpPort: { label: '公网 HTTP 端口' },
  PublicHttpsPort: { label: '公网 HTTPS 端口' },
  AutoDiscovery: { label: '启用局域网自动发现' },
  EnableUPnP: { label: '启用 UPnP 端口映射' },
  EnableIPv4: { label: '启用 IPv4 监听' },
  EnableIPv6: { label: '启用 IPv6 监听' },
  EnableRemoteAccess: { label: '允许远程公网访问' },
  LocalNetworkSubnets: { label: '局域网子网列表 (CIDR)' },
  LocalNetworkAddresses: { label: '绑定本地网络地址' },
  KnownProxies: { label: '受信任反向代理 IP / 网段' },
  IgnoreVirtualInterfaces: { label: '忽略虚拟网卡' },
  VirtualInterfaceNames: { label: '虚拟网卡名称前缀' },
  EnablePublishedServerUriByRequest: { label: '按请求头自动推断对外地址' },
  PublishedServerUriBySubnet: { label: '按子网指定对外访问地址' },
  RemoteIPFilter: { label: '远程 IP 过滤名单' },
  IsRemoteIPFilterBlacklist: { label: '将远程 IP 名单作为黑名单' },

  // Encoding
  HardwareAccelerationType: {
    label: '硬件加速类型',
    options: [
      { value: 'none', label: '无 (纯软件 CPU 转码)' },
      { value: 'qsv', label: 'Intel Quick Sync (QSV)' },
      { value: 'nvenc', label: 'NVIDIA NVENC' },
      { value: 'vaapi', label: 'Linux VA-API' },
      { value: 'amf', label: 'AMD AMF' },
      { value: 'videotoolbox', label: 'Apple VideoToolbox' },
      { value: 'v4l2m2m', label: 'V4L2 M2M' },
      { value: 'rkmpp', label: 'Rockchip RKMPP' },
    ],
  },
  EncoderPreset: {
    label: '软件编码预设 (Preset)',
    options: [
      { value: 'auto', label: '自动 (auto)' },
      { value: 'ultrafast', label: 'ultrafast' },
      { value: 'superfast', label: 'superfast' },
      { value: 'veryfast', label: 'veryfast' },
      { value: 'faster', label: 'faster' },
      { value: 'fast', label: 'fast' },
      { value: 'medium', label: 'medium' },
      { value: 'slow', label: 'slow' },
      { value: 'slower', label: 'slower' },
      { value: 'veryslow', label: 'veryslow' },
      { value: 'placebo', label: 'placebo' },
    ],
  },
  EncodingThreadCount: { label: '编码线程数', hint: '-1 为自动，0 为最大' },
  TranscodingTempPath: { label: '转码临时目录' },
  EncoderAppPath: { label: 'FFmpeg 可执行文件路径' },
  EncoderAppPathDisplay: { label: '当前使用的 FFmpeg 路径' },
  FallbackFontPath: { label: '备用字幕字体目录' },
  EnableFallbackFont: { label: '启用备用字幕字体' },
  EnableAudioVbr: { label: '启用音频可变码率 (VBR)' },
  DownMixAudioBoost: { label: '混音降声道增益倍数' },
  DownMixStereoAlgorithm: {
    label: '立体声下混算法',
    options: [
      { value: 'None', label: '默认 (None)' },
      { value: 'Dave750', label: 'Dave750' },
      { value: 'NightmodeDialogue', label: '夜间对白增强' },
      { value: 'Rfc7845', label: 'RFC 7845' },
      { value: 'Ac4', label: 'AC-4' },
    ],
  },
  MaxMuxingQueueSize: { label: '最大复用队列大小' },
  EnableThrottling: { label: '启用转码节流' },
  ThrottleDelaySeconds: { label: '转码节流缓冲秒数' },
  EnableSegmentDeletion: { label: '自动清理已播放转码切片' },
  SegmentKeepSeconds: { label: '切片保留秒数' },
  VaapiDevice: { label: 'VA-API 设备节点' },
  QsvDevice: { label: 'QSV 设备节点' },
  EnableTonemapping: { label: '启用 HDR 色调映射' },
  EnableVppTonemapping: { label: '启用 VPP 硬件色调映射' },
  EnableVideoToolboxTonemapping: { label: '启用 VideoToolbox 色调映射' },
  TonemappingAlgorithm: {
    label: '色调映射算法',
    options: [
      { value: 'none', label: '无' },
      { value: 'clip', label: 'clip' },
      { value: 'linear', label: 'linear' },
      { value: 'gamma', label: 'gamma' },
      { value: 'reinhard', label: 'reinhard' },
      { value: 'hable', label: 'hable' },
      { value: 'mobius', label: 'mobius' },
      { value: 'bt2390', label: 'bt2390' },
    ],
  },
  TonemappingMode: {
    label: '色调映射模式',
    options: [
      { value: 'auto', label: '自动' },
      { value: 'rgb', label: 'RGB' },
      { value: 'max', label: 'Max' },
      { value: 'lum', label: 'Lum' },
      { value: 'itp', label: 'ITP' },
    ],
  },
  TonemappingRange: {
    label: '色调映射范围',
    options: [
      { value: 'auto', label: '自动' },
      { value: 'tv', label: 'TV (有限)' },
      { value: 'pc', label: 'PC (全范围)' },
    ],
  },
  H264Crf: { label: 'H.264 画面质量 (CRF)' },
  H265Crf: { label: 'H.265 画面质量 (CRF)' },
  DeinterlaceDoubleRate: { label: '反交错倍帧输出' },
  DeinterlaceMethod: {
    label: '反交错方法',
    options: [
      { value: 'yadif', label: 'YADIF' },
      { value: 'bwdif', label: 'BWDIF' },
    ],
  },
  EnableDecodingColorDepth10Hevc: { label: '硬件解码 10-bit HEVC' },
  EnableDecodingColorDepth10Vp9: { label: '硬件解码 10-bit VP9' },
  EnableDecodingColorDepth10HevcRext: { label: '硬件解码 10-bit HEVC RExt' },
  EnableDecodingColorDepth12HevcRext: { label: '硬件解码 12-bit HEVC RExt' },
  EnableEnhancedNvdecDecoder: { label: '启用增强 NVDEC 解码器' },
  PreferSystemNativeHwDecoder: { label: '优先使用系统原生硬件解码器' },
  EnableIntelLowPowerH264HwEncoder: { label: 'Intel 低功耗 H.264 编码' },
  EnableIntelLowPowerHevcHwEncoder: { label: 'Intel 低功耗 HEVC 编码' },
  EnableHardwareEncoding: { label: '启用硬件编码' },
  AllowHevcEncoding: { label: '允许编码为 HEVC (H.265)' },
  AllowAv1Encoding: { label: '允许编码为 AV1' },
  EnableSubtitleExtraction: { label: '允许动态提取内嵌字幕' },
  HardwareDecodingCodecs: { label: '启用的硬件解码格式列表' },
  AllowOnDemandMetadataBasedKeyframeExtractionForExtensions: {
    label: '允许按需关键帧提取的扩展名',
  },

  // Metadata & NFO
  UseFileCreationTimeForDateAdded: {
    label: '使用文件创建时间作为入库日期',
    hint: '关闭则使用扫描入库时的当前时间',
  },
  UserId: { label: '同步观看状态关联用户 ID' },
  ReleaseDateFormat: { label: '发行日期格式', hint: '默认 yyyy-MM-dd' },
  SaveImagePathsInNfo: { label: '在 NFO 中写入图片路径' },
  EnablePathSubstitution: { label: '启用 NFO 路径替换' },
  EnableExtraThumbsDuplication: { label: '复制额外缩略图 (extrathumbs)' },

  // Live TV
  GuideDays: { label: '节目单缓存天数' },
  RecordingPath: { label: '录制文件保存目录' },
  MovieRecordingPath: { label: '电影录制目录' },
  SeriesRecordingPath: { label: '剧集录制目录' },
  EnableRecordingSubfolders: { label: '按节目名称创建录制子目录' },
  EnableOriginalAudioWithEncodedRecordings: { label: '录制转码时保留原始音轨' },
  PrePaddingSeconds: { label: '提前开始录制秒数' },
  PostPaddingSeconds: { label: '延后结束录制秒数' },
  SaveRecordingNFO: { label: '为录制内容生成 NFO' },
  SaveRecordingImages: { label: '为录制内容保存封面图' },
  TunerHosts: { label: '调谐器 / M3U 直播源' },
  ListingProviders: { label: 'EPG 节目单提供方' },

  // Common nested keys
  Name: { label: '名称' },
  Url: { label: '地址 (URL)' },
  Enabled: { label: '启用' },
  From: { label: '源路径 (From)' },
  To: { label: '目标路径 (To)' },
  Id: { label: '标识 (ID)' },
  ItemType: { label: '条目类型' },
};

function humanizeKey(key: string): string {
  if (FIELD_META[key]) return FIELD_META[key].label;
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim();
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function PrimitiveArrayEditor({
  items,
  numeric,
  onChange,
}: {
  items: Array<string | number>;
  numeric: boolean;
  onChange: (next: Array<string | number>) => void;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const t = draft.trim();
    if (!t) return;
    if (numeric) {
      const n = Number(t);
      if (!Number.isFinite(n)) return;
      onChange([...items, n]);
    } else {
      onChange([...items, t]);
    }
    setDraft('');
  };

  return (
    <div className="col" style={{ gap: 6 }}>
      {items.length > 0 ? (
        <div className="row-wrap" style={{ gap: 6 }}>
          {items.map((item, idx) => (
            <span key={`${item}-${idx}`} className="chip cyan" style={{ gap: 5 }}>
              <span className="mono">{String(item)}</span>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  cursor: 'pointer',
                  color: 'inherit',
                  display: 'inline-flex',
                }}
                title="移除"
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <div className="muted">暂无条目</div>
      )}
      <div className="row" style={{ gap: 6 }}>
        <input
          className="input mono"
          style={{ flex: 1, minWidth: 0 }}
          type={numeric ? 'number' : 'text'}
          placeholder={numeric ? '输入数字后点添加…' : '输入内容后点添加…'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn btn-sm" disabled={!draft.trim()} onClick={add}>
          <Plus size={14} />
          添加
        </button>
      </div>
    </div>
  );
}

function NestedObjectCard({
  title,
  rawKey,
  value,
  onChange,
  defaultOpen = false,
}: {
  title: string;
  rawKey?: string;
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const count = Object.keys(value).length;
  return (
    <div
      className="card col"
      style={{ padding: 11, gap: open ? 10 : 0, background: 'var(--bg-subtle)' }}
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
          <div className="muted">
            {count} 项配置{rawKey && rawKey !== title ? ` · ${rawKey}` : ''}
          </div>
        </div>
        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
      </button>
      {open && <FieldList obj={value} onChange={onChange} />}
    </div>
  );
}

function ObjectArrayEditor({
  title,
  rawKey,
  items,
  onChange,
}: {
  title: string;
  rawKey: string;
  items: Array<Record<string, unknown>>;
  onChange: (next: Array<Record<string, unknown>>) => void;
}) {
  const [open, setOpen] = useState(false);

  const createEmptyItem = (): Record<string, unknown> => {
    if (items.length > 0) {
      const template: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(items[0])) {
        if (typeof v === 'boolean') template[k] = false;
        else if (typeof v === 'number') template[k] = 0;
        else if (Array.isArray(v)) template[k] = [];
        else template[k] = '';
      }
      return template;
    }
    if (rawKey === 'PathSubstitutions') return { From: '', To: '' };
    if (rawKey === 'PluginRepositories') return { Name: '', Url: '', Enabled: true };
    return { Name: '' };
  };

  const itemTitle = (item: Record<string, unknown>, idx: number): string => {
    const candidate = item.Name ?? item.ItemType ?? item.From ?? item.Url ?? item.Id;
    return candidate ? String(candidate) : `条目 #${idx + 1}`;
  };

  return (
    <div
      className="card col"
      style={{ padding: 11, gap: open ? 10 : 0, background: 'var(--bg-subtle)' }}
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
          <div className="muted">共 {items.length} 条</div>
        </div>
        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
      </button>
      {open && (
        <div className="col" style={{ gap: 8 }}>
          {items.length === 0 ? (
            <div className="muted">暂无条目</div>
          ) : (
            items.map((item, idx) => (
              <div
                key={idx}
                className="card col"
                style={{ padding: 10, gap: 8, background: 'var(--bg-paper)' }}
              >
                <div className="row-between">
                  <strong style={{ fontSize: 12 }}>{itemTitle(item, idx)}</strong>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => onChange(items.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={12} />
                    移除
                  </button>
                </div>
                <FieldList
                  obj={item}
                  onChange={(updated) => {
                    const next = [...items];
                    next[idx] = updated;
                    onChange(next);
                  }}
                />
              </div>
            ))
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onChange([...items, createEmptyItem()])}
          >
            <Plus size={14} />
            新增条目
          </button>
        </div>
      )}
    </div>
  );
}

function FieldList({
  obj,
  onChange,
  filterQuery = '',
}: {
  obj: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  filterQuery?: string;
}) {
  const q = filterQuery.trim().toLowerCase();
  const entries = useMemo(() => {
    const all = Object.entries(obj);
    const filtered = q
      ? all.filter(([k]) => {
          const label = humanizeKey(k).toLowerCase();
          return label.includes(q) || k.toLowerCase().includes(q);
        })
      : all;
    // Sort booleans & primitives before nested objects/arrays for cleaner layout
    const weight = (v: unknown) => {
      if (typeof v === 'boolean') return 0;
      if (typeof v === 'string' || typeof v === 'number' || v === null || v === undefined) return 1;
      if (Array.isArray(v) && (v.length === 0 || !isPlainObject(v[0]))) return 2;
      return 3;
    };
    return filtered.sort((a, b) => weight(a[1]) - weight(b[1]));
  }, [obj, q]);

  if (entries.length === 0) {
    return <div className="muted">没有匹配的配置字段</div>;
  }

  const updateKey = (k: string, val: unknown) => {
    onChange({ ...obj, [k]: val });
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      {entries.map(([key, val]) => {
        const meta = FIELD_META[key];
        const label = humanizeKey(key);
        const hint = meta?.hint;

        if (typeof val === 'boolean') {
          return (
            <div key={key} className="switch-row" style={{ padding: '4px 0' }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{label}</div>
                {hint && <div className="muted">{hint}</div>}
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={val}
                  onChange={(e) => updateKey(key, e.target.checked)}
                />
                <span className="switch-track" />
              </label>
            </div>
          );
        }

        if (meta?.options && (typeof val === 'string' || val === null || val === undefined)) {
          const strVal = val == null ? '' : String(val);
          const hasCur = meta.options.some((o) => o.value === strVal);
          return (
            <div key={key} className="field">
              <label>{label}</label>
              <select
                className="select"
                value={strVal}
                onChange={(e) => updateKey(key, e.target.value)}
              >
                {!hasCur && strVal && <option value={strVal}>当前值 ({strVal})</option>}
                {meta.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {hint && <div className="muted">{hint}</div>}
            </div>
          );
        }

        if (typeof val === 'number') {
          return (
            <div key={key} className="field">
              <label>{label}</label>
              <input
                className="input mono"
                type="number"
                step="any"
                value={Number.isFinite(val) ? val : ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === '') {
                    updateKey(key, 0);
                  } else {
                    const n = Number(raw);
                    if (Number.isFinite(n)) updateKey(key, n);
                  }
                }}
              />
              {hint && <div className="muted">{hint}</div>}
            </div>
          );
        }

        if (typeof val === 'string' || val === null || val === undefined) {
          const strVal = val == null ? '' : val;
          const isMulti = Boolean(meta?.multiline) || strVal.includes('\n') || strVal.length > 90;
          return (
            <div key={key} className="field">
              <label>{label}</label>
              {isMulti ? (
                <textarea
                  className="textarea"
                  style={{ minHeight: 88 }}
                  value={strVal}
                  onChange={(e) => updateKey(key, e.target.value)}
                />
              ) : (
                <input
                  className="input"
                  value={strVal}
                  onChange={(e) => updateKey(key, e.target.value)}
                />
              )}
              {hint && <div className="muted">{hint}</div>}
            </div>
          );
        }

        if (Array.isArray(val)) {
          const allObjects = val.length > 0 && val.every((x) => isPlainObject(x));
          const isKnownObjArray =
            key === 'PathSubstitutions' ||
            key === 'PluginRepositories' ||
            key === 'MetadataOptions' ||
            key === 'TunerHosts' ||
            key === 'ListingProviders' ||
            key === 'CastReceiverApplications';
          if (allObjects || (val.length === 0 && isKnownObjArray)) {
            return (
              <ObjectArrayEditor
                key={key}
                title={label}
                rawKey={key}
                items={val as Array<Record<string, unknown>>}
                onChange={(next) => updateKey(key, next)}
              />
            );
          }
          const isNumArr =
            (val.length > 0 && val.every((x) => typeof x === 'number')) ||
            key === 'WidthResolutions';
          return (
            <div key={key} className="field">
              <label>{label}</label>
              <PrimitiveArrayEditor
                items={val.map((x) => (typeof x === 'number' ? x : String(x)))}
                numeric={isNumArr}
                onChange={(next) => updateKey(key, next)}
              />
              {hint && <div className="muted">{hint}</div>}
            </div>
          );
        }

        if (isPlainObject(val)) {
          return (
            <NestedObjectCard
              key={key}
              title={label}
              rawKey={key}
              value={val}
              onChange={(next) => updateKey(key, next)}
            />
          );
        }

        return null;
      })}
    </div>
  );
}

export function StructuredConfigForm({
  value,
  onChange,
  searchable = true,
  emptyText = '当前模块暂无可编辑字段',
}: StructuredConfigFormProps) {
  const [query, setQuery] = useState('');
  const keys = Object.keys(value);

  if (keys.length === 0) {
    return <div className="muted">{emptyText}</div>;
  }

  return (
    <div className="col" style={{ gap: 10 }}>
      {searchable && keys.length > 6 && (
        <div className="row" style={{ position: 'relative' }}>
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: 10,
              color: 'var(--ink-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder="搜索配置项名称…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      )}
      <FieldList obj={value} onChange={onChange} filterQuery={query} />
    </div>
  );
}

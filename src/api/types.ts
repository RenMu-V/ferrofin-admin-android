export type ThemeMode = 'cyanrose' | 'dark';

export interface PublicProfile {
  id: string;
  name: string;
  serverUrl: string;
  apiKeyMasked: string;
  createdAtMs: number;
}

export interface ProfileStorePublic {
  profiles: PublicProfile[];
  activeProfileId: string | null;
  theme: ThemeMode;
}

export interface ServerTestResult {
  serverName: string;
  version: string;
  serverId: string;
  normalizedUrl: string;
}

export interface SystemInfoDto {
  ServerName?: string;
  Version?: string;
  ProductName?: string;
  OperatingSystem?: string;
  OperatingSystemDisplayName?: string;
  Id?: string;
  LocalAddress?: string;
  HasPendingRestart?: boolean;
  CanSelfRestart?: boolean;
  WebSocketPortNumber?: number;
  ProgramDataPath?: string;
  CachePath?: string;
  LogPath?: string;
}

export interface SystemStorageDto {
  ProgramDataFolder?: { Path?: string; FreeSpace?: number; UsedSpace?: number };
  CacheFolder?: { Path?: string; FreeSpace?: number; UsedSpace?: number };
  LogFolder?: { Path?: string; FreeSpace?: number; UsedSpace?: number };
  Libraries?: Array<{
    Id?: string;
    Name?: string;
    Folders?: Array<{ Path?: string; FreeSpace?: number; UsedSpace?: number }>;
  }>;
}

export interface SessionDto {
  Id?: string;
  UserId?: string;
  UserName?: string;
  Client?: string;
  DeviceName?: string;
  DeviceId?: string;
  ApplicationVersion?: string;
  RemoteEndPoint?: string;
  LastActivityDate?: string;
  NowPlayingItem?: {
    Id?: string;
    Name?: string;
    SeriesName?: string;
    Type?: string;
    RunTimeTicks?: number;
  };
  PlayState?: {
    PositionTicks?: number;
    IsPaused?: boolean;
    PlayMethod?: string;
  };
}

export interface ActivityLogEntryDto {
  Id?: number;
  Name?: string;
  ShortOverview?: string;
  Type?: string;
  Date?: string;
  Severity?: string;
}

export interface LogFileDto {
  Name?: string;
  Size?: number;
  DateModified?: string;
}

export interface VirtualFolderDto {
  Name?: string;
  ItemId?: string;
  CollectionType?: string;
  Locations?: string[];
  PrimaryImageItemId?: string;
  RefreshProgress?: number;
  RefreshStatus?: string;
  LibraryOptions?: LibraryOptionsDto;
}

export interface LibraryOptionInfoDto {
  Name?: string;
  DefaultEnabled?: boolean;
}

export interface LibraryImageOptionDto {
  Type?: string;
  Limit?: number;
  MinWidth?: number;
}

export interface LibraryTypeOptionsDto {
  Type?: string;
  MetadataFetchers?: LibraryOptionInfoDto[];
  ImageFetchers?: LibraryOptionInfoDto[];
  SimilarItemProviders?: LibraryOptionInfoDto[];
  SupportedImageTypes?: string[];
  DefaultImageOptions?: LibraryImageOptionDto[];
}

export interface LibraryOptionsResultDto {
  MetadataSavers?: LibraryOptionInfoDto[];
  MetadataReaders?: LibraryOptionInfoDto[];
  SubtitleFetchers?: LibraryOptionInfoDto[];
  LyricFetchers?: LibraryOptionInfoDto[];
  MediaSegmentProviders?: LibraryOptionInfoDto[];
  TypeOptions?: LibraryTypeOptionsDto[];
}

export interface TypeOptionConfigDto {
  Type?: string;
  MetadataFetchers?: string[];
  MetadataFetcherOrder?: string[];
  ImageFetchers?: string[];
  ImageFetcherOrder?: string[];
  ImageOptions?: LibraryImageOptionDto[];
  SimilarItemProviders?: string[];
  SimilarItemProviderOrder?: string[];
}

export interface LibraryOptionsDto {
  Enabled?: boolean;
  EnablePhotos?: boolean;
  EnableRealtimeMonitor?: boolean;
  EnableLUFSScan?: boolean;
  EnableChapterImageExtraction?: boolean;
  ExtractChapterImagesDuringLibraryScan?: boolean;
  EnableTrickplayImageExtraction?: boolean;
  ExtractTrickplayImagesDuringLibraryScan?: boolean;
  SaveLocalMetadata?: boolean;
  EnableInternetProviders?: boolean;
  EnableAutomaticSeriesGrouping?: boolean;
  EnableEmbeddedTitles?: boolean;
  EnableEmbeddedExtrasTitles?: boolean;
  EnableEmbeddedEpisodeInfos?: boolean;
  AutomaticRefreshIntervalDays?: number;
  PreferredMetadataLanguage?: string | null;
  MetadataCountryCode?: string | null;
  SeasonZeroDisplayName?: string;
  MetadataSavers?: string[] | null;
  DisabledLocalMetadataReaders?: string[];
  LocalMetadataReaderOrder?: string[] | null;
  DisabledSubtitleFetchers?: string[];
  SubtitleFetcherOrder?: string[];
  DisabledMediaSegmentProviders?: string[];
  MediaSegmentProviderOrder?: string[];
  SkipSubtitlesIfEmbeddedSubtitlesPresent?: boolean;
  SkipSubtitlesIfAudioTrackMatches?: boolean;
  SubtitleDownloadLanguages?: string[] | null;
  RequirePerfectSubtitleMatch?: boolean;
  SaveSubtitlesWithMedia?: boolean;
  SaveLyricsWithMedia?: boolean;
  SaveTrickplayWithMedia?: boolean;
  DisabledLyricFetchers?: string[];
  LyricFetcherOrder?: string[];
  PreferNonstandardArtistsTag?: boolean;
  UseCustomTagDelimiters?: boolean;
  CustomTagDelimiters?: string[];
  DelimiterWhitelist?: string[];
  AutomaticallyAddToCollection?: boolean;
  AllowEmbeddedSubtitles?: string | number;
  TypeOptions?: TypeOptionConfigDto[];
  [key: string]: unknown;
}

export interface ServerSettingOptionDto {
  Value: string;
  Label: string;
  Note?: string;
}

export type ServerSettingGroup =
  | 'Network'
  | 'Library'
  | 'Trickplay'
  | 'Images'
  | 'Providers'
  | 'Performance'
  | 'Logging'
  | 'Plugins'
  | 'System';

export type ServerSettingKind =
  | 'Bool'
  | 'Integer'
  | 'CountOrAuto'
  | 'Text'
  | 'Url'
  | 'Path'
  | 'PathList'
  | 'NumberList'
  | 'Secret'
  | 'Choice';

export interface ServerSettingDto {
  Key: string;
  Label: string;
  Group: ServerSettingGroup;
  Kind: ServerSettingKind;
  Unit?: string;
  Description: string;
  Note?: string;
  EnvVar?: string;
  Flag?: string;
  Default?: string;
  Value?: unknown;
  SavedValue?: unknown;
  Source: string;
  Editable: boolean;
  LockedReason?: string;
  Applies: 'Restart' | 'ProcessRestart' | 'Immediately' | string;
  Min?: number;
  Max?: number;
  Options?: ServerSettingOptionDto[];
  Store: string;
  Custom?: boolean;
}

export interface ServerSettingsDto {
  ConfigFile: string;
  ConfigFileWritable: boolean;
  RestartPending: boolean;
  Settings: ServerSettingDto[];
}

export interface ServerSettingsUpdateResultDto {
  Changed: string[];
  RestartRequired: boolean;
  ProcessRestartRequired: string[];
  AppliedNow: string[];
}

export interface PlayDailyDto {
  Date: string;
  Plays: number;
  WatchedMs: number;
  BytesSent?: number;
}

export interface PlayRecentDto {
  ItemId: string;
  ItemName: string;
  StartedAt: string;
  WatchedMs: number;
  Completed: boolean;
  PlayMethod?: string;
}

export interface PlayUserDetailDto {
  Summary: PlaybackUserRowDto;
  Daily: PlayDailyDto[];
  Recent: PlayRecentDto[];
}

export interface PlayItemRowDto {
  ItemId: string;
  Name: string;
  SeriesName?: string;
  RuntimeMs?: number;
  Plays: number;
  UniqueUsers: number;
  WatchedMs: number;
  AvgWatchedMs: number;
  CompletionRate: number;
  LiveNow: number;
}

export interface PlayItemUserDto {
  UserId: string;
  Name: string;
  Plays: number;
  WatchedMs: number;
}

export interface PlayItemDetailDto {
  Summary: PlayItemRowDto;
  Daily: PlayDailyDto[];
  PerUser: PlayItemUserDto[];
}

export interface ScheduledTaskDto {
  Id?: string;
  Name?: string;
  Key?: string;
  Category?: string;
  Description?: string;
  State?: string;
  CurrentProgressPercentage?: number;
  LastExecutionResult?: {
    StartTimeUtc?: string;
    EndTimeUtc?: string;
    Status?: string;
    ErrorMessage?: string;
  };
  Triggers?: Array<Record<string, unknown>>;
}

export interface FileSystemEntryInfo {
  Name: string;
  Path: string;
  Type: string;
}

export interface CoverStyleDto {
  Index: number;
  Name: string;
  Description: string;
  Motion: string;
  Slots: number;
  Poster: boolean;
}

export interface CoverFontDto {
  Key: string;
  Label: string;
  Cjk: boolean;
}

export interface CoverCatalogDto {
  Styles: CoverStyleDto[];
  Fonts: CoverFontDto[];
}

export interface CoverGenerateRequestDto {
  StyleIndex: number;
  Animated: boolean;
  AnimationFormat: string;
  AnimationDuration: number;
  AnimationFps: number;
  TitleZh?: string;
  TitleEn?: string;
  MainFont: string;
  SubFont: string;
  AccentColor?: string;
  BlurSize: number;
  ColorRatio: number;
  Seed?: number;
  ExcludeItemIds?: string[];
  PinItemIds?: string[];
  AutoRotateDays?: number;
  LastRotatedAt?: string;
}

export interface CoverGenerateResultDto {
  MimeType: string;
  DataBase64: string;
  SizeBytes: number;
  SourceCount: number;
  StyleIndex: number;
  StyleName: string;
  Animated: boolean;
  Applied: boolean;
  Seed: number;
  SampledItemIds?: string[];
  PoolCount?: number;
}

export interface UserPolicyDto {
  IsAdministrator?: boolean;
  IsDisabled?: boolean;
  IsHidden?: boolean;
  EnableAllFolders?: boolean;
  EnabledFolders?: string[];
  EnableVideoPlaybackTranscoding?: boolean;
  EnableAudioPlaybackTranscoding?: boolean;
  EnablePlaybackRemuxing?: boolean;
  EnableMediaPlayback?: boolean;
  EnableContentDownloading?: boolean;
  MaxActiveSessions?: number;
  [key: string]: unknown;
}

export interface UserDto {
  Id: string;
  Name: string;
  LastLoginDate?: string;
  LastActivityDate?: string;
  HasPassword?: boolean;
  Policy?: UserPolicyDto;
}

export interface DeviceInfoDto {
  Id?: string;
  Name?: string;
  AppName?: string;
  AppVersion?: string;
  LastUserName?: string;
  LastUserId?: string;
  DateLastActivity?: string;
}

export interface ApiKeyInfoDto {
  AccessToken?: string;
  AppName?: string;
  DateCreated?: string;
  DateLastActivity?: string;
}

export interface PluginInfoDto {
  Id?: string;
  Name?: string;
  Version?: string;
  Status?: string;
  Description?: string;
  HasImage?: boolean;
}

export interface BackupManifestDto {
  Path?: string;
  ServerVersion?: string;
  BackupEngineVersion?: string;
  DateCreated?: string;
}

export interface RepositoryInfoDto {
  Name?: string;
  Url?: string;
  Enabled?: boolean;
}

export interface PlaybackTopItemDto {
  ItemId?: string;
  Name?: string;
  Plays?: number;
  WatchedMs?: number;
}

export interface PlaybackTopUserDto {
  UserId?: string;
  Name?: string;
  Plays?: number;
  WatchedMs?: number;
}

export interface PlaybackTopTrafficUserDto {
  UserId?: string;
  Name?: string;
  BytesSent?: number;
  MediaBytesSent?: number;
  RequestCount?: number;
}

export interface PlaybackLiveSessionDto {
  Platform?: ClientPlatform;
  ClientApp?: string;
  UserId?: string;
  UserName?: string;
  ItemId?: string;
  ItemName?: string;
  PositionMs?: number;
  RuntimeMs?: number;
  IsPaused?: boolean;
  PlayMethod?: string;
  Client?: string;
  DeviceId?: string;
  StartedAt?: string;
}

export type ClientPlatform =
  | 'android'
  | 'ios'
  | 'ipados'
  | 'macos'
  | 'windows'
  | 'linux'
  | 'tvos'
  | 'androidtv'
  | 'tv'
  | 'web'
  | 'pc'
  | 'other';
export type ClientAccessMode = 'disabled' | 'blacklist' | 'whitelist';
export type ClientRuleKind = 'app' | 'platform' | 'keyword';
export type ClientAccessDecision = 'allowed' | 'blocked' | 'mixed';

export interface ClientAccessRule {
  Kind: ClientRuleKind;
  Value: string;
}

export interface ClientAccessSettings {
  Mode: ClientAccessMode;
  AllowWebLogin: boolean;
  AllowUnknown: boolean;
  Blacklist: ClientAccessRule[];
  Whitelist: ClientAccessRule[];
  MaxConcurrentStreams?: number;
  UserMaxStreams?: Record<string, number>;
}

export interface ClientMetricsDto {
  Plays: number;
  WatchedMs: number;
  BytesSent: number;
  MediaBytesSent: number;
  RequestCount: number;
  LastSeenAt?: string;
}

export interface ClientSummaryDto {
  Name: string;
  Platforms: ClientPlatform[];
  ActiveUsers: number;
  TrafficShare: number;
  PlayShare: number;
  Metrics: ClientMetricsDto;
  Access: ClientAccessDecision;
}

export interface ClientDistributionDto {
  Platforms: ClientSummaryDto[];
  Apps: ClientSummaryDto[];
}

export interface ClientDetailDto {
  Summary: ClientSummaryDto;
  Users: { UserId: string; Name: string; Metrics: ClientMetricsDto }[];
  Variants: {
    Platform: ClientPlatform;
    RawClient: string;
    Device: string;
    UserAgent: string;
    Access: ClientAccessDecision;
  }[];
}

export interface PlaybackUserRowDto {
  UserId?: string;
  Name?: string;
  Plays?: number;
  DistinctItems?: number;
  WatchedMs?: number;
  AvgWatchedMs?: number;
  CompletedPlays?: number;
  LiveNow?: number;
  LastPlayedAt?: string;
  BytesSent?: number;
  MediaBytesSent?: number;
  RequestCount?: number;
  LastItemName?: string;
  LastClient?: string;
}

export interface PlaybackOverviewDto {
  LiveSessions?: number;
  LiveUsers?: number;
  Plays?: number;
  WatchedMs?: number;
  AvgWatchedMs?: number;
  ActiveUsers?: number;
  TopItems?: PlaybackTopItemDto[];
  TopUsers?: PlaybackTopUserDto[];
  TotalBytesSent?: number;
  MediaBytesSent?: number;
  TopTrafficUsers?: PlaybackTopTrafficUserDto[];
}

export type RequestCategory =
  | 'login'
  | 'library'
  | 'item_detail'
  | 'playback'
  | 'images'
  | 'other';

export type ActionTraceKind = 'login' | 'library' | 'playback';

export interface RequestCategoryCountsDto {
  Login: number;
  Library: number;
  ItemDetail: number;
  Playback: number;
  Images: number;
  Other: number;
}

export interface RequestCategorySummaryDto {
  Category: RequestCategory;
  Requests: number;
  Errors: number;
  Share: number;
  BytesSent: number;
}

export interface ClientRequestFrequencyDto {
  ClientApp: string;
  Platforms: ClientPlatform[];
  TotalRequests: number;
  ErrorRequests: number;
  PeakRpm: number;
  Plays: number;
  AvgRequestsPerPlay: number;
  Categories: RequestCategoryCountsDto;
  BytesSent: number;
  LastSeenAt?: string;
}

export interface RequestEndpointSummaryDto {
  Category: RequestCategory;
  Endpoint: string;
  RequestCount: number;
  ErrorCount: number;
  Share: number;
  BytesSent: number;
  TopClientApp: string;
}

export interface TraceEndpointCountDto {
  Category: RequestCategory;
  Endpoint: string;
  Count: number;
  Errors: number;
}

export interface ActionRequestTraceDto {
  Kind: ActionTraceKind;
  UserId?: string;
  UserName: string;
  ClientApp: string;
  Platform: ClientPlatform;
  Device: string;
  TargetId?: string;
  TargetName: string;
  StartedAt: string;
  LastAt: string;
  DurationMs: number;
  TotalRequests: number;
  ErrorRequests: number;
  BytesSent: number;
  Endpoints: TraceEndpointCountDto[];
}

export interface RequestFrequencyDto {
  TotalRequests: number;
  ErrorRequests: number;
  PeakRpm: number;
  Plays: number;
  AvgRequestsPerPlay: number;
  Categories: RequestCategorySummaryDto[];
  Clients: ClientRequestFrequencyDto[];
  TopEndpoints: RequestEndpointSummaryDto[];
  RecentTraces: ActionRequestTraceDto[];
}

export interface BreakdownBucketDto {
  Label: string;
  Plays: number;
  WatchedMs: number;
}

export interface DailyUserSliceDto {
  UserId: string;
  UserName: string;
  Plays: number;
  WatchedMs: number;
}

export interface PlaybackDailyActivityDto {
  Date: string;
  Plays: number;
  WatchedMs: number;
  UniqueUsers: number;
  ByUser: DailyUserSliceDto[];
}

export interface DurationBucketDto {
  BucketMinutes: number;
  Label: string;
  Plays: number;
}

export interface PlaybackReportDto {
  RangeDays: number;
  TotalPlays: number;
  TotalWatchedMs: number;
  AvailableItemTypes: string[];
  DailyActivity: PlaybackDailyActivityDto[];
  PlayMethods: BreakdownBucketDto[];
  ItemTypes: BreakdownBucketDto[];
  Clients: BreakdownBucketDto[];
  Devices: BreakdownBucketDto[];
  TopTvShows: BreakdownBucketDto[];
  TopMovies: BreakdownBucketDto[];
  WeekdayMs: number[];
  HourMs: number[];
  HeatmapMs: number[][];
  DurationHistogram: DurationBucketDto[];
}

export interface PlaybackLogEntryDto {
  StartedAt: string;
  UserId: string;
  UserName: string;
  ItemId: string;
  ItemName: string;
  SeriesName?: string;
  ItemType: string;
  PlayMethod?: string;
  Client: string;
  DeviceName: string;
  WatchedMs: number;
  Completed: boolean;
}

export interface PlaybackDayLogDto {
  Date: string;
  Total: number;
  Items: PlaybackLogEntryDto[];
}

export interface PlaybackSettingsUserDto {
  UserId: string;
  Name: string;
  Ignored: boolean;
}

export interface PlaybackStatsSettingsDto {
  IgnoredUserIds: string[];
  RetentionDays: number;
  AvailableUsers: PlaybackSettingsUserDto[];
}

export interface PlaybackPruneResultDto {
  DeletedEvents: number;
  CutoffDate?: string;
}

import { useCallback, useEffect, useState } from 'react';
import { Activity, BarChart3, Film, Radio, RefreshCw, Users, X } from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import { formatBytes, formatDurationSeconds, formatTimeAgo } from '../api/format';
import { platformLabel } from '../components/ClientAccessCard';
import { ClientStatsPanel } from '../components/ClientStatsPanel';
import { PlaybackReportPanel } from '../components/PlaybackReportPanel';
import { PlaybackSettingsPanel } from '../components/PlaybackSettingsPanel';
import { RequestStatsPanel } from '../components/RequestStatsPanel';
import type {
  PlaybackLiveSessionDto,
  PlaybackOverviewDto,
  PlaybackUserRowDto,
  PlayItemDetailDto,
  PlayUserDetailDto,
} from '../api/types';

const RANGES = [
  { days: 1, label: '24 小时' },
  { days: 7, label: '近 7 天' },
  { days: 30, label: '近 30 天' },
  { days: 90, label: '近 90 天' },
];

type UserSortKey = 'BytesDesc' | 'PlaysDesc' | 'WatchedDesc';

const USER_SORTS: Array<{ key: UserSortKey; label: string }> = [
  { key: 'BytesDesc', label: '按流量' },
  { key: 'PlaysDesc', label: '按次数' },
  { key: 'WatchedDesc', label: '按时长' },
];

const HIGH_DAILY_TRAFFIC_BYTES = 30 * 1024 * 1024 * 1024;

export function StatsPage() {
  const [tab, setTab] = useState<'playback' | 'report' | 'clients' | 'requests' | 'settings'>('playback');
  const [clientRefresh, setClientRefresh] = useState(0);
  const [requestRefresh, setRequestRefresh] = useState(0);
  const [reportRefresh, setReportRefresh] = useState(0);
  const [settingsRefresh, setSettingsRefresh] = useState(0);
  const [rangeDays, setRangeDays] = useState(7);
  const [userSort, setUserSort] = useState<UserSortKey>('BytesDesc');
  const [overview, setOverview] = useState<PlaybackOverviewDto | null>(null);
  const [live, setLive] = useState<PlaybackLiveSessionDto[]>([]);
  const [userRows, setUserRows] = useState<PlaybackUserRowDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<
    | { title: string; kind: 'loading' }
    | { title: string; kind: 'error'; message: string }
    | { title: string; kind: 'user'; data: PlayUserDetailDto }
    | { title: string; kind: 'item'; data: PlayItemDetailDto }
    | null
  >(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, lv, us] = await Promise.all([
        ferrofinApi.get<PlaybackOverviewDto>('/Ferrofin/Playback/Overview', {
          query: { RangeDays: rangeDays },
        }),
        ferrofinApi.get<PlaybackLiveSessionDto[]>('/Ferrofin/Playback/Live').catch(() => []),
        ferrofinApi
          .get<{ Items?: PlaybackUserRowDto[] } | PlaybackUserRowDto[]>('/Ferrofin/Playback/Users', {
            query: { RangeDays: rangeDays, Sort: userSort, Page: 1, PageSize: 50 },
          })
          .catch(() => []),
      ]);
      setOverview(ov);
      setLive(Array.isArray(lv) ? lv : []);
      const parsedUsers = Array.isArray(us) ? us : us?.Items ?? [];
      setUserRows(parsedUsers);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, [rangeDays, userSort]);

  useEffect(() => {
    if (tab === 'playback') void loadAll();
  }, [loadAll, tab]);

  const openUserDetail = async (userId: string, title: string) => {
    setDetail({ title, kind: 'loading' });
    try {
      const data = await ferrofinApi.get<PlayUserDetailDto>(
        `/Ferrofin/Playback/Users/${encodeURIComponent(userId)}`,
        { query: { RangeDays: rangeDays } }
      );
      setDetail({ title, kind: 'user', data });
    } catch (err) {
      setDetail({ title, kind: 'error', message: `加载用户详情失败：${formatError(err)}` });
    }
  };

  const openItemDetail = async (itemId: string, title: string) => {
    setDetail({ title, kind: 'loading' });
    try {
      const data = await ferrofinApi.get<PlayItemDetailDto>(
        `/Ferrofin/Playback/Items/${encodeURIComponent(itemId)}`,
        { query: { RangeDays: rangeDays } }
      );
      setDetail({ title, kind: 'item', data });
    } catch (err) {
      setDetail({ title, kind: 'error', message: `加载影片详情失败：${formatError(err)}` });
    }
  };

  const isHighTraffic = (bytes?: number) => {
    const val = bytes ?? 0;
    return val / Math.max(1, rangeDays) >= HIGH_DAILY_TRAFFIC_BYTES;
  };

  return (
    <>
      <div className="row-between">
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>播放与流量统计</h2>
          <div className="muted">实时在播、流量统计、请求频率与观看排行</div>
        </div>
        <button className="btn btn-sm" type="button" onClick={() => {
          if (tab === 'clients') setClientRefresh((value) => value + 1);
          else if (tab === 'requests') setRequestRefresh((value) => value + 1);
          else if (tab === 'report') setReportRefresh((value) => value + 1);
          else if (tab === 'settings') setSettingsRefresh((value) => value + 1);
          else void loadAll();
        }} disabled={tab === 'playback' && loading}>
          <RefreshCw size={14} className={tab === 'playback' && loading ? 'spin' : ''} />
          刷新
        </button>
      </div>

      <div className="segmented" style={{ flexWrap: 'wrap' }}>
        <button type="button" className={tab === 'playback' ? 'active' : ''} onClick={() => setTab('playback')}>播放统计</button>
        <button type="button" className={tab === 'report' ? 'active' : ''} onClick={() => setTab('report')}>深度分析</button>
        <button type="button" className={tab === 'clients' ? 'active' : ''} onClick={() => setTab('clients')}>客户端</button>
        <button type="button" className={tab === 'requests' ? 'active' : ''} onClick={() => setTab('requests')}>请求频率</button>
        <button type="button" className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>设置</button>
      </div>

      {tab !== 'settings' && (
        <div className="segmented">
          {RANGES.map((r) => (
            <button
              key={r.days}
              type="button"
              className={rangeDays === r.days ? 'active' : ''}
              onClick={() => setRangeDays(r.days)}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'clients' ? (
        <ClientStatsPanel rangeDays={rangeDays} refresh={clientRefresh} />
      ) : tab === 'requests' ? (
        <RequestStatsPanel rangeDays={rangeDays} refresh={requestRefresh} />
      ) : tab === 'report' ? (
        <PlaybackReportPanel rangeDays={rangeDays} refresh={reportRefresh} />
      ) : tab === 'settings' ? (
        <PlaybackSettingsPanel refresh={settingsRefresh} />
      ) : (
        <>
      {error && <div className="banner error">{error}</div>}

      <div className="kpi-grid">
        <div className="kpi-box" style={{ gridColumn: '1 / -1' }}>
          <div className="kpi-label">窗口总出站流量</div>
          <div className="row-between" style={{ alignItems: 'baseline' }}>
            <div className="kpi-value pink">{formatBytes(overview?.TotalBytesSent ?? 0)}</div>
            <span className="muted">媒体流 {formatBytes(overview?.MediaBytesSent ?? 0)}</span>
          </div>
        </div>
        <div className="kpi-box">
          <div className="kpi-label">实时播放会话</div>
          <div className="kpi-value cyan">{overview?.LiveSessions ?? live.length}</div>
        </div>
        <div className="kpi-box">
          <div className="kpi-label">累计播放次数</div>
          <div className="kpi-value pink">{overview?.Plays ?? 0}</div>
        </div>
        <div className="kpi-box">
          <div className="kpi-label">总观看时长</div>
          <div className="kpi-value" style={{ fontSize: 16 }}>
            {formatDurationSeconds((overview?.WatchedMs ?? 0) / 1000)}
          </div>
        </div>
        <div className="kpi-box">
          <div className="kpi-label">活跃观影用户</div>
          <div className="kpi-value">{overview?.ActiveUsers ?? 0}</div>
        </div>
      </div>

      <div className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <Activity size={16} color="var(--pink-main)" />
            流量消耗 Top 5
          </h3>
        </div>
        {(overview?.TopTrafficUsers ?? []).length === 0 ? (
          <div className="muted">该时间窗口内暂无流量数据</div>
        ) : (
          (overview?.TopTrafficUsers ?? []).map((u, idx) => (
            <div
              key={u.UserId || idx}
              className="list-item row-between"
              style={{ cursor: 'pointer' }}
              onClick={() =>
                u.UserId &&
                void openUserDetail(u.UserId, `${u.Name || '用户'} 流量与播放详情`)
              }
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong>
                  #{idx + 1} {u.Name || '未命名'}
                </strong>
                <div className="muted">
                  媒体流 {formatBytes(u.MediaBytesSent ?? 0)} · {u.RequestCount ?? 0} 次请求
                </div>
              </div>
              <span className={`chip ${isHighTraffic(u.BytesSent) ? 'danger' : 'pink'}`}>
                {formatBytes(u.BytesSent ?? 0)}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <Radio size={16} color="var(--cyan-main)" />
            当前实时播放
          </h3>
          <span className="chip cyan">{live.length} 路</span>
        </div>
        {live.length === 0 ? (
          <div className="muted">当前无正在播放的会话</div>
        ) : (
          live.map((s, idx) => (
            <div key={`${s.UserId}-${s.ItemId}-${idx}`} className="list-item col" style={{ gap: 4 }}>
              <div className="row-between">
                <strong>{s.ItemName || '未知影片'}</strong>
                <span className={`chip ${s.IsPaused ? 'warn' : 'success'}`}>
                  {s.IsPaused ? '已暂停' : '播放中'}
                </span>
              </div>
              <div className="muted">
                {s.UserName || '用户'} · {s.ClientApp || s.Client || '客户端'}
                {s.Platform && ` · ${platformLabel(s.Platform)}`} · {s.PlayMethod || 'DirectPlay'} ·{' '}
                {formatTimeAgo(s.StartedAt)}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <Users size={16} color="var(--cyan-main)" />
            用户流量与观看榜
          </h3>
          <BarChart3 size={15} color="var(--ink-muted)" />
        </div>
        <div className="segmented">
          {USER_SORTS.map((s) => (
            <button
              key={s.key}
              type="button"
              className={userSort === s.key ? 'active' : ''}
              onClick={() => setUserSort(s.key)}
            >
              {s.label}
            </button>
          ))}
        </div>
        {userRows.length === 0 && (overview?.TopUsers ?? []).length === 0 ? (
          <div className="muted">暂无用户统计数据</div>
        ) : userRows.length > 0 ? (
          userRows.map((u, idx) => (
            <div
              key={u.UserId || idx}
              className="list-item row-between"
              style={{ cursor: 'pointer' }}
              onClick={() =>
                u.UserId &&
                void openUserDetail(u.UserId, `${u.Name || '用户'} 流量与播放详情`)
              }
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="row" style={{ gap: 6 }}>
                  <strong>{u.Name || '用户'}</strong>
                  {u.LiveNow ? <span className="chip success">在线 {u.LiveNow}</span> : null}
                </div>
                <div className="muted">
                  {u.Plays ?? 0} 次播放 · 完播 {u.CompletedPlays ?? 0} ·{' '}
                  {formatDurationSeconds((u.WatchedMs ?? 0) / 1000)}
                </div>
                {u.LastItemName && (
                  <div className="muted">
                    最近观看：{u.LastItemName}
                    {u.LastClient ? ` · ${u.LastClient}` : ''}
                  </div>
                )}
                {(u.MediaBytesSent ?? 0) > 0 && (
                  <div className="muted">媒体流 {formatBytes(u.MediaBytesSent ?? 0)}</div>
                )}
              </div>
              <span className={`chip ${isHighTraffic(u.BytesSent) ? 'danger' : 'cyan'}`}>
                {formatBytes(u.BytesSent ?? 0)}
              </span>
            </div>
          ))
        ) : (
          (overview?.TopUsers ?? []).map((u, idx) => (
            <div key={u.UserId || idx} className="list-item row-between">
              <strong>{u.Name || '用户'}</strong>
              <span className="chip cyan">
                {u.Plays ?? 0} 次 · {formatDurationSeconds((u.WatchedMs ?? 0) / 1000)}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <Film size={16} color="var(--pink-main)" />
            热门影片排行
          </h3>
        </div>
        {(overview?.TopItems ?? []).length === 0 ? (
          <div className="muted">该时间窗口内暂无播放记录</div>
        ) : (
          (overview?.TopItems ?? []).map((it, idx) => (
            <div
              key={it.ItemId || idx}
              className="list-item row-between"
              style={{ cursor: 'pointer' }}
              onClick={() =>
                it.ItemId && void openItemDetail(it.ItemId, it.Name || '影片详情')
              }
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong>
                  #{idx + 1} {it.Name || '未命名'}
                </strong>
                <div className="muted">
                  累计观看 {formatDurationSeconds((it.WatchedMs ?? 0) / 1000)}
                </div>
              </div>
              <span className="chip pink">{it.Plays ?? 0} 次</span>
            </div>
          ))
        )}
      </div>

        </>
      )}
      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>{detail.title}</strong>
              <button className="btn btn-icon" type="button" onClick={() => setDetail(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              {detail.kind === 'loading' && <div className="muted">正在加载统计详情…</div>}
              {detail.kind === 'error' && <div className="banner error">{detail.message}</div>}
              {detail.kind === 'user' && (
                <div className="col" style={{ gap: 12 }}>
                  <div className="kpi-grid">
                    <div className="kpi-box">
                      <div className="kpi-label">播放次数 / 完播</div>
                      <div className="kpi-value cyan">
                        {detail.data.Summary?.Plays ?? 0} / {detail.data.Summary?.CompletedPlays ?? 0}
                      </div>
                    </div>
                    <div className="kpi-box">
                      <div className="kpi-label">累计观看时长</div>
                      <div className="kpi-value pink">
                        {formatDurationSeconds((detail.data.Summary?.WatchedMs ?? 0) / 1000)}
                      </div>
                    </div>
                    <div className="kpi-box">
                      <div className="kpi-label">出站总流量</div>
                      <div className="kpi-value">
                        {formatBytes(detail.data.Summary?.BytesSent ?? 0)}
                      </div>
                    </div>
                    <div className="kpi-box">
                      <div className="kpi-label">媒体流流量</div>
                      <div className="kpi-value">
                        {formatBytes(detail.data.Summary?.MediaBytesSent ?? 0)}
                      </div>
                    </div>
                  </div>

                  {(() => {
                    const activeDays = (detail.data.Daily ?? []).filter(
                      (d) => d.Plays > 0 || (d.BytesSent ?? 0) > 0
                    );
                    if (activeDays.length === 0) return null;
                    return (
                      <div className="card col" style={{ padding: 11, gap: 6 }}>
                        <strong style={{ fontSize: 13 }}>活跃日期明细</strong>
                        {activeDays.slice(-14).reverse().map((d) => (
                          <div key={d.Date} className="row-between list-item">
                            <span className="mono">{d.Date}</span>
                            <div className="row" style={{ gap: 6 }}>
                              <span className="muted">
                                {d.Plays} 次 · {formatDurationSeconds(d.WatchedMs / 1000)}
                              </span>
                              {(d.BytesSent ?? 0) > 0 && (
                                <span className="chip cyan">{formatBytes(d.BytesSent ?? 0)}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  <div className="card col" style={{ padding: 11, gap: 6 }}>
                    <strong style={{ fontSize: 13 }}>
                      近期观看记录（{detail.data.Recent?.length ?? 0}）
                    </strong>
                    {(detail.data.Recent ?? []).length === 0 ? (
                      <div className="muted">该时段内暂无观看记录</div>
                    ) : (
                      (detail.data.Recent ?? []).map((r, idx) => (
                        <div key={`${r.ItemId}-${r.StartedAt}-${idx}`} className="list-item col" style={{ gap: 3 }}>
                          <div className="row-between">
                            <strong style={{ fontSize: 13 }}>{r.ItemName || '未命名影片'}</strong>
                            <span className={`chip ${r.Completed ? 'success' : ''}`}>
                              {r.Completed ? '已完播' : '未完播'}
                            </span>
                          </div>
                          <div className="muted">
                            观看 {formatDurationSeconds(r.WatchedMs / 1000)}
                            {r.PlayMethod ? ` · ${r.PlayMethod}` : ''} · {formatTimeAgo(r.StartedAt)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {detail.kind === 'item' && (
                <div className="col" style={{ gap: 12 }}>
                  {detail.data.Summary?.SeriesName && (
                    <div className="muted">所属剧集：{detail.data.Summary.SeriesName}</div>
                  )}
                  <div className="kpi-grid">
                    <div className="kpi-box">
                      <div className="kpi-label">播放次数</div>
                      <div className="kpi-value cyan">{detail.data.Summary?.Plays ?? 0}</div>
                    </div>
                    <div className="kpi-box">
                      <div className="kpi-label">观看人数</div>
                      <div className="kpi-value">{detail.data.Summary?.UniqueUsers ?? 0}</div>
                    </div>
                    <div className="kpi-box">
                      <div className="kpi-label">累计观看时长</div>
                      <div className="kpi-value pink">
                        {formatDurationSeconds((detail.data.Summary?.WatchedMs ?? 0) / 1000)}
                      </div>
                    </div>
                    <div className="kpi-box">
                      <div className="kpi-label">完播率</div>
                      <div className="kpi-value">
                        {Math.round((detail.data.Summary?.CompletionRate ?? 0) * 100)}%
                      </div>
                    </div>
                  </div>

                  <div className="card col" style={{ padding: 11, gap: 6 }}>
                    <strong style={{ fontSize: 13 }}>
                      观众明细（{detail.data.PerUser?.length ?? 0}）
                    </strong>
                    {(detail.data.PerUser ?? []).length === 0 ? (
                      <div className="muted">暂无观众记录</div>
                    ) : (
                      (detail.data.PerUser ?? []).map((u, idx) => (
                        <div key={u.UserId || idx} className="row-between list-item">
                          <strong>{u.Name || '用户'}</strong>
                          <span className="chip cyan">
                            {u.Plays} 次 · {formatDurationSeconds(u.WatchedMs / 1000)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {(() => {
                    const activeDays = (detail.data.Daily ?? []).filter((d) => d.Plays > 0);
                    if (activeDays.length === 0) return null;
                    return (
                      <div className="card col" style={{ padding: 11, gap: 6 }}>
                        <strong style={{ fontSize: 13 }}>按日播放记录</strong>
                        {activeDays.slice(-14).reverse().map((d) => (
                          <div key={d.Date} className="row-between list-item">
                            <span className="mono">{d.Date}</span>
                            <span className="muted">
                              {d.Plays} 次 · {formatDurationSeconds(d.WatchedMs / 1000)}
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

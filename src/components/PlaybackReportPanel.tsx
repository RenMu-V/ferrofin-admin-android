import { useEffect, useState } from 'react';
import { BarChart3, Clock, Film, Layers, Tv, X } from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import { formatDurationSeconds } from '../api/format';
import type {
  BreakdownBucketDto,
  PlaybackDayLogDto,
  PlaybackReportDto,
} from '../api/types';

const ITEM_TYPE_LABELS: Record<string, string> = {
  Movie: '电影',
  Episode: '剧集',
  Audio: '音乐',
  MusicVideo: 'MV',
  Video: '视频',
  Unknown: '其他',
};

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function typeLabel(raw: string): string {
  return ITEM_TYPE_LABELS[raw] || raw;
}

function BreakdownSection({
  title,
  rows,
  metric,
  translateType = false,
}: {
  title: string;
  rows: BreakdownBucketDto[];
  metric: 'time' | 'plays';
  translateType?: boolean;
}) {
  const sorted = [...rows].sort((a, b) =>
    metric === 'time' ? b.WatchedMs - a.WatchedMs : b.Plays - a.Plays,
  );
  const total = sorted.reduce((acc, r) => acc + (metric === 'time' ? r.WatchedMs : r.Plays), 0) || 1;

  return (
    <section className="card col">
      <h3 className="card-title">{title}</h3>
      {sorted.length === 0 ? (
        <div className="muted">暂无数据</div>
      ) : (
        sorted.map((r) => {
          const val = metric === 'time' ? r.WatchedMs : r.Plays;
          const pct = Math.round((val / total) * 100);
          return (
            <div key={r.Label} className="col" style={{ gap: 4 }}>
              <div className="row-between" style={{ gap: 8 }}>
                <strong style={{ overflowWrap: 'anywhere', fontSize: 13 }}>
                  {translateType ? typeLabel(r.Label) : r.Label}
                </strong>
                <span className="muted" style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                  {metric === 'time'
                    ? `${formatDurationSeconds(r.WatchedMs / 1000)} · ${r.Plays}次 (${pct}%)`
                    : `${r.Plays} 次 · ${formatDurationSeconds(r.WatchedMs / 1000)} (${pct}%)`}
                </span>
              </div>
              <meter value={val} max={total} style={{ width: '100%' }} />
            </div>
          );
        })
      )}
    </section>
  );
}

export function PlaybackReportPanel({
  rangeDays,
  refresh,
}: {
  rangeDays: number;
  refresh: number;
}) {
  const [metric, setMetric] = useState<'time' | 'plays'>('time');
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [data, setData] = useState<PlaybackReportDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dayLog, setDayLog] = useState<PlaybackDayLogDto | null>(null);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayError, setDayError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const query: Record<string, string | number> = { RangeDays: rangeDays };
    if (selectedTypes.length > 0) {
      query.ItemTypes = selectedTypes.join(',');
    }
    ferrofinApi
      .get<PlaybackReportDto>('/Ferrofin/Playback/Report', { query })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(formatError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rangeDays, refresh, selectedTypes]);

  const openDayLog = async (date: string) => {
    setDayLoading(true);
    setDayError('');
    try {
      const query: Record<string, string> = { Date: date };
      if (selectedTypes.length > 0) query.ItemTypes = selectedTypes.join(',');
      const res = await ferrofinApi.get<PlaybackDayLogDto>('/Ferrofin/Playback/DayLog', { query });
      setDayLog(res);
    } catch (err) {
      setDayError(formatError(err));
      setDayLog({ Date: date, Total: 0, Items: [] });
    } finally {
      setDayLoading(false);
    }
  };

  const toggleType = (tp: string) => {
    setSelectedTypes((prev) =>
      prev.includes(tp) ? prev.filter((item) => item !== tp) : [...prev, tp],
    );
  };

  if (error) return <div className="banner error">{error}</div>;
  if (loading && !data) return <div className="muted">正在加载深度分析报表…</div>;
  if (!data) return null;

  const daily = data.DailyActivity ?? [];
  const maxDay = Math.max(
    1,
    ...daily.map((d) => (metric === 'time' ? d.WatchedMs : d.Plays)),
  );
  const weekdayMs = data.WeekdayMs ?? [0, 0, 0, 0, 0, 0, 0];
  const maxWeekday = Math.max(1, ...weekdayMs);
  const hourMs = data.HourMs ?? [];
  const maxHour = Math.max(1, ...hourMs);
  const hist = data.DurationHistogram ?? [];
  const maxHist = Math.max(1, ...hist.map((b) => b.Plays));

  return (
    <>
      <div className="segmented">
        <button
          type="button"
          className={metric === 'time' ? 'active' : ''}
          onClick={() => setMetric('time')}
        >
          按观看时长
        </button>
        <button
          type="button"
          className={metric === 'plays' ? 'active' : ''}
          onClick={() => setMetric('plays')}
        >
          按播放次数
        </button>
      </div>

      {(data.AvailableItemTypes ?? []).length > 0 && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm${selectedTypes.length === 0 ? ' active' : ''}`}
            onClick={() => setSelectedTypes([])}
          >
            全部类型
          </button>
          {data.AvailableItemTypes.map((tp) => {
            const active = selectedTypes.includes(tp);
            return (
              <button
                key={tp}
                type="button"
                className={`btn btn-sm${active ? ' active' : ''}`}
                onClick={() => toggleType(tp)}
              >
                {typeLabel(tp)}
              </button>
            );
          })}
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-box">
          <div className="kpi-label">报表播放次数</div>
          <div className="kpi-value cyan">{data.TotalPlays}</div>
        </div>
        <div className="kpi-box">
          <div className="kpi-label">报表累计时长</div>
          <div className="kpi-value pink" style={{ fontSize: 16 }}>
            {formatDurationSeconds(data.TotalWatchedMs / 1000)}
          </div>
        </div>
      </div>

      <section className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <BarChart3 size={16} color="var(--cyan-main)" />
            每日趋势（点击查看当日流水）
          </h3>
        </div>
        {daily.length === 0 ? (
          <div className="muted">所选时段暂无播放记录</div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: 4,
              height: 120,
              overflowX: 'auto',
              paddingTop: 8,
            }}
          >
            {daily.map((d) => {
              const v = metric === 'time' ? d.WatchedMs : d.Plays;
              const pct = v > 0 ? Math.max(6, Math.round((v / maxDay) * 100)) : 3;
              return (
                <button
                  key={d.Date}
                  type="button"
                  title={`${d.Date}: ${d.Plays} 次 · ${formatDurationSeconds(d.WatchedMs / 1000)}`}
                  onClick={() => void openDayLog(d.Date)}
                  style={{
                    flex: '1 0 12px',
                    minWidth: 12,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    border: 0,
                    background: 'transparent',
                    padding: 0,
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      width: '100%',
                      height: `${pct}%`,
                      borderRadius: '3px 3px 0 0',
                      background: v > 0 ? 'var(--cyan-main)' : 'rgba(128,148,164,0.22)',
                      display: 'block',
                    }}
                  />
                </button>
              );
            })}
          </div>
        )}
        <div className="muted" style={{ fontSize: 12 }}>
          点击任意日期柱条可展开当天全站播放明细
        </div>
      </section>

      <BreakdownSection title="播放方式分布" rows={data.PlayMethods ?? []} metric={metric} />
      <BreakdownSection
        title="媒体类型分布"
        rows={data.ItemTypes ?? []}
        metric={metric}
        translateType
      />
      <BreakdownSection title="客户端分布 Top 10" rows={data.Clients ?? []} metric={metric} />
      <BreakdownSection title="设备分布 Top 10" rows={data.Devices ?? []} metric={metric} />

      <section className="card col">
        <h3 className="card-title">
          <Tv size={16} color="var(--cyan-main)" />
          热门剧集 Top 10
        </h3>
        {(data.TopTvShows ?? []).length === 0 ? (
          <div className="muted">暂无剧集播放记录</div>
        ) : (
          data.TopTvShows.map((row, idx) => (
            <div key={row.Label} className="list-item row-between">
              <strong style={{ overflowWrap: 'anywhere' }}>
                #{idx + 1} {row.Label}
              </strong>
              <span className="chip cyan">
                {row.Plays} 集 · {formatDurationSeconds(row.WatchedMs / 1000)}
              </span>
            </div>
          ))
        )}
      </section>

      <section className="card col">
        <h3 className="card-title">
          <Film size={16} color="var(--pink-main)" />
          热门电影 Top 10
        </h3>
        {(data.TopMovies ?? []).length === 0 ? (
          <div className="muted">暂无电影播放记录</div>
        ) : (
          data.TopMovies.map((row, idx) => (
            <div key={row.Label} className="list-item row-between">
              <strong style={{ overflowWrap: 'anywhere' }}>
                #{idx + 1} {row.Label}
              </strong>
              <span className="chip pink">
                {row.Plays} 次 · {formatDurationSeconds(row.WatchedMs / 1000)}
              </span>
            </div>
          ))
        )}
      </section>

      <section className="card col">
        <h3 className="card-title">
          <Clock size={16} color="var(--cyan-main)" />
          星期与 24 小时活跃分布（+08:00）
        </h3>
        {weekdayMs.map((ms, idx) => (
          <div key={WEEKDAY_LABELS[idx]} className="col" style={{ gap: 2 }}>
            <div className="row-between" style={{ fontSize: 12 }}>
              <span>{WEEKDAY_LABELS[idx]}</span>
              <span className="muted">{formatDurationSeconds(ms / 1000)}</span>
            </div>
            <meter value={ms} max={maxWeekday} style={{ width: '100%' }} />
          </div>
        ))}
        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
          24 小时高峰分布（00–23 点）
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            gap: 2,
            height: 76,
            paddingTop: 4,
          }}
        >
          {Array.from({ length: 24 }, (_, hr) => {
            const v = hourMs[hr] ?? 0;
            const pct = v > 0 ? Math.max(6, Math.round((v / maxHour) * 100)) : 3;
            return (
              <div
                key={hr}
                title={`${String(hr).padStart(2, '0')}:00 — ${formatDurationSeconds(v / 1000)}`}
                style={{
                  flex: 1,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                }}
              >
                <span
                  style={{
                    width: '100%',
                    height: `${pct}%`,
                    borderRadius: '2px 2px 0 0',
                    background: v > 0 ? 'var(--pink-main)' : 'rgba(128,148,164,0.2)',
                    display: 'block',
                  }}
                />
              </div>
            );
          })}
        </div>
      </section>

      <section className="card col">
        <h3 className="card-title">
          <Layers size={16} color="var(--cyan-main)" />
          单次观看时长直方图（5 分钟分档）
        </h3>
        {hist.length === 0 ? (
          <div className="muted">暂无播放时长数据</div>
        ) : (
          hist.map((b) => (
            <div key={b.Label} className="col" style={{ gap: 2 }}>
              <div className="row-between" style={{ fontSize: 12 }}>
                <span>{b.Label}</span>
                <span className="muted">{b.Plays} 次</span>
              </div>
              <meter value={b.Plays} max={maxHist} style={{ width: '100%' }} />
            </div>
          ))
        )}
      </section>

      {dayLog && (
        <div className="modal-backdrop" onClick={() => setDayLog(null)}>
          <section
            className="modal-sheet"
            aria-label="当日播放流水"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <strong>
                {dayLog.Date} 播放流水（{dayLog.Total} 条）
              </strong>
              <button className="btn btn-icon" type="button" onClick={() => setDayLog(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body col" style={{ gap: 8 }}>
              {dayLoading && <div className="muted">正在加载…</div>}
              {dayError && <div className="banner error">{dayError}</div>}
              {!dayLoading && dayLog.Items.length === 0 && (
                <div className="muted">当天无匹配播放记录</div>
              )}
              {dayLog.Items.map((entry, idx) => (
                <div key={`${entry.StartedAt}-${idx}`} className="list-item col" style={{ gap: 3 }}>
                  <div className="row-between">
                    <strong style={{ overflowWrap: 'anywhere' }}>
                      {entry.SeriesName ? `${entry.SeriesName} · ${entry.ItemName}` : entry.ItemName}
                    </strong>
                    <span className="chip cyan">{formatDurationSeconds(entry.WatchedMs / 1000)}</span>
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {entry.UserName} · {typeLabel(entry.ItemType)} · {entry.PlayMethod || '—'} ·{' '}
                    {entry.Client} ({entry.DeviceName})
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

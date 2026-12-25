import { useEffect, useState } from 'react';
import { Activity, Layers, ListTree, Zap } from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import { formatBytes, formatDurationSeconds, formatTimeAgo } from '../api/format';
import type {
  ActionTraceKind,
  RequestCategory,
  RequestFrequencyDto,
} from '../api/types';
import { CLIENT_PLATFORMS } from './ClientAccessCard';

const CATEGORY_LABELS: Record<RequestCategory, string> = {
  login: '登录与会话',
  library: '媒体库浏览',
  item_detail: '影片详情',
  playback: '影片播放与进度',
  images: '图片与封面',
  other: '其他接口',
};

const ACTION_LABELS: Record<ActionTraceKind, string> = {
  login: '登录客户端',
  library: '打开媒体库',
  playback: '播放影片',
};

const ACTION_FILTERS: Array<{ key: '' | ActionTraceKind; label: string }> = [
  { key: '', label: '全部动作' },
  { key: 'playback', label: '播放影片' },
  { key: 'library', label: '打开媒体库' },
  { key: 'login', label: '登录' },
];

const percent = (share: number) => `${Math.round((share || 0) * 100)}%`;

export function RequestStatsPanel({ rangeDays, refresh }: { rangeDays: number; refresh: number }) {
  const [clientFilter, setClientFilter] = useState('');
  const [actionFilter, setActionFilter] = useState<'' | ActionTraceKind>('');
  const [knownClients, setKnownClients] = useState<string[]>([]);
  const [data, setData] = useState<RequestFrequencyDto | null>(null);
  const [error, setError] = useState('');
  const [legacy, setLegacy] = useState(false);

  useEffect(() => {
    let active = true;
    setError('');
    setLegacy(false);
    const query: Record<string, string | number> = { RangeDays: rangeDays };
    if (clientFilter) query.ClientApp = clientFilter;
    if (actionFilter) query.ActionKind = actionFilter;

    ferrofinApi
      .get<RequestFrequencyDto>('/Ferrofin/Playback/Requests', { query })
      .then((res) => {
        if (!active) return;
        setData(res);
        if (!clientFilter) {
          setKnownClients((res.Clients ?? []).map((c) => c.ClientApp).filter(Boolean));
        }
      })
      .catch((err) => {
        if (!active) return;
        const msg = formatError(err);
        if (/\b(404|501)\b/.test(msg)) {
          setLegacy(true);
        } else {
          setError(msg);
        }
      });

    return () => {
      active = false;
    };
  }, [rangeDays, refresh, clientFilter, actionFilter]);

  if (legacy) {
    return (
      <div className="banner">
        当前服务端尚未包含请求频率统计接口，升级服务端后即可查看明细。
      </div>
    );
  }

  const imageCat = data?.Categories.find((c) => c.Category === 'images');

  return (
    <>
      {error && <div className="banner error">{error}</div>}

      {knownClients.length > 0 && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${clientFilter === '' ? 'btn-primary' : ''}`}
            onClick={() => setClientFilter('')}
          >
            全部客户端
          </button>
          {knownClients.map((app) => (
            <button
              key={app}
              type="button"
              className={`btn btn-sm ${clientFilter.toLowerCase() === app.toLowerCase() ? 'btn-primary' : ''}`}
              onClick={() =>
                setClientFilter((prev) => (prev.toLowerCase() === app.toLowerCase() ? '' : app))
              }
            >
              {app}
            </button>
          ))}
        </div>
      )}

      {!error && !data && <div className="muted">正在加载请求频率统计…</div>}

      {data && (
        <>
          <div className="kpi-grid">
            <div className="kpi-box">
              <div className="kpi-label">总请求次数</div>
              <div className="kpi-value cyan">{data.TotalRequests}</div>
              <div className="muted">错误 {data.ErrorRequests} 次</div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">峰值频率 / 分钟</div>
              <div className="kpi-value pink">{data.PeakRpm}</div>
              <div className="muted">单分钟最高请求</div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">均次播放请求</div>
              <div className="kpi-value">
                {data.Plays > 0 ? data.AvgRequestsPerPlay.toFixed(1) : '—'}
              </div>
              <div className="muted">累计播放 {data.Plays} 次</div>
            </div>
            <div className="kpi-box">
              <div className="kpi-label">图片与封面占比</div>
              <div className="kpi-value">{percent(imageCat?.Share ?? 0)}</div>
              <div className="muted">{imageCat?.Requests ?? 0} 次请求</div>
            </div>
          </div>

          <section className="card col">
            <h3 className="card-title">
              <Layers size={15} color="var(--cyan-main)" />
              场景请求分布
            </h3>
            {data.Categories.map((cat) => (
              <div className="list-item col" key={cat.Category} style={{ gap: 4 }}>
                <div className="row-between">
                  <strong>{CATEGORY_LABELS[cat.Category]}</strong>
                  <span className="chip cyan">
                    {cat.Requests} 次 · {percent(cat.Share)}
                  </span>
                </div>
                <meter
                  aria-label={`${CATEGORY_LABELS[cat.Category]}占比`}
                  value={cat.Share}
                  min={0}
                  max={1}
                  style={{ width: '100%' }}
                />
                <div className="muted">
                  流量 {formatBytes(cat.BytesSent)} · 错误 {cat.Errors} 次
                </div>
              </div>
            ))}
          </section>

          <section className="card col">
            <h3 className="card-title">
              <Zap size={15} color="var(--pink-main)" />
              客户端请求频率对比
            </h3>
            {data.Clients.length === 0 ? (
              <div className="muted">所选时段内暂无客户端请求记录</div>
            ) : (
              data.Clients.map((c) => {
                const selected = clientFilter.toLowerCase() === c.ClientApp.toLowerCase();
                return (
                  <div
                    key={c.ClientApp}
                    className="list-item col"
                    style={{
                      gap: 5,
                      cursor: 'pointer',
                      borderColor: selected ? 'var(--cyan-main)' : undefined,
                    }}
                    onClick={() => setClientFilter(selected ? '' : c.ClientApp)}
                  >
                    <div className="row-between">
                      <strong style={{ overflowWrap: 'anywhere' }}>{c.ClientApp}</strong>
                      <div className="row" style={{ gap: 6 }}>
                        <span className={`chip ${c.PeakRpm >= 120 ? 'danger' : 'pink'}`}>
                          峰值 {c.PeakRpm}/分
                        </span>
                        <span className="chip cyan">{c.TotalRequests} 次</span>
                      </div>
                    </div>
                    <div className="muted">
                      {c.Platforms.map((p) => CLIENT_PLATFORMS[p]).join(' / ')}
                      {' · '}均次播放 {c.Plays > 0 ? c.AvgRequestsPerPlay.toFixed(1) : '—'}
                      {c.ErrorRequests > 0 ? ` · 错误 ${c.ErrorRequests}` : ''}
                      {c.LastSeenAt ? ` · ${formatTimeAgo(c.LastSeenAt)}` : ''}
                    </div>
                    <div className="muted">
                      登录 {c.Categories.Login} · 媒体库 {c.Categories.Library} · 详情{' '}
                      {c.Categories.ItemDetail} · 播放 {c.Categories.Playback} · 图片{' '}
                      {c.Categories.Images}
                    </div>
                  </div>
                );
              })
            )}
          </section>

          <section className="card col">
            <h3 className="card-title">
              <ListTree size={15} color="var(--cyan-main)" />
              高频请求接口 Top {data.TopEndpoints.length}
            </h3>
            {data.TopEndpoints.length === 0 ? (
              <div className="muted">暂无接口调用统计</div>
            ) : (
              data.TopEndpoints.map((ep) => (
                <div
                  key={`${ep.Category}-${ep.Endpoint}`}
                  className="list-item col"
                  style={{ gap: 3 }}
                >
                  <div className="row-between" style={{ gap: 8 }}>
                    <strong style={{ fontSize: 13, overflowWrap: 'anywhere' }}>
                      {ep.Endpoint}
                    </strong>
                    <span className={`chip ${ep.ErrorCount > 0 ? 'warn' : 'cyan'}`}>
                      {ep.RequestCount} 次
                    </span>
                  </div>
                  <div className="muted">
                    {CATEGORY_LABELS[ep.Category]} · 占比 {percent(ep.Share)} · 主客户端{' '}
                    {ep.TopClientApp || '—'}
                    {ep.ErrorCount > 0 ? ` · 错误 ${ep.ErrorCount}` : ''}
                    {ep.BytesSent > 0 ? ` · ${formatBytes(ep.BytesSent)}` : ''}
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="card col">
            <h3 className="card-title">
              <Activity size={15} color="var(--pink-main)" />
              近期单次行为实录
            </h3>
            <div className="segmented">
              {ACTION_FILTERS.map((f) => (
                <button
                  key={f.key || 'all'}
                  type="button"
                  className={actionFilter === f.key ? 'active' : ''}
                  onClick={() => setActionFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {data.RecentTraces.length === 0 ? (
              <div className="muted">当前运行周期内暂无匹配的登录、打开媒体库或播放实录</div>
            ) : (
              data.RecentTraces.map((t, idx) => (
                <div
                  key={`${t.Kind}-${t.StartedAt}-${idx}`}
                  className="list-item col"
                  style={{ gap: 6 }}
                >
                  <div className="row-between" style={{ gap: 6 }}>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <span className={`chip ${t.Kind === 'playback' ? 'pink' : 'cyan'}`}>
                        {ACTION_LABELS[t.Kind]}
                      </span>
                      <strong style={{ overflowWrap: 'anywhere' }}>
                        {t.TargetName ? `《${t.TargetName}》` : t.ClientApp}
                      </strong>
                    </div>
                    <span className={`chip ${t.ErrorRequests > 0 ? 'danger' : 'cyan'}`}>
                      共 {t.TotalRequests} 次
                    </span>
                  </div>
                  <div className="muted">
                    {t.UserName || '匿名'} · {t.ClientApp} · {CLIENT_PLATFORMS[t.Platform]}
                    {t.Device ? ` · ${t.Device}` : ''} · 耗时{' '}
                    {formatDurationSeconds(t.DurationMs / 1000)}
                    {t.BytesSent > 0 ? ` · ${formatBytes(t.BytesSent)}` : ''} ·{' '}
                    {formatTimeAgo(t.StartedAt)}
                  </div>
                  <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
                    {t.Endpoints.map((ep) => (
                      <span
                        key={`${ep.Category}-${ep.Endpoint}`}
                        className={`chip ${ep.Errors > 0 ? 'danger' : ''}`}
                        style={{ fontSize: 11 }}
                      >
                        {ep.Endpoint} ×{ep.Count}
                        {ep.Errors > 0 ? ` (错${ep.Errors})` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>
        </>
      )}
    </>
  );
}

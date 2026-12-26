import { useEffect, useRef, useState } from 'react';
import { ferrofinApi, formatError } from '../api/client';
import { formatBytes, formatDurationSeconds, formatTimeAgo } from '../api/format';
import type { ClientDetailDto, ClientDistributionDto, ClientSummaryDto } from '../api/types';
import { ClientAccessCard, platformLabel, useClientAccess } from './ClientAccessCard';

const ACCESS_LABELS = { allowed: '允许', blocked: '限制', mixed: '部分限制' };
const percent = (share: number) => `${Math.round(share * 100)}%`;

function ActivityTotals({ row }: { row: ClientSummaryDto }) {
  return (
    <div className="muted">
      {row.ActiveUsers} 人 · {row.Metrics.Plays} 次播放（{percent(row.PlayShare)}） ·{' '}
      {formatDurationSeconds(row.Metrics.WatchedMs / 1000)} · {formatBytes(row.Metrics.BytesSent)}
    </div>
  );
}

export function ClientStatsPanel({ rangeDays, refresh }: { rangeDays: number; refresh: number }) {
  const access = useClientAccess();
  const accessCard = useRef<HTMLDivElement>(null);
  const [distribution, setDistribution] = useState<ClientDistributionDto | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<ClientDetailDto | null>(null);
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    let current = true;
    setDistribution(null);
    setError('');
    ferrofinApi.get<ClientDistributionDto>('/Ferrofin/Playback/Clients', { query: { RangeDays: rangeDays } })
      .then((data) => { if (current) setDistribution(data); })
      .catch((problem) => { if (current) setError(formatError(problem)); });
    return () => { current = false; };
  }, [rangeDays, refresh, reload]);

  useEffect(() => {
    let current = true;
    setDetail(null);
    setDetailError('');
    if (selected) {
      ferrofinApi.get<ClientDetailDto>('/Ferrofin/Playback/Clients/Detail', {
        query: { RangeDays: rangeDays, ClientApp: selected },
      }).then((data) => { if (current) setDetail(data); })
        .catch((problem) => { if (current) setDetailError(formatError(problem)); });
    }
    return () => { current = false; };
  }, [selected, rangeDays, refresh, reload]);

  return (
    <>
      <div ref={accessCard}>
        <ClientAccessCard access={access} onSaved={() => setReload((value) => value + 1)} />
      </div>
      {error && <div className="banner error">{error}</div>}
      {!error && !distribution && <div className="muted">正在加载客户端分布…</div>}
      {distribution && (
        <>
          <section className="card col">
            <h3 className="card-title">平台分布</h3>
            {distribution.Platforms.length === 0 && <span className="muted">所选时段内暂无客户端活动</span>}
            {distribution.Platforms.map((row) => (
              <div className="list-item col" key={row.Name}>
                <div className="row-between">
                  <strong>{platformLabel(row.Platforms[0] ?? row.Name)}</strong>
                  <span className="chip cyan">流量 {percent(row.TrafficShare)}</span>
                </div>
                <meter aria-label={`${platformLabel(row.Platforms[0] ?? row.Name)}流量占比`} value={row.TrafficShare}
                  min={0} max={1} style={{ width: '100%' }} />
                <ActivityTotals row={row} />
              </div>
            ))}
          </section>
          {distribution.Apps.length > 0 && (
            <section className="card col">
              <h3 className="card-title">客户端明细</h3>
              {distribution.Apps.map((row) => (
                <div className="list-item col" key={row.Name}>
                  <div className="row-between">
                    <strong style={{ overflowWrap: 'anywhere' }}>{row.Name}</strong>
                    <span className={`chip ${row.Access === 'allowed' ? 'success' : 'warn'}`}>
                      {ACCESS_LABELS[row.Access]}
                    </span>
                  </div>
                  <div className="muted">{row.Platforms.map((platform) => platformLabel(platform)).join(' / ')}
                    {' · '}{formatTimeAgo(row.Metrics.LastSeenAt)} · 流量 {percent(row.TrafficShare)}
                  </div>
                  <ActivityTotals row={row} />
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-sm" onClick={() => setSelected(row.Name)}>详情</button>
                    <button type="button" className="btn btn-sm" disabled={!access.settings || access.busy || access.legacy}
                      onClick={() => {
                        access.add('Blacklist', { Kind: 'app', Value: row.Name });
                        accessCard.current?.scrollIntoView({ block: 'start' });
                      }}>拉黑</button>
                    <button type="button" className="btn btn-sm" disabled={!access.settings || access.busy || access.legacy}
                      onClick={() => {
                        access.add('Whitelist', { Kind: 'app', Value: row.Name });
                        accessCard.current?.scrollIntoView({ block: 'start' });
                      }}>加白</button>
                  </div>
                </div>
              ))}
            </section>
          )}
        </>
      )}
      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <section className="modal-sheet" aria-label="客户端详情" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <strong>{selected}</strong>
              <button className="btn btn-sm" type="button" onClick={() => setSelected(null)}>关闭</button>
            </div>
            <div className="col" style={{ padding: 12, overflowWrap: 'anywhere' }}>
              {detailError && <div className="banner error">{detailError}</div>}
              {!detail && !detailError && <span className="muted">正在加载详情…</span>}
              {detail && (
                <>
                  <strong>活跃用户</strong>
                  {detail.Users.map((user) => (
                    <div key={user.UserId} className="list-item col">
                      <strong>{user.Name}</strong>
                      <span className="muted">{formatBytes(user.Metrics.BytesSent)} · {user.Metrics.Plays} 次播放
                        {' · '}{formatDurationSeconds(user.Metrics.WatchedMs / 1000)}</span>
                    </div>
                  ))}
                  <strong>客户端原始标识</strong>
                  {detail.Variants.map((variant) => (
                    <div className="list-item col" key={JSON.stringify(variant)}>
                      <strong>{variant.RawClient || '无 Client'} · {platformLabel(variant.Platform)}</strong>
                      <span className="muted">{variant.Device || '设备未知'} · {ACCESS_LABELS[variant.Access]}</span>
                      {variant.UserAgent && <span className="muted">{variant.UserAgent}</span>}
                    </div>
                  ))}
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

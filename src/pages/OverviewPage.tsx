import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  FileText,
  HardDrive,
  MessageSquare,
  PlayCircle,
  Power,
  RefreshCw,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import { formatBytes, formatTimeAgo } from '../api/format';
import type {
  ActivityLogEntryDto,
  LogFileDto,
  SessionDto,
  SystemInfoDto,
  SystemStorageDto,
} from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface OverviewPageProps {
  onNotify: (msg: string) => void;
}

export function OverviewPage({ onNotify }: OverviewPageProps) {
  const [info, setInfo] = useState<SystemInfoDto | null>(null);
  const [storage, setStorage] = useState<SystemStorageDto | null>(null);
  const [sessions, setSessions] = useState<SessionDto[]>([]);
  const [activities, setActivities] = useState<ActivityLogEntryDto[]>([]);
  const [logs, setLogs] = useState<LogFileDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [msgTarget, setMsgTarget] = useState<SessionDto | null>(null);
  const [msgHeader, setMsgHeader] = useState('管理员通知');
  const [msgText, setMsgText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const [logViewer, setLogViewer] = useState<{ name: string; content: string } | null>(null);
  const [loadingLog, setLoadingLog] = useState(false);

  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    run: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sysInfo, sysStorage, sess, act, logFiles] = await Promise.all([
        ferrofinApi.get<SystemInfoDto>('/System/Info'),
        ferrofinApi.get<SystemStorageDto>('/System/Info/Storage').catch(() => null),
        ferrofinApi.get<SessionDto[]>('/Sessions').catch(() => []),
        ferrofinApi
          .get<{ Items?: ActivityLogEntryDto[] }>('/System/ActivityLog/Entries', {
            query: { limit: 25 },
          })
          .catch(() => ({ Items: [] })),
        ferrofinApi.get<LogFileDto[]>('/System/Logs').catch(() => []),
      ]);
      setInfo(sysInfo);
      setStorage(sysStorage);
      setSessions(Array.isArray(sess) ? sess : []);
      setActivities(act?.Items ?? []);
      setLogs(Array.isArray(logFiles) ? logFiles : []);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activePlaying = sessions.filter((s) => Boolean(s.NowPlayingItem));

  const handleSendMessage = async () => {
    if (!msgTarget?.Id || !msgText.trim()) return;
    setSendingMsg(true);
    try {
      await ferrofinApi.post(`/Sessions/${encodeURIComponent(msgTarget.Id)}/Message`, {
        Header: msgHeader.trim() || '管理员通知',
        Text: msgText.trim(),
        TimeoutMs: 6000,
      });
      onNotify(`已向 ${msgTarget.UserName || msgTarget.DeviceName || '会话'} 发送消息`);
      setMsgTarget(null);
      setMsgText('');
    } catch (err) {
      onNotify(`发送失败：${formatError(err)}`);
    } finally {
      setSendingMsg(false);
    }
  };

  const openLogFile = async (name: string) => {
    setLoadingLog(true);
    try {
      const text = await ferrofinApi.getText('/System/Logs/Log', { query: { name } });
      const lines = text.split('\n');
      const tail = lines.length > 350 ? lines.slice(-350).join('\n') : text;
      setLogViewer({ name, content: tail || '（日志文件为空）' });
    } catch (err) {
      onNotify(`读取日志失败：${formatError(err)}`);
    } finally {
      setLoadingLog(false);
    }
  };

  const runConfirmed = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      await confirmAction.run();
      setConfirmAction(null);
      await loadAll();
    } catch (err) {
      onNotify(`操作失败：${formatError(err)}`);
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <>
      <div className="row-between">
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>服务器总览</h2>
          <div className="muted">
            {info ? `${info.ServerName || 'Ferrofin'} · v${info.Version || '—'}` : '加载中…'}
          </div>
        </div>
        <button className="btn btn-sm" type="button" onClick={() => void loadAll()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          刷新
        </button>
      </div>

      {error && <div className="banner error">{error}</div>}

      <div className="kpi-grid">
        <div className="kpi-box">
          <div className="kpi-label">正在播放</div>
          <div className="kpi-value cyan">{activePlaying.length}</div>
        </div>
        <div className="kpi-box">
          <div className="kpi-label">活跃会话</div>
          <div className="kpi-value">{sessions.length}</div>
        </div>
        <div className="kpi-box">
          <div className="kpi-label">系统版本</div>
          <div className="kpi-value" style={{ fontSize: 16 }}>
            {info?.Version || '—'}
          </div>
        </div>
        <div className="kpi-box">
          <div className="kpi-label">待重启状态</div>
          <div className={`kpi-value ${info?.HasPendingRestart ? 'pink' : ''}`} style={{ fontSize: 16 }}>
            {info?.HasPendingRestart ? '需要重启' : '运行正常'}
          </div>
        </div>
      </div>

      <div className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <PlayCircle size={16} color="var(--cyan-main)" />
            在线会话与播放控制
          </h3>
          <span className="chip cyan">{sessions.length} 个会话</span>
        </div>
        {sessions.length === 0 ? (
          <div className="muted">当前无在线客户端会话</div>
        ) : (
          sessions.map((s, idx) => (
            <div key={s.Id || idx} className="list-item col" style={{ gap: 6 }}>
              <div className="row-between">
                <div>
                  <strong>{s.UserName || '匿名'}</strong>{' '}
                  <span className="chip">{s.Client || '未知客户端'}</span>
                </div>
                <span className="muted">{formatTimeAgo(s.LastActivityDate)}</span>
              </div>
              <div className="muted">
                设备：{s.DeviceName || '—'} · IP：{s.RemoteEndPoint || '—'}
              </div>
              {s.NowPlayingItem && (
                <div className="banner info" style={{ padding: '7px 10px' }}>
                  <div style={{ flex: 1 }}>
                    <strong>
                      {s.NowPlayingItem.SeriesName
                        ? `${s.NowPlayingItem.SeriesName} - `
                        : ''}
                      {s.NowPlayingItem.Name}
                    </strong>
                    <div className="muted">
                      {s.PlayState?.IsPaused ? '已暂停' : '播放中'} ·{' '}
                      {s.PlayState?.PlayMethod || 'DirectPlay'}
                    </div>
                  </div>
                </div>
              )}
              {s.Id && (
                <div className="row-wrap">
                  <button
                    className="btn btn-sm"
                    type="button"
                    onClick={() => {
                      setMsgTarget(s);
                      setMsgText('');
                    }}
                  >
                    <MessageSquare size={13} />
                    发消息
                  </button>
                  {s.NowPlayingItem && (
                    <button
                      className="btn btn-sm btn-danger"
                      type="button"
                      onClick={() =>
                        setConfirmAction({
                          title: '停止播放',
                          message: `确认停止 ${s.UserName || '该用户'} 在 ${s.DeviceName || '设备'} 上的当前播放？`,
                          confirmLabel: '停止播放',
                          danger: true,
                          run: async () => {
                            await ferrofinApi.post(`/Sessions/${encodeURIComponent(s.Id!)}/Playing/Stop`);
                            onNotify('已发送停止播放指令');
                          },
                        })
                      }
                    >
                      <Square size={13} />
                      停止播放
                    </button>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {storage && (
        <div className="card col">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h3 className="card-title">
              <HardDrive size={16} color="var(--pink-main)" />
              存储空间
            </h3>
          </div>
          {[
            { label: '数据目录', item: storage.ProgramDataFolder },
            { label: '缓存目录', item: storage.CacheFolder },
            { label: '日志目录', item: storage.LogFolder },
          ]
            .filter((x) => Boolean(x.item?.Path))
            .map((entry) => {
              const free = entry.item?.FreeSpace ?? 0;
              const used = entry.item?.UsedSpace ?? 0;
              const total = free + used;
              const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
              return (
                <div key={entry.label} className="col" style={{ gap: 4 }}>
                  <div className="row-between">
                    <strong>{entry.label}</strong>
                    <span className="muted">
                      可用 {formatBytes(free)} / 已用 {formatBytes(used)}
                    </span>
                  </div>
                  <div className="progress-bar">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="mono muted">{entry.item?.Path}</div>
                </div>
              );
            })}
        </div>
      )}

      <div className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <Activity size={16} color="var(--cyan-main)" />
            最近活动日志
          </h3>
        </div>
        {activities.length === 0 ? (
          <div className="muted">暂无活动记录</div>
        ) : (
          activities.slice(0, 15).map((a, idx) => (
            <div key={a.Id ?? idx} className="list-item">
              <div className="row-between">
                <strong style={{ fontSize: 13 }}>{a.Name || a.Type || '事件'}</strong>
                <span className="muted">{formatTimeAgo(a.Date)}</span>
              </div>
              {a.ShortOverview && <div className="muted">{a.ShortOverview}</div>}
            </div>
          ))
        )}
      </div>

      <div className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <FileText size={16} color="var(--cyan-main)" />
            服务端日志文件
          </h3>
          <span className="chip">{logs.length} 个</span>
        </div>
        {logs.length === 0 ? (
          <div className="muted">暂无可读取的日志文件</div>
        ) : (
          logs.slice(0, 10).map((f) => (
            <div key={f.Name} className="list-item row-between">
              <div style={{ minWidth: 0 }}>
                <div className="mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {f.Name}
                </div>
                <div className="muted">
                  {formatBytes(f.Size)} · {formatTimeAgo(f.DateModified)}
                </div>
              </div>
              <button
                className="btn btn-sm"
                type="button"
                disabled={loadingLog}
                onClick={() => f.Name && void openLogFile(f.Name)}
              >
                查看尾部
              </button>
            </div>
          ))
        )}
      </div>

      <div className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <Power size={16} color="var(--danger-main)" />
            电源与进程控制
          </h3>
        </div>
        <div className="row-wrap">
          <button
            className="btn"
            type="button"
            onClick={() =>
              setConfirmAction({
                title: '重启 Ferrofin 服务',
                message: '重启期间正在播放的客户端可能会短暂中断，确认重启服务器？',
                confirmLabel: '确认重启',
                danger: true,
                run: async () => {
                  await ferrofinApi.post('/System/Restart');
                  onNotify('已发送重启命令');
                },
              })
            }
          >
            <RotateCcw size={15} />
            重启服务器
          </button>
          <button
            className="btn btn-danger"
            type="button"
            onClick={() =>
              setConfirmAction({
                title: '关闭 Ferrofin 服务',
                message: '关闭后服务器将停止响应，需在宿主容器/系统手动拉起。确认关闭？',
                confirmLabel: '确认关闭',
                danger: true,
                run: async () => {
                  await ferrofinApi.post('/System/Shutdown');
                  onNotify('已发送关机命令');
                },
              })
            }
          >
            <Power size={15} />
            关闭服务器
          </button>
        </div>
      </div>

      {msgTarget && (
        <div className="modal-backdrop" onClick={() => !sendingMsg && setMsgTarget(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>发送消息给 {msgTarget.UserName || msgTarget.DeviceName}</strong>
              <button className="btn btn-icon" type="button" onClick={() => setMsgTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>标题</label>
                <input
                  className="input"
                  value={msgHeader}
                  onChange={(e) => setMsgHeader(e.target.value)}
                />
              </div>
              <div className="field">
                <label>内容</label>
                <textarea
                  className="textarea"
                  placeholder="输入要弹窗显示的通知内容"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" type="button" onClick={() => setMsgTarget(null)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={sendingMsg || !msgText.trim()}
                onClick={() => void handleSendMessage()}
              >
                {sendingMsg ? '发送中…' : '发送'}
              </button>
            </div>
          </div>
        </div>
      )}

      {logViewer && (
        <div className="modal-backdrop" onClick={() => setLogViewer(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong className="mono">{logViewer.name}</strong>
              <button className="btn btn-icon" type="button" onClick={() => setLogViewer(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <pre className="log-pre">{logViewer.content}</pre>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        message={confirmAction?.message || ''}
        confirmLabel={confirmAction?.confirmLabel}
        danger={confirmAction?.danger}
        busy={confirmBusy}
        onConfirm={() => void runConfirmed()}
        onCancel={() => setConfirmAction(null)}
      />
    </>
  );
}

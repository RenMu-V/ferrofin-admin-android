import { useState } from 'react';
import {
  Archive,
  KeyRound,
  Play,
  Plus,
  Puzzle,
  Sliders,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import { formatTimeAgo } from '../api/format';
import type {
  ApiKeyInfoDto,
  BackupManifestDto,
  PluginInfoDto,
  RepositoryInfoDto,
  ScheduledTaskDto,
} from '../api/types';
import { ConfirmDialog } from './ConfirmDialog';
import { StructuredConfigForm } from './StructuredConfigForm';

export function TasksPanel({
  tasks,
  onReload,
  onNotify,
}: {
  tasks: ScheduledTaskDto[];
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const toggleTask = async (task: ScheduledTaskDto) => {
    if (!task.Id) return;
    setBusyId(task.Id);
    try {
      if (task.State === 'Running') {
        await ferrofinApi.del(`/ScheduledTasks/Running/${encodeURIComponent(task.Id)}`);
        onNotify(`已停止任务「${task.Name}」`);
      } else {
        await ferrofinApi.post(`/ScheduledTasks/Running/${encodeURIComponent(task.Id)}`);
        onNotify(`已启动任务「${task.Name}」`);
      }
      await onReload();
    } catch (err) {
      onNotify(`操作失败：${formatError(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="card col">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <h3 className="card-title">计划任务</h3>
        <span className="chip">{tasks.length} 项</span>
      </div>
      {tasks.length === 0 ? (
        <div className="muted">暂无计划任务</div>
      ) : (
        tasks.map((t) => {
          const running = t.State === 'Running';
          const pct = Math.round(t.CurrentProgressPercentage ?? 0);
          return (
            <div key={t.Id} className="list-item col" style={{ gap: 6 }}>
              <div className="row-between">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong>{t.Name}</strong>
                  <div className="muted">
                    {t.Category || '系统'} · 上次：
                    {t.LastExecutionResult?.Status || '未运行'}{' '}
                    {formatTimeAgo(t.LastExecutionResult?.EndTimeUtc)}
                  </div>
                </div>
                <button
                  className={`btn btn-sm ${running ? 'btn-danger' : 'btn-primary'}`}
                  type="button"
                  disabled={busyId === t.Id}
                  onClick={() => void toggleTask(t)}
                >
                  {running ? <Square size={12} /> : <Play size={12} />}
                  {running ? '停止' : '运行'}
                </button>
              </div>
              {running && (
                <div className="row">
                  <div className="progress-bar" style={{ flex: 1 }}>
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="chip cyan">{pct}%</span>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

export function PluginsPanel({
  plugins,
  repos,
  onReload,
  onNotify,
}: {
  plugins: PluginInfoDto[];
  repos: RepositoryInfoDto[];
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [cfgModal, setCfgModal] = useState<{
    plugin: PluginInfoDto;
    data: Record<string, unknown>;
  } | null>(null);
  const [originsModal, setOriginsModal] = useState<{
    plugin: PluginInfoDto;
    items: string[];
    draft: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PluginInfoDto | null>(null);
  const [busy, setBusy] = useState(false);

  const openConfig = async (p: PluginInfoDto) => {
    if (!p.Id) return;
    setBusy(true);
    try {
      const cfg = await ferrofinApi.get<unknown>(
        `/Plugins/${encodeURIComponent(p.Id)}/Configuration`
      );
      const obj =
        cfg && typeof cfg === 'object' && !Array.isArray(cfg)
          ? (cfg as Record<string, unknown>)
          : {};
      setCfgModal({ plugin: p, data: obj });
    } catch (err) {
      onNotify(`读取插件配置失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const openOrigins = async (p: PluginInfoDto) => {
    if (!p.Id) return;
    setBusy(true);
    try {
      const origins = await ferrofinApi.get<unknown>(
        `/Plugins/${encodeURIComponent(p.Id)}/HttpOrigins`
      );
      const list = Array.isArray(origins)
        ? origins.map((x) => String(x)).filter(Boolean)
        : [];
      setOriginsModal({ plugin: p, items: list, draft: '' });
    } catch (err) {
      onNotify(`读取白名单失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const togglePlugin = async (p: PluginInfoDto) => {
    if (!p.Id || !p.Version) return;
    const isActive = (p.Status || '').toLowerCase() === 'active';
    setBusy(true);
    try {
      await ferrofinApi.post(
        `/Plugins/${encodeURIComponent(p.Id)}/${encodeURIComponent(p.Version)}/${
          isActive ? 'Disable' : 'Enable'
        }`
      );
      onNotify(`已${isActive ? '禁用' : '启用'}插件「${p.Name}」`);
      await onReload();
    } catch (err) {
      onNotify(`切换插件状态失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <Puzzle size={16} color="var(--cyan-main)" />
            已安装插件
          </h3>
          <span className="chip">{plugins.length} 个</span>
        </div>
        {plugins.length === 0 ? (
          <div className="muted">当前未安装插件</div>
        ) : (
          plugins.map((p) => {
            const active = (p.Status || '').toLowerCase() === 'active';
            return (
              <div key={`${p.Id}-${p.Version}`} className="list-item col" style={{ gap: 6 }}>
                <div className="row-between">
                  <strong>
                    {p.Name} <span className="muted">v{p.Version}</span>
                  </strong>
                  <span className={`chip ${active ? 'success' : 'warn'}`}>{p.Status || 'Unknown'}</span>
                </div>
                {p.Description && <div className="muted">{p.Description}</div>}
                <div className="row-wrap">
                  <button
                    className="btn btn-sm btn-primary"
                    type="button"
                    disabled={busy}
                    onClick={() => void openConfig(p)}
                  >
                    <Sliders size={13} />
                    插件配置
                  </button>
                  <button
                    className="btn btn-sm"
                    type="button"
                    disabled={busy}
                    onClick={() => void openOrigins(p)}
                  >
                    HTTP 白名单
                  </button>
                  <button
                    className="btn btn-sm"
                    type="button"
                    disabled={busy}
                    onClick={() => void togglePlugin(p)}
                  >
                    {active ? '禁用' : '启用'}
                  </button>
                  <button
                    className="btn btn-sm btn-danger"
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDelete(p)}
                  >
                    卸载
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {repos.length > 0 && (
        <div className="card col">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h3 className="card-title">插件仓库</h3>
          </div>
          {repos.map((r, i) => (
            <div key={r.Url || i} className="list-item">
              <div className="row-between">
                <strong>{r.Name || 'Repository'}</strong>
                <span className={`chip ${r.Enabled ? 'success' : ''}`}>
                  {r.Enabled ? '已启用' : '已禁用'}
                </span>
              </div>
              <div className="mono muted" style={{ wordBreak: 'break-all' }}>
                {r.Url}
              </div>
            </div>
          ))}
        </div>
      )}

      {cfgModal && (
        <div className="modal-backdrop" onClick={() => !busy && setCfgModal(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>插件配置：{cfgModal.plugin.Name}</strong>
              <button className="btn btn-icon" type="button" onClick={() => setCfgModal(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <StructuredConfigForm
                value={cfgModal.data}
                onChange={(next) => setCfgModal({ ...cfgModal, data: next })}
                emptyText="该插件暂无可配置项"
              />
            </div>
            <div className="modal-footer">
              <button className="btn" type="button" onClick={() => setCfgModal(null)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await ferrofinApi.post(
                      `/Plugins/${encodeURIComponent(cfgModal.plugin.Id!)}/Configuration`,
                      cfgModal.data
                    );
                    onNotify(`已保存插件「${cfgModal.plugin.Name}」配置`);
                    setCfgModal(null);
                  } catch (err) {
                    onNotify(`保存失败：${formatError(err)}`);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                保存配置
              </button>
            </div>
          </div>
        </div>
      )}

      {originsModal && (
        <div className="modal-backdrop" onClick={() => !busy && setOriginsModal(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>HTTP 白名单：{originsModal.plugin.Name}</strong>
              <button className="btn btn-icon" type="button" onClick={() => setOriginsModal(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="muted">
                允许该插件向外发起网络请求的来源域名（例如 <span className="mono">https://api.example.com</span>）。
              </div>
              <div className="col" style={{ gap: 6 }}>
                {originsModal.items.length === 0 ? (
                  <div className="muted">当前白名单为空</div>
                ) : (
                  originsModal.items.map((origin, idx) => (
                    <div key={`${origin}-${idx}`} className="row-between list-item">
                      <span className="mono" style={{ wordBreak: 'break-all' }}>
                        {origin}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() =>
                          setOriginsModal({
                            ...originsModal,
                            items: originsModal.items.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        移除
                      </button>
                    </div>
                  ))
                )}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <input
                  className="input mono"
                  style={{ flex: 1, minWidth: 0 }}
                  placeholder="https://api.example.com"
                  value={originsModal.draft}
                  onChange={(e) => setOriginsModal({ ...originsModal, draft: e.target.value })}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={!originsModal.draft.trim()}
                  onClick={() => {
                    const next = originsModal.draft.trim();
                    if (!next) return;
                    if (!originsModal.items.includes(next)) {
                      setOriginsModal({
                        ...originsModal,
                        items: [...originsModal.items, next],
                        draft: '',
                      });
                    } else {
                      setOriginsModal({ ...originsModal, draft: '' });
                    }
                  }}
                >
                  <Plus size={14} />
                  添加
                </button>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" type="button" onClick={() => setOriginsModal(null)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const trimmed = originsModal.draft.trim();
                    const finalItems =
                      trimmed && !originsModal.items.includes(trimmed)
                        ? [...originsModal.items, trimmed]
                        : originsModal.items;
                    await ferrofinApi.put(
                      `/Plugins/${encodeURIComponent(originsModal.plugin.Id!)}/HttpOrigins`,
                      finalItems
                    );
                    onNotify('已保存 HTTP 白名单');
                    setOriginsModal(null);
                  } catch (err) {
                    onNotify(`保存失败：${formatError(err)}`);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="卸载插件"
        message={`确认卸载插件「${confirmDelete?.Name || ''}」？`}
        confirmLabel="确认卸载"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!confirmDelete?.Id) return;
          setBusy(true);
          try {
            await ferrofinApi.del(`/Plugins/${encodeURIComponent(confirmDelete.Id)}`);
            onNotify(`已卸载插件「${confirmDelete.Name}」`);
            setConfirmDelete(null);
            await onReload();
          } catch (err) {
            onNotify(`卸载失败：${formatError(err)}`);
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setConfirmDelete(null)}
      />
    </>
  );
}

export function KeysBackupsPanel({
  keys,
  backups,
  onReload,
  onNotify,
}: {
  keys: ApiKeyInfoDto[];
  backups: BackupManifestDto[];
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [newKeyApp, setNewKeyApp] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    run: () => Promise<void>;
  } | null>(null);

  const handleCreateKey = async () => {
    if (!newKeyApp.trim()) return;
    setBusy(true);
    try {
      await ferrofinApi.post('/Auth/Keys', undefined, { query: { app: newKeyApp.trim() } });
      onNotify(`已创建 API Key「${newKeyApp.trim()}」`);
      setNewKeyApp('');
      await onReload();
    } catch (err) {
      onNotify(`创建密钥失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBackup = async () => {
    setBusy(true);
    try {
      await ferrofinApi.post(
        '/Backup/Create',
        { Database: true, Metadata: false, Subtitles: false, Trickplay: false },
        { timeoutMs: 180_000 }
      );
      onNotify('数据库备份已创建');
      await onReload();
    } catch (err) {
      onNotify(`创建备份失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <KeyRound size={16} color="var(--cyan-main)" />
            API 密钥管理
          </h3>
          <span className="chip">{keys.length} 个</span>
        </div>
        <div className="row">
          <input
            className="input"
            placeholder="应用名称（如 Ferrofin Android）"
            value={newKeyApp}
            onChange={(e) => setNewKeyApp(e.target.value)}
          />
          <button
            className="btn btn-primary btn-sm"
            type="button"
            disabled={busy || !newKeyApp.trim()}
            onClick={() => void handleCreateKey()}
          >
            <Plus size={14} />
            新增
          </button>
        </div>
        {keys.map((k, idx) => (
          <div key={k.AccessToken || idx} className="list-item row-between">
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong>{k.AppName || 'API Key'}</strong>
              <div className="mono muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {k.AccessToken ? `${k.AccessToken.slice(0, 6)}••••${k.AccessToken.slice(-4)}` : '—'}
              </div>
            </div>
            <div className="row">
              {k.AccessToken && (
                <button
                  className="btn btn-sm"
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(k.AccessToken!);
                    onNotify('已复制 API Key');
                  }}
                >
                  复制
                </button>
              )}
              {k.AccessToken && (
                <button
                  className="btn btn-sm btn-danger"
                  type="button"
                  onClick={() =>
                    setConfirmAction({
                      title: '吊销 API 密钥',
                      message: `确认吊销「${k.AppName || '密钥'}」？使用该密钥的客户端会立即失效。`,
                      run: async () => {
                        await ferrofinApi.del(`/Auth/Keys/${encodeURIComponent(k.AccessToken!)}`);
                        onNotify('已吊销密钥');
                        await onReload();
                      },
                    })
                  }
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="card col">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <Archive size={16} color="var(--pink-main)" />
            备份与恢复
          </h3>
          <button
            className="btn btn-primary btn-sm"
            type="button"
            disabled={busy}
            onClick={() => void handleCreateBackup()}
          >
            立即备份
          </button>
        </div>
        {backups.length === 0 ? (
          <div className="muted">暂无历史备份文件</div>
        ) : (
          backups.map((b, i) => (
            <div key={b.Path || i} className="list-item row-between">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="mono" style={{ wordBreak: 'break-all' }}>
                  {b.Path}
                </div>
                <div className="muted">
                  v{b.ServerVersion || '—'} · {formatTimeAgo(b.DateCreated)}
                </div>
              </div>
              {b.Path && (
                <button
                  className="btn btn-sm btn-danger"
                  type="button"
                  onClick={() =>
                    setConfirmAction({
                      title: '恢复数据库备份',
                      message: `确认从以下备份恢复服务端数据？服务将会重启：\n${b.Path}`,
                      run: async () => {
                        await ferrofinApi.post(
                          '/Backup/Restore',
                          { ArchiveFileName: b.Path },
                          { timeoutMs: 180_000 }
                        );
                        onNotify('已提交备份恢复指令');
                      },
                    })
                  }
                >
                  恢复
                </button>
              )}
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        message={confirmAction?.message || ''}
        confirmLabel="确认执行"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!confirmAction) return;
          setBusy(true);
          try {
            await confirmAction.run();
            setConfirmAction(null);
          } catch (err) {
            onNotify(`操作失败：${formatError(err)}`);
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </>
  );
}

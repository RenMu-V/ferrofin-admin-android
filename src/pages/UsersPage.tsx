import { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  RefreshCw,
  Shield,
  Smartphone,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import { formatTimeAgo } from '../api/format';
import type { DeviceInfoDto, UserDto, UserPolicyDto, VirtualFolderDto } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface UsersPageProps {
  onNotify: (msg: string) => void;
}

export function UsersPage({ onNotify }: UsersPageProps) {
  const [subTab, setSubTab] = useState<'users' | 'devices'>('users');
  const [users, setUsers] = useState<UserDto[]>([]);
  const [devices, setDevices] = useState<DeviceInfoDto[]>([]);
  const [libraries, setLibraries] = useState<VirtualFolderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [editUser, setEditUser] = useState<UserDto | null>(null);
  const [policyDraft, setPolicyDraft] = useState<UserPolicyDto>({});

  const [pwdUser, setPwdUser] = useState<UserDto | null>(null);
  const [pwdValue, setPwdValue] = useState('');

  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    run: () => Promise<void>;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [uList, dResp, libs] = await Promise.all([
        ferrofinApi.get<UserDto[]>('/Users'),
        ferrofinApi.get<{ Items?: DeviceInfoDto[] }>('/Devices').catch(() => ({ Items: [] })),
        ferrofinApi.get<VirtualFolderDto[]>('/Library/VirtualFolders').catch(() => []),
      ]);
      setUsers(Array.isArray(uList) ? uList : []);
      setDevices(dResp?.Items ?? []);
      setLibraries(Array.isArray(libs) ? libs : []);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateUser = async () => {
    if (!newUsername.trim()) return;
    setBusy(true);
    try {
      await ferrofinApi.post('/Users/New', {
        Name: newUsername.trim(),
        Password: newPassword,
      });
      onNotify(`已创建用户「${newUsername.trim()}」`);
      setCreateOpen(false);
      setNewUsername('');
      setNewPassword('');
      await loadAll();
    } catch (err) {
      onNotify(`创建用户失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSavePolicy = async () => {
    if (!editUser) return;
    setBusy(true);
    try {
      await ferrofinApi.post(`/Users/${encodeURIComponent(editUser.Id)}/Policy`, policyDraft);
      onNotify(`已更新「${editUser.Name}」的权限策略`);
      setEditUser(null);
      await loadAll();
    } catch (err) {
      onNotify(`保存权限失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSavePassword = async () => {
    if (!pwdUser || !pwdValue) return;
    setBusy(true);
    try {
      await ferrofinApi.post(
        '/Users/Password',
        { NewPw: pwdValue },
        { query: { userId: pwdUser.Id } }
      );
      onNotify(`已更新「${pwdUser.Name}」密码`);
      setPwdUser(null);
      setPwdValue('');
    } catch (err) {
      onNotify(`修改密码失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const toggleFolderAccess = (itemId: string) => {
    const current = new Set(policyDraft.EnabledFolders || []);
    if (current.has(itemId)) {
      current.delete(itemId);
    } else {
      current.add(itemId);
    }
    setPolicyDraft((prev) => ({ ...prev, EnabledFolders: Array.from(current) }));
  };

  return (
    <>
      <div className="row-between">
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>用户与设备</h2>
          <div className="muted">
            {users.length} 位用户 · {devices.length} 台设备
          </div>
        </div>
        <div className="row">
          <button className="btn btn-primary btn-sm" type="button" onClick={() => setCreateOpen(true)}>
            <UserPlus size={14} />
            新建用户
          </button>
          <button className="btn btn-icon" type="button" onClick={() => void loadAll()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      <div className="segmented">
        <button
          type="button"
          className={subTab === 'users' ? 'active' : ''}
          onClick={() => setSubTab('users')}
        >
          用户管理 ({users.length})
        </button>
        <button
          type="button"
          className={subTab === 'devices' ? 'active' : ''}
          onClick={() => setSubTab('devices')}
        >
          已登录设备 ({devices.length})
        </button>
      </div>

      {error && <div className="banner error">{error}</div>}

      {subTab === 'users' ? (
        <div className="col">
          {users.map((u) => {
            const p = u.Policy || {};
            return (
              <div key={u.Id} className="card col" style={{ gap: 8 }}>
                <div className="row-between">
                  <div className="row-wrap">
                    <strong style={{ fontSize: 15 }}>{u.Name}</strong>
                    {p.IsAdministrator && <span className="chip cyan">管理员</span>}
                    {p.IsDisabled && <span className="chip danger">已禁用</span>}
                    {!p.EnableVideoPlaybackTranscoding && !p.EnableAudioPlaybackTranscoding ? (
                      <span className="chip">仅直链播放</span>
                    ) : (
                      <span className="chip pink">允许转码</span>
                    )}
                  </div>
                  <span className="muted">{formatTimeAgo(u.LastActivityDate)}</span>
                </div>

                <div className="row-wrap">
                  <button
                    className="btn btn-sm btn-primary"
                    type="button"
                    onClick={() => {
                      setEditUser(u);
                      setPolicyDraft({ ...(u.Policy || {}) });
                    }}
                  >
                    <Shield size={13} />
                    权限设置
                  </button>
                  <button
                    className="btn btn-sm"
                    type="button"
                    onClick={() => {
                      setPwdUser(u);
                      setPwdValue('');
                    }}
                  >
                    <KeyRound size={13} />
                    改密
                  </button>
                  <button
                    className="btn btn-sm btn-danger"
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        title: '删除用户',
                        message: `确认永久删除用户「${u.Name}」？该用户的观看进度与会话将被清除。`,
                        run: async () => {
                          await ferrofinApi.del(`/Users/${encodeURIComponent(u.Id)}`);
                          onNotify(`已删除用户「${u.Name}」`);
                          await loadAll();
                        },
                      })
                    }
                  >
                    <Trash2 size={13} />
                    删除
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card col">
          {devices.length === 0 ? (
            <div className="muted">暂无设备记录</div>
          ) : (
            devices.map((d, idx) => (
              <div key={d.Id || idx} className="list-item row-between">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="row">
                    <Smartphone size={14} color="var(--cyan-main)" />
                    <strong>{d.Name || '未知设备'}</strong>
                    <span className="chip">{d.AppName || 'Client'}</span>
                  </div>
                  <div className="muted">
                    用户：{d.LastUserName || '—'} · 版本：{d.AppVersion || '—'} ·{' '}
                    {formatTimeAgo(d.DateLastActivity)}
                  </div>
                </div>
                {d.Id && (
                  <button
                    className="btn btn-sm btn-danger"
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        title: '注销设备会话',
                        message: `确认移除设备「${d.Name || d.AppName}」的登录凭证？`,
                        run: async () => {
                          await ferrofinApi.del('/Devices', { query: { id: d.Id } });
                          onNotify('已注销该设备');
                          await loadAll();
                        },
                      })
                    }
                  >
                    注销
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {createOpen && (
        <div className="modal-backdrop" onClick={() => !busy && setCreateOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>新建用户</strong>
              <button className="btn btn-icon" type="button" onClick={() => setCreateOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>用户名</label>
                <input
                  className="input"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                />
              </div>
              <div className="field">
                <label>初始密码</label>
                <input
                  className="input"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <div className="muted">新建普通用户默认关闭转码权限（遵循服务端策略）。</div>
            </div>
            <div className="modal-footer">
              <button className="btn" type="button" onClick={() => setCreateOpen(false)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy || !newUsername.trim()}
                onClick={() => void handleCreateUser()}
              >
                创建
              </button>
            </div>
          </div>
        </div>
      )}

      {editUser && (
        <div className="modal-backdrop" onClick={() => !busy && setEditUser(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>编辑权限：{editUser.Name}</strong>
              <button className="btn btn-icon" type="button" onClick={() => setEditUser(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              {(
                [
                  ['IsAdministrator', '管理员权限', '允许访问全部后台管理接口'],
                  ['IsDisabled', '禁用该账号', '立即阻止该用户登录与访问'],
                  ['EnableMediaPlayback', '允许媒体播放', '关闭则无法播放任何视频'],
                  ['EnableVideoPlaybackTranscoding', '允许视频转码', '仅直链播放场景建议关闭'],
                  ['EnableAudioPlaybackTranscoding', '允许音频转码', '仅直链播放场景建议关闭'],
                  ['EnablePlaybackRemuxing', '允许封装重混流 (Remux)', '无需重新编码仅换容器'],
                  ['EnableContentDownloading', '允许下载媒体文件', '开放原文件下载权限'],
                  ['EnableAllFolders', '允许访问所有媒体库', '关闭后可在下方逐库勾选'],
                ] as const
              ).map(([key, label, hint]) => (
                <div key={key} className="switch-row">
                  <div>
                    <strong>{label}</strong>
                    <div className="muted">{hint}</div>
                  </div>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={Boolean(policyDraft[key])}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                    />
                    <span className="switch-track" />
                  </label>
                </div>
              ))}

              <div className="field">
                <label>最大同时在线会话数（0 表示不限制）</label>
                <input
                  className="input"
                  type="number"
                  min={0}
                  value={Number(policyDraft.MaxActiveSessions ?? 0)}
                  onChange={(e) =>
                    setPolicyDraft((prev) => ({
                      ...prev,
                      MaxActiveSessions: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </div>

              {!policyDraft.EnableAllFolders && libraries.length > 0 && (
                <div className="field">
                  <label>可访问的媒体库</label>
                  {libraries
                    .filter((l) => Boolean(l.ItemId))
                    .map((l) => {
                      const checked = (policyDraft.EnabledFolders || []).includes(l.ItemId!);
                      return (
                        <div key={l.ItemId} className="switch-row">
                          <span>{l.Name}</span>
                          <label className="switch">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleFolderAccess(l.ItemId!)}
                            />
                            <span className="switch-track" />
                          </label>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn" type="button" onClick={() => setEditUser(null)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy}
                onClick={() => void handleSavePolicy()}
              >
                {busy ? '保存中…' : '保存权限'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pwdUser && (
        <div className="modal-backdrop" onClick={() => !busy && setPwdUser(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>修改密码：{pwdUser.Name}</strong>
              <button className="btn btn-icon" type="button" onClick={() => setPwdUser(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>新密码</label>
                <input
                  className="input"
                  type="password"
                  value={pwdValue}
                  onChange={(e) => setPwdValue(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" type="button" onClick={() => setPwdUser(null)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy || !pwdValue}
                onClick={() => void handleSavePassword()}
              >
                保存新密码
              </button>
            </div>
          </div>
        </div>
      )}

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

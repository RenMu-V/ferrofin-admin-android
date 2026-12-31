import React, { useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, Moon, Server, Sun, Trash2 } from 'lucide-react';
import {
  composeServerUrl,
  ferrofinApi,
  formatError,
  splitProtocolAndHost,
  type ServerProtocol,
} from '../api/client';
import type { ProfileStorePublic, ServerTestResult, ThemeMode } from '../api/types';

interface LoginPageProps {
  store: ProfileStorePublic;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onStoreUpdated: (next: ProfileStorePublic) => void;
  onBack?: () => void;
}

export function LoginPage({
  store,
  theme,
  onToggleTheme,
  onStoreUpdated,
  onBack,
}: LoginPageProps) {
  const [protocol, setProtocol] = useState<ServerProtocol>('https');
  const [serverHost, setServerHost] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tested, setTested] = useState<ServerTestResult | null>(null);

  const handleHostChange = (raw: string) => {
    const parsed = splitProtocolAndHost(raw);
    if (parsed.protocol) {
      setProtocol(parsed.protocol);
      setServerHost(parsed.host);
    } else {
      setServerHost(raw);
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setTested(null);
    const fullUrl = composeServerUrl(protocol, serverHost);
    if (!fullUrl) {
      setError('请填写服务器域名或 IP，例如 media.example.com 或 192.168.1.10:8096');
      return;
    }
    if (!apiKey.trim()) {
      setError('请填写管理员 API Key（在服务端 控制台 → API 密钥 中生成）');
      return;
    }
    setBusy(true);
    try {
      const info = await ferrofinApi.testConnection(fullUrl, apiKey.trim());
      setTested(info);
      const next = await ferrofinApi.saveProfile({
        name: label.trim() || info.serverName || info.normalizedUrl,
        serverUrl: info.normalizedUrl,
        apiKey: apiKey.trim(),
      });
      onStoreUpdated(next);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectProfile = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const next = await ferrofinApi.setActiveProfile(id);
      onStoreUpdated(next);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProfile = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const next = await ferrofinApi.deleteProfile(id);
      onStoreUpdated(next);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="brand-strip" />
      <div className="login-wrap">
        <div className="row-between">
          <div className="row">
            <span className="brand-dot" style={{ width: 38, height: 38, fontSize: 18 }}>
              F
            </span>
            <div>
              <h1 style={{ margin: 0, fontSize: 20 }}>Ferrofin 移动管理</h1>
              <div className="muted">Rust 原生客户端 v0.1.12 · API Key 管理员直连</div>
            </div>
          </div>
          <div className="row">
            {onBack && (
              <button className="btn btn-sm" type="button" onClick={onBack}>
                返回
              </button>
            )}
            <button
              className="btn btn-icon"
              type="button"
              onClick={onToggleTheme}
              aria-label="切换主题"
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </div>

        <form className="card col" onSubmit={handleConnect}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <KeyRound size={17} color="var(--cyan-main)" />
              连接服务器
            </h2>
            <span className="chip cyan">仅需地址 + API Key</span>
          </div>

          <div className="field">
            <div className="row-between">
              <label htmlFor="server-url">服务端地址</label>
              <div className="protocol-toggle" role="group" aria-label="选择协议">
                <button
                  type="button"
                  disabled={busy}
                  className={protocol === 'https' ? 'active' : ''}
                  onClick={() => setProtocol('https')}
                >
                  https://
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className={protocol === 'http' ? 'active' : ''}
                  onClick={() => setProtocol('http')}
                >
                  http://
                </button>
              </div>
            </div>
            <div className="url-input-group">
              <span className="url-prefix">{protocol}://</span>
              <input
                id="server-url"
                className="url-host-input"
                type="text"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                placeholder={protocol === 'https' ? 'media.example.com' : '192.168.1.10:8096'}
                value={serverHost}
                onChange={(e) => handleHostChange(e.target.value)}
                disabled={busy}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="api-key">管理员 API Key</label>
            <input
              id="api-key"
              className="input mono"
              type="password"
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="粘贴 Ferrofin 控制台生成的 API Key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              disabled={busy}
            />
          </div>

          <div className="field">
            <label htmlFor="server-label">备注名称（可选）</label>
            <input
              id="server-label"
              className="input"
              placeholder="留空自动读取服务器名称"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              disabled={busy}
            />
          </div>

          {error && <div className="banner error">{error}</div>}
          {tested && (
            <div className="banner success">
              <CheckCircle2 size={16} />
              <span>
                已连通 {tested.serverName}（v{tested.version}）
              </span>
            </div>
          )}

          <button className="btn btn-primary btn-full" type="submit" disabled={busy}>
            {busy ? (
              <>
                <Loader2 size={16} className="spin" />
                正在验证连接…
              </>
            ) : (
              '验证并进入控制台'
            )}
          </button>
        </form>

        {store.profiles.length > 0 && (
          <div className="card col">
            <div className="card-header" style={{ marginBottom: 0 }}>
              <h2 className="card-title">
                <Server size={16} color="var(--pink-main)" />
                已保存的服务器
              </h2>
              <span className="chip">{store.profiles.length} 台</span>
            </div>
            {store.profiles.map((p) => (
              <div key={p.id} className="list-item row-between">
                <div
                  style={{ minWidth: 0, flex: 1, cursor: 'pointer' }}
                  onClick={() => void handleSelectProfile(p.id)}
                >
                  <div className="row">
                    <strong>{p.name}</strong>
                    {store.activeProfileId === p.id && <span className="chip cyan">当前</span>}
                  </div>
                  <div className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {p.serverUrl} · Key {p.apiKeyMasked}
                  </div>
                </div>
                <div className="row">
                  <button
                    className="btn btn-sm btn-primary"
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSelectProfile(p.id)}
                  >
                    进入
                  </button>
                  <button
                    className="btn btn-icon btn-danger"
                    type="button"
                    disabled={busy}
                    aria-label="删除服务器"
                    onClick={() => void handleDeleteProfile(p.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Globe, Palette, RefreshCw, Save, Server, ShieldCheck } from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import type {
  ApiKeyInfoDto,
  BackupManifestDto,
  PluginInfoDto,
  RepositoryInfoDto,
  ScheduledTaskDto,
  ThemeMode,
} from '../api/types';
import { KeysBackupsPanel, PluginsPanel, TasksPanel } from '../components/SystemSections';

interface SystemPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenServers: () => void;
  onNotify: (msg: string) => void;
}

type SysSection = 'access' | 'config' | 'tasks' | 'plugins' | 'keys';

const CONFIG_KEYS = [
  { key: '__system__', label: '常规系统配置 (/System/Configuration)' },
  { key: '__ferrofin__', label: 'Ferrofin 核心参数 (/Ferrofin/Settings)' },
  { key: '__branding__', label: '品牌与主题 (/System/Configuration/Branding)' },
  { key: 'network', label: '网络配置 (network)' },
  { key: 'encoding', label: '转码与编码 (encoding)' },
  { key: 'metadata', label: '元数据配置 (metadata)' },
  { key: 'xbmcmetadata', label: 'NFO 元数据存储 (xbmcmetadata)' },
  { key: 'livetv', label: '直播电视 (livetv)' },
];

export function SystemPage({
  theme,
  onToggleTheme,
  onOpenServers,
  onNotify,
}: SystemPageProps) {
  const [section, setSection] = useState<SysSection>('access');
  const [allowWebLogin, setAllowWebLogin] = useState<boolean | null>(null);
  const [savingAccess, setSavingAccess] = useState(false);

  const [tasks, setTasks] = useState<ScheduledTaskDto[]>([]);
  const [plugins, setPlugins] = useState<PluginInfoDto[]>([]);
  const [repos, setRepos] = useState<RepositoryInfoDto[]>([]);
  const [keys, setKeys] = useState<ApiKeyInfoDto[]>([]);
  const [backups, setBackups] = useState<BackupManifestDto[]>([]);

  const [selectedCfgKey, setSelectedCfgKey] = useState('__system__');
  const [customCfgKey, setCustomCfgKey] = useState('');
  const [cfgText, setCfgText] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const resolveConfigEndpoint = (key: string): string => {
    if (key === '__system__') return '/System/Configuration';
    if (key === '__ferrofin__') return '/Ferrofin/Settings';
    if (key === '__branding__') return '/System/Configuration/Branding';
    return `/System/Configuration/${encodeURIComponent(key)}`;
  };

  const loadConfigKey = useCallback(async (key: string) => {
    try {
      const data = await ferrofinApi.get<unknown>(resolveConfigEndpoint(key));
      setCfgText(JSON.stringify(data ?? {}, null, 2));
    } catch (err) {
      setCfgText(`// 读取失败：${formatError(err)}`);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [webAcc, taskList, plugList, repoList, keyResp, bakList] = await Promise.all([
        ferrofinApi.get<{ AllowWebLogin?: boolean }>('/Ferrofin/WebAccess').catch(() => null),
        ferrofinApi.get<ScheduledTaskDto[]>('/ScheduledTasks').catch(() => []),
        ferrofinApi.get<PluginInfoDto[]>('/Plugins').catch(() => []),
        ferrofinApi.get<RepositoryInfoDto[]>('/Repositories').catch(() => []),
        ferrofinApi.get<{ Items?: ApiKeyInfoDto[] }>('/Auth/Keys').catch(() => ({ Items: [] })),
        ferrofinApi.get<BackupManifestDto[]>('/Backup').catch(() => []),
      ]);
      if (webAcc && typeof webAcc.AllowWebLogin === 'boolean') {
        setAllowWebLogin(webAcc.AllowWebLogin);
      }
      setTasks(Array.isArray(taskList) ? taskList : []);
      setPlugins(Array.isArray(plugList) ? plugList : []);
      setRepos(Array.isArray(repoList) ? repoList : []);
      setKeys(keyResp?.Items ?? []);
      setBackups(Array.isArray(bakList) ? bakList : []);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (section === 'config') {
      void loadConfigKey(customCfgKey.trim() || selectedCfgKey);
    }
  }, [section, selectedCfgKey, customCfgKey, loadConfigKey]);

  const handleToggleWebLogin = async (next: boolean) => {
    setSavingAccess(true);
    try {
      const res = await ferrofinApi.post<{ AllowWebLogin: boolean }>('/Ferrofin/WebAccess', {
        AllowWebLogin: next,
      });
      setAllowWebLogin(Boolean(res.AllowWebLogin));
      onNotify(res.AllowWebLogin ? '已允许普通用户登录网页端' : '已禁止普通用户登录网页端（仅允许客户端）');
    } catch (err) {
      onNotify(`保存失败：${formatError(err)}`);
    } finally {
      setSavingAccess(false);
    }
  };

  const handleSaveConfig = async () => {
    setSavingCfg(true);
    try {
      const parsed = JSON.parse(cfgText);
      const endpoint = resolveConfigEndpoint(customCfgKey.trim() || selectedCfgKey);
      await ferrofinApi.post(endpoint, parsed);
      onNotify('服务端配置已保存');
    } catch (err) {
      onNotify(`保存配置失败：${formatError(err)}`);
    } finally {
      setSavingCfg(false);
    }
  };

  return (
    <>
      <div className="row-between">
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>系统与扩展</h2>
          <div className="muted">安全策略、配置、任务、插件与备份</div>
        </div>
        <button className="btn btn-sm" type="button" onClick={() => void loadAll()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          刷新
        </button>
      </div>

      <div className="segmented">
        {(
          [
            ['access', '安全/外观'],
            ['config', '全量配置'],
            ['tasks', '计划任务'],
            ['plugins', '插件'],
            ['keys', '密钥/备份'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={section === k ? 'active' : ''}
            onClick={() => setSection(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <div className="banner error">{error}</div>}

      {section === 'access' && (
        <div className="col">
          <div className="card col">
            <div className="card-header" style={{ marginBottom: 0 }}>
              <h3 className="card-title">
                <ShieldCheck size={16} color="var(--cyan-main)" />
                网页端登录控制
              </h3>
              {allowWebLogin !== null && (
                <span className={`chip ${allowWebLogin ? 'cyan' : 'pink'}`}>
                  {allowWebLogin ? '允许网页登录' : '仅允许客户端'}
                </span>
              )}
            </div>
            <div className="switch-row">
              <div>
                <strong>允许普通用户登录网页端</strong>
                <div className="muted">
                  关闭后普通用户仅能通过 Yamby、Infuse、VidHub、SenPlayer 等客户端观看，管理员与本
                  App 不受影响。
                </div>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={allowWebLogin ?? true}
                  disabled={allowWebLogin === null || savingAccess}
                  onChange={(e) => void handleToggleWebLogin(e.target.checked)}
                />
                <span className="switch-track" />
              </label>
            </div>
          </div>

          <div className="card col">
            <div className="card-header" style={{ marginBottom: 0 }}>
              <h3 className="card-title">
                <Palette size={16} color="var(--pink-main)" />
                App 外观与服务器管理
              </h3>
            </div>
            <div className="switch-row">
              <div>
                <strong>经典深色模式</strong>
                <div className="muted">关闭时使用与网页一致的浅瓷白 + 青/灰/粉主题</div>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={theme === 'dark'}
                  onChange={onToggleTheme}
                />
                <span className="switch-track" />
              </label>
            </div>
            <button className="btn btn-full" type="button" onClick={onOpenServers}>
              <Server size={15} />
              管理 / 切换已保存服务器
            </button>
          </div>
        </div>
      )}

      {section === 'config' && (
        <div className="card col">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h3 className="card-title">
              <Globe size={16} color="var(--cyan-main)" />
              服务端全量配置编辑器
            </h3>
          </div>
          <div className="field">
            <label>选择配置模块</label>
            <select
              className="select"
              value={selectedCfgKey}
              onChange={(e) => {
                setCustomCfgKey('');
                setSelectedCfgKey(e.target.value);
              }}
            >
              {CONFIG_KEYS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>或输入任意命名配置 Key（可选，如 subtitles / migrations）</label>
            <input
              className="input mono"
              placeholder="留空则使用上方下拉模块"
              value={customCfgKey}
              onChange={(e) => setCustomCfgKey(e.target.value)}
            />
          </div>
          <div className="field">
            <label>JSON 配置内容</label>
            <textarea
              className="textarea mono"
              style={{ minHeight: 300 }}
              value={cfgText}
              onChange={(e) => setCfgText(e.target.value)}
            />
          </div>
          <div className="row-wrap">
            <button
              className="btn btn-sm"
              type="button"
              onClick={() => void loadConfigKey(customCfgKey.trim() || selectedCfgKey)}
            >
              重新读取
            </button>
            <button
              className="btn btn-primary btn-sm"
              type="button"
              disabled={savingCfg}
              onClick={() => void handleSaveConfig()}
            >
              <Save size={14} />
              {savingCfg ? '保存中…' : '保存配置到服务端'}
            </button>
          </div>
        </div>
      )}

      {section === 'tasks' && <TasksPanel tasks={tasks} onReload={loadAll} onNotify={onNotify} />}
      {section === 'plugins' && (
        <PluginsPanel plugins={plugins} repos={repos} onReload={loadAll} onNotify={onNotify} />
      )}
      {section === 'keys' && (
        <KeysBackupsPanel keys={keys} backups={backups} onReload={loadAll} onNotify={onNotify} />
      )}
    </>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Globe, Palette, RefreshCw, Save, Server } from 'lucide-react';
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
import { ClientAccessCard, useClientAccess } from '../components/ClientAccessCard';
import { FerrofinSettingsEditor } from '../components/FerrofinSettingsEditor';
import { StructuredConfigForm } from '../components/StructuredConfigForm';

interface SystemPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenServers: () => void;
  onNotify: (msg: string) => void;
}

type SysSection = 'access' | 'config' | 'tasks' | 'plugins' | 'keys';

const CONFIG_KEYS = [
  { key: '__system__', label: '常规系统配置' },
  { key: '__ferrofin__', label: 'Ferrofin 核心参数' },
  { key: '__branding__', label: '品牌与外观' },
  { key: 'network', label: '网络配置' },
  { key: 'encoding', label: '转码与编码' },
  { key: 'metadata', label: '元数据配置' },
  { key: 'xbmcmetadata', label: 'NFO 元数据存储' },
  { key: 'livetv', label: '直播电视' },
];

export function SystemPage({
  theme,
  onToggleTheme,
  onOpenServers,
  onNotify,
}: SystemPageProps) {
  const [section, setSection] = useState<SysSection>('access');
  const access = useClientAccess();

  const [tasks, setTasks] = useState<ScheduledTaskDto[]>([]);
  const [plugins, setPlugins] = useState<PluginInfoDto[]>([]);
  const [repos, setRepos] = useState<RepositoryInfoDto[]>([]);
  const [keys, setKeys] = useState<ApiKeyInfoDto[]>([]);
  const [backups, setBackups] = useState<BackupManifestDto[]>([]);

  const [selectedCfgKey, setSelectedCfgKey] = useState('__system__');
  const [cfgData, setCfgData] = useState<Record<string, unknown> | null>(null);
  const [cfgLoading, setCfgLoading] = useState(false);
  const [cfgError, setCfgError] = useState<string | null>(null);
  const [savingCfg, setSavingCfg] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const resolveGetEndpoint = (key: string): string => {
    if (key === '__system__') return '/System/Configuration';
    if (key === '__branding__') return '/Branding/Configuration';
    return `/System/Configuration/${encodeURIComponent(key)}`;
  };

  const resolvePostEndpoint = (key: string): string => {
    if (key === '__system__') return '/System/Configuration';
    if (key === '__branding__') return '/System/Configuration/Branding';
    return `/System/Configuration/${encodeURIComponent(key)}`;
  };

  const loadConfigKey = useCallback(async (key: string) => {
    if (key === '__ferrofin__') return;
    setCfgLoading(true);
    setCfgError(null);
    try {
      const data = await ferrofinApi.get<unknown>(resolveGetEndpoint(key));
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        setCfgData(data as Record<string, unknown>);
      } else {
        setCfgData({});
      }
    } catch (err) {
      setCfgData(null);
      setCfgError(formatError(err));
    } finally {
      setCfgLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [taskList, plugList, repoList, keyResp, bakList] = await Promise.all([
        ferrofinApi.get<ScheduledTaskDto[]>('/ScheduledTasks').catch(() => []),
        ferrofinApi.get<PluginInfoDto[]>('/Plugins').catch(() => []),
        ferrofinApi.get<RepositoryInfoDto[]>('/Repositories').catch(() => []),
        ferrofinApi.get<{ Items?: ApiKeyInfoDto[] }>('/Auth/Keys').catch(() => ({ Items: [] })),
        ferrofinApi.get<BackupManifestDto[]>('/Backup').catch(() => []),
      ]);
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
    if (section === 'config' && selectedCfgKey !== '__ferrofin__') {
      void loadConfigKey(selectedCfgKey);
    }
  }, [section, selectedCfgKey, loadConfigKey]);

  const handleSaveConfig = async () => {
    if (!cfgData) return;
    setSavingCfg(true);
    try {
      await ferrofinApi.post(resolvePostEndpoint(selectedCfgKey), cfgData);
      onNotify('服务端配置已保存');
      await loadConfigKey(selectedCfgKey);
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
        <button className="btn btn-sm" type="button" onClick={() => {
          void loadAll();
          if (section === 'access') void access.load();
        }} disabled={loading || (section === 'access' && access.busy)}>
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
          <ClientAccessCard access={access} onSaved={() => onNotify('访问设置已生效')} />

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
              服务端可视化配置
            </h3>
          </div>
          <div className="field">
            <label>选择配置模块</label>
            <select
              className="select"
              value={selectedCfgKey}
              onChange={(e) => setSelectedCfgKey(e.target.value)}
            >
              {CONFIG_KEYS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {selectedCfgKey === '__ferrofin__' ? (
            <FerrofinSettingsEditor onNotify={onNotify} />
          ) : (
            <>
              {cfgLoading && <div className="muted">正在读取服务端配置…</div>}
              {cfgError && <div className="banner error">读取配置失败：{cfgError}</div>}
              {!cfgLoading && !cfgError && cfgData && (
                <StructuredConfigForm
                  value={cfgData}
                  onChange={setCfgData}
                  emptyText="该模块暂无可配置项"
                />
              )}
              <div className="row-wrap">
                <button
                  className="btn btn-sm"
                  type="button"
                  disabled={cfgLoading || savingCfg}
                  onClick={() => void loadConfigKey(selectedCfgKey)}
                >
                  重新读取
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  type="button"
                  disabled={savingCfg || cfgLoading || !cfgData}
                  onClick={() => void handleSaveConfig()}
                >
                  <Save size={14} />
                  {savingCfg ? '保存中…' : '保存配置到服务端'}
                </button>
              </div>
            </>
          )}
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

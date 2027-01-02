import { useCallback, useEffect, useId, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import type { ClientAccessRule, ClientAccessSettings, ClientPlatform, ClientRuleKind } from '../api/types';

export const CLIENT_PLATFORMS: Record<ClientPlatform, string> = {
  android: 'Android',
  ios: 'iOS',
  ipados: 'iPadOS',
  macos: 'macOS',
  windows: 'Windows',
  linux: 'Linux',
  tvos: 'Apple TV',
  androidtv: 'Android TV',
  tv: 'TV（其他/全部）',
  web: '网页',
  pc: 'PC（全部桌面）',
  other: '其他 / 未知',
};

export function platformLabel(platform?: string): string {
  if (!platform) return CLIENT_PLATFORMS.other;
  return CLIENT_PLATFORMS[platform as ClientPlatform] ?? platform;
}

const COMMON_APPS = [
  'Yamby', 'Hills', 'CapyPlayer', 'FloePlayer', 'Infuse', 'VidHub', 'SenPlayer', 'Fileball',
  'Forward', 'AfuseKt', 'Swiftfin', 'Findroid', 'Streamyfin', 'Fladder', 'Symfonium', 'Feishin',
  'Tsukimi', 'Finamp', 'IINA', 'PotPlayer', 'VLC', 'Jellyfin Web', 'Jellyfin Android',
  'Jellyfin Android TV', 'Jellyfin iOS', 'Jellyfin Media Player', 'Kodi', 'Emby', 'Unknown',
];

const RULE_KINDS: Record<ClientRuleKind, string> = { app: '客户端', platform: '平台', keyword: '关键词' };
type RuleList = 'Blacklist' | 'Whitelist';
const LISTS: Record<RuleList, string> = { Blacklist: '黑名单', Whitelist: '白名单' };

export function useClientAccess() {
  const [settings, setSettings] = useState<ClientAccessSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const [status, setStatus] = useState('');

  const load = useCallback(async () => {
    setStatus('正在读取访问设置…');
    try {
      setSettings(await ferrofinApi.get<ClientAccessSettings>('/Ferrofin/ClientAccess'));
      setLegacy(false);
      setStatus('');
    } catch (error) {
      if (/(?:404|405)/.test(formatError(error))) {
        try {
          const previous = await ferrofinApi.get<{ AllowWebLogin: boolean }>('/Ferrofin/WebAccess');
          setLegacy(true);
          setSettings({ Mode: 'disabled', AllowUnknown: false, Blacklist: [], Whitelist: [], ...previous });
          setStatus('当前服务器只支持网页登录开关');
          return;
        } catch {
          setSettings(null);
        }
      }
      setStatus(`读取访问设置失败：${formatError(error)}`);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const update = (changes: Partial<ClientAccessSettings>) => {
    setSettings((current) => current && { ...current, ...changes });
    setStatus('有未保存的修改');
  };

  const add = (list: RuleList, rule: ClientAccessRule) => {
    if (!settings || busy || legacy) return;
    if (settings[list].some((existing) =>
      existing.Kind === rule.Kind && existing.Value.toLowerCase() === rule.Value.toLowerCase()
    )) {
      setStatus('该规则已在名单中');
      return;
    }
    if (settings[list].length >= 100) {
      setStatus('每个名单最多可设置 100 条规则');
      return;
    }
    update({ [list]: [...settings[list], rule] });
  };

  const save = async () => {
    if (!settings || busy) return false;
    if (!legacy && settings.Mode === 'whitelist' && settings.Whitelist.length === 0) {
      setStatus('白名单模式至少需要添加 1 条规则；若仅观察客户端请切换为「仅统计（不拦截）」');
      return false;
    }
    setBusy(true);
    try {
      if (legacy) {
        const result = await ferrofinApi.post<{ AllowWebLogin: boolean }>('/Ferrofin/WebAccess', {
          AllowWebLogin: settings.AllowWebLogin,
        });
        setSettings({ ...settings, ...result });
      } else {
        setSettings(await ferrofinApi.post<ClientAccessSettings>('/Ferrofin/ClientAccess', {
          ...settings,
          AllowUnknown: false,
        }));
      }
      setStatus('访问设置已生效');
      return true;
    } catch (error) {
      setStatus(`保存失败：${formatError(error)}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { settings, busy, legacy, status, load, update, add, save };
}

const STREAM_PRESETS = [
  { value: 0, label: '不限制' },
  { value: 1, label: '1 路' },
  { value: 2, label: '2 路' },
  { value: 3, label: '3 路' },
  { value: 4, label: '4 路' },
  { value: 5, label: '5 路' },
];

export function ClientAccessCard({ access, onSaved }: {
  access: ReturnType<typeof useClientAccess>;
  onSaved?: () => void;
}) {
  const { settings, busy, legacy, status, load, update, add, save } = access;
  const [list, setList] = useState<RuleList>('Blacklist');
  const [kind, setKind] = useState<ClientRuleKind>('app');
  const [value, setValue] = useState('');
  const [customStreamMode, setCustomStreamMode] = useState(false);
  const suggestions = useId();
  const maxStreams = Math.max(0, Math.min(100, Number(settings?.MaxConcurrentStreams ?? 0) || 0));
  const showCustomStream = customStreamMode || maxStreams > 5;

  return (
    <section className="card col">
      <h3 className="card-title">
        <ShieldCheck size={16} color="var(--cyan-main)" />
        客户端访问控制
      </h3>
      <div className="muted">管理员账号和 API 密钥始终放行。规则依据客户端申报的信息判断。</div>
      {settings ? (
        <fieldset className="col" disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <label className="switch-row">
            <strong>允许普通用户登录网页端</strong>
            <span className="switch">
              <input type="checkbox" checked={settings.AllowWebLogin}
                onChange={(event) => update({ AllowWebLogin: event.target.checked })} />
              <span className="switch-track" />
            </span>
          </label>
          {!legacy && (
            <>
              <div className="field">
                <label>单账号同时播放路数严格限制</label>
                <div className="muted">
                  允许多台设备同时登录浏览，但严格限制单号同时播放视频路数（管理员豁免；可在「用户与设备」单独覆盖单个账号）。
                </div>
                <div className="segmented" style={{ flexWrap: 'wrap' }}>
                  {STREAM_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      className={!showCustomStream && maxStreams === preset.value ? 'active' : ''}
                      onClick={() => {
                        setCustomStreamMode(false);
                        update({ MaxConcurrentStreams: preset.value });
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={showCustomStream ? 'active' : ''}
                    onClick={() => {
                      setCustomStreamMode(true);
                      if (maxStreams <= 5) update({ MaxConcurrentStreams: 6 });
                    }}
                  >
                    自定义
                  </button>
                </div>
                {showCustomStream && (
                  <div className="row" style={{ gap: 6, marginTop: 4 }}>
                    <input
                      className="input mono"
                      type="number"
                      min={1}
                      max={100}
                      value={maxStreams || ''}
                      placeholder="1 ~ 100"
                      onChange={(event) => {
                        const n = Math.max(1, Math.min(100, Math.floor(Number(event.target.value) || 1)));
                        update({ MaxConcurrentStreams: n });
                      }}
                    />
                    <span className="chip">路</span>
                  </div>
                )}
              </div>
              <label className="field">访问模式
                <select className="select" value={settings.Mode}
                  onChange={(event) => update({ Mode: event.target.value as ClientAccessSettings['Mode'] })}>
                  <option value="disabled">仅统计（不拦截）</option>
                  <option value="blacklist">黑名单 · 拦截匹配客户端</option>
                  <option value="whitelist">白名单 · 仅允许匹配客户端</option>
                </select>
              </label>
              {(Object.keys(LISTS) as RuleList[]).map((name) => (
                <div className="col" key={name}>
                  <strong>{LISTS[name]}</strong>
                  {settings[name].length === 0 && <span className="muted">暂无规则</span>}
                  {settings[name].map((rule, index) => (
                    <div className="row-between" key={`${rule.Kind}-${rule.Value}-${index}`}>
                      <span style={{ overflowWrap: 'anywhere' }}>
                        {RULE_KINDS[rule.Kind]} · {rule.Kind === 'platform' ? platformLabel(rule.Value) : rule.Value}
                      </span>
                      <button type="button" className="btn btn-sm" onClick={() =>
                        update({ [name]: settings[name].filter((_, position) => position !== index) })
                      }>移除</button>
                    </div>
                  ))}
                </div>
              ))}
              <form className="col" onSubmit={(event) => {
                event.preventDefault();
                const rule = value.trim();
                if (!rule) return;
                add(list, { Kind: kind, Value: rule });
                setValue('');
              }}>
                <div className="row" style={{ gap: 8 }}>
                  <select className="select" aria-label="添加到名单" value={list}
                    onChange={(event) => setList(event.target.value as RuleList)}>
                    <option value="Blacklist">黑名单</option><option value="Whitelist">白名单</option>
                  </select>
                  <select className="select" aria-label="规则类型" value={kind} onChange={(event) => {
                    setKind(event.target.value as ClientRuleKind);
                    setValue('');
                  }}>
                    <option value="app">客户端名称</option><option value="platform">平台</option>
                    <option value="keyword">标识关键词</option>
                  </select>
                </div>
                {kind === 'platform' ? (
                  <select className="select" aria-label="平台" value={value} required
                    onChange={(event) => setValue(event.target.value)}>
                    <option value="">选择平台</option>
                    {Object.entries(CLIENT_PLATFORMS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                ) : (
                  <input className="input" aria-label="规则值" required maxLength={160}
                    list={kind === 'app' ? suggestions : undefined} value={value}
                    placeholder={kind === 'app' ? '如 Infuse' : '匹配 Client、Device 或 User-Agent'}
                    onChange={(event) => setValue(event.target.value)} />
                )}
                <datalist id={suggestions}>{COMMON_APPS.map((app) => <option value={app} key={app} />)}</datalist>
                <button className="btn btn-sm" type="submit">添加规则</button>
              </form>
            </>
          )}
          <button type="button" className="btn" onClick={() => void save().then((saved) => {
            if (saved) onSaved?.();
          })}>{busy ? '正在保存…' : '保存并生效'}</button>
        </fieldset>
      ) : (
        <button type="button" className="btn btn-sm" onClick={() => void load()}>重新读取</button>
      )}
      {status && <div className="muted" role="status">{status}</div>}
    </section>
  );
}

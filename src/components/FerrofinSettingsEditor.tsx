import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  FolderOpen,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import type {
  ServerSettingDto,
  ServerSettingGroup,
  ServerSettingsDto,
  ServerSettingsUpdateResultDto,
} from '../api/types';
import { ServerFolderPickerSheet } from './ServerFolderPickerSheet';

interface FerrofinSettingsEditorProps {
  onNotify: (msg: string) => void;
}

const GROUP_LABELS: Record<ServerSettingGroup, string> = {
  Network: '网络',
  Library: '媒体库',
  Trickplay: '预览图',
  Images: '图片',
  Providers: '元数据提供方',
  Performance: '性能',
  Logging: '日志',
  Plugins: '插件',
  System: '系统',
};

const GROUP_ORDER: ServerSettingGroup[] = [
  'Network',
  'Library',
  'Providers',
  'Performance',
  'Images',
  'Trickplay',
  'Plugins',
  'Logging',
  'System',
];

const SOURCE_LABELS: Record<string, string> = {
  Default: '默认',
  ConfigFile: '配置文件',
  Environment: '环境变量',
  Flag: '命令行',
  NetworkConfiguration: '网络配置',
  ServerConfiguration: '系统配置',
};

const APPLIES_LABELS: Record<string, string> = {
  Immediately: '立即生效',
  Restart: '重启后生效',
  ProcessRestart: '需重启进程',
};

const UNIT_LABELS: Record<string, string> = {
  MiB: 'MiB',
  seconds: '秒',
  minutes: '分钟',
  hours: '小时',
  days: '天',
  megapixels: '百万像素',
  items: '条',
  events: '事件',
};

function effectiveValue(s: ServerSettingDto): unknown {
  if (s.SavedValue !== undefined) return s.SavedValue;
  return s.Value;
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x));
}

function asBool(s: ServerSettingDto, v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof s.Default === 'string') return s.Default.toLowerCase() === 'true';
  return false;
}

export function FerrofinSettingsEditor({ onNotify }: FerrofinSettingsEditorProps) {
  const [data, setData] = useState<ServerSettingsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [activeGroup, setActiveGroup] = useState<ServerSettingGroup | 'ALL'>('Network');
  const [query, setQuery] = useState('');
  const [onlyChanged, setOnlyChanged] = useState(false);

  // Changes keyed by setting.Key; null means reset to default
  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [listInputs, setListInputs] = useState<Record<string, string>>({});
  const [pickerState, setPickerState] = useState<{
    key: string;
    mode: 'path' | 'pathList';
    initialPath: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await ferrofinApi.get<ServerSettingsDto>('/Ferrofin/Settings');
      setData(resp);
      setDrafts({});
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const settings = data?.Settings ?? [];

  const availableGroups = useMemo(() => {
    const present = new Set(settings.map((s) => s.Group));
    return GROUP_ORDER.filter((g) => present.has(g));
  }, [settings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return settings.filter((s) => {
      if (onlyChanged && !(s.Key in drafts)) return false;
      if (!q && activeGroup !== 'ALL' && s.Group !== activeGroup) return false;
      if (!q) return true;
      return (
        s.Label.toLowerCase().includes(q) ||
        s.Key.toLowerCase().includes(q) ||
        s.Description.toLowerCase().includes(q) ||
        (s.Note ?? '').toLowerCase().includes(q)
      );
    });
  }, [settings, activeGroup, query, onlyChanged, drafts]);

  const changeCount = Object.keys(drafts).length;

  const setDraft = (key: string, val: unknown) => {
    setDrafts((prev) => ({ ...prev, [key]: val }));
  };

  const clearDraft = (key: string) => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const currentVal = (s: ServerSettingDto): unknown => {
    if (s.Key in drafts) return drafts[s.Key];
    return effectiveValue(s);
  };

  const handleSave = async () => {
    if (changeCount === 0) return;
    setSaving(true);
    try {
      const changes: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(drafts)) {
        const meta = settings.find((item) => item.Key === k);
        if (!meta) continue;
        if (v === null) {
          changes[k] = null;
          continue;
        }
        if (meta.Kind === 'Integer') {
          if (v === '') {
            changes[k] = null;
          } else {
            const n = Number(v);
            if (!Number.isInteger(n)) {
              onNotify(`「${meta.Label}」必须为整数`);
              setSaving(false);
              return;
            }
            changes[k] = n;
          }
        } else if (meta.Kind === 'CountOrAuto') {
          const str = String(v).trim();
          if (!str) {
            changes[k] = null;
          } else if (str.toLowerCase() === 'auto') {
            changes[k] = 'auto';
          } else {
            const n = Number(str);
            if (!Number.isInteger(n)) {
              onNotify(`「${meta.Label}」请填整数或 auto`);
              setSaving(false);
              return;
            }
            changes[k] = n;
          }
        } else if (meta.Kind === 'NumberList') {
          const arr = Array.isArray(v) ? v : [];
          const parsed: number[] = [];
          for (const item of arr) {
            const n = Number(item);
            if (!Number.isFinite(n)) {
              onNotify(`「${meta.Label}」包含无效数字：${item}`);
              setSaving(false);
              return;
            }
            parsed.push(n);
          }
          changes[k] = parsed;
        } else {
          changes[k] = v;
        }
      }

      const res = await ferrofinApi.post<ServerSettingsUpdateResultDto>('/Ferrofin/Settings', {
        Changes: changes,
      });
      const parts: string[] = [];
      if ((res?.AppliedNow?.length ?? 0) > 0) {
        parts.push(`${res.AppliedNow.length} 项已立即生效`);
      }
      if ((res?.Changed?.length ?? 0) > 0) {
        parts.push(`${res.Changed.length} 项已写入配置`);
      }
      if (res?.ProcessRestartRequired?.length) {
        parts.push('需重启服务进程生效');
      } else if (res?.RestartRequired) {
        parts.push('重启服务器后生效');
      }
      onNotify(parts.length > 0 ? parts.join('，') : '设置已保存');
      await load();
    } catch (err) {
      onNotify(`保存失败：${formatError(err)}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="muted">正在加载 Ferrofin 核心参数…</div>;
  }
  if (error) {
    return <div className="banner error">读取 Ferrofin 核心参数失败：{error}</div>;
  }
  if (!data) return null;

  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="banner info" style={{ flexDirection: 'column', gap: 4 }}>
        <div className="row-between" style={{ width: '100%' }}>
          <strong>配置文件</strong>
          <span className={`chip ${data.ConfigFileWritable ? 'success' : 'warn'}`}>
            {data.ConfigFileWritable ? '可写入' : '只读'}
          </span>
        </div>
        <div className="mono" style={{ fontSize: 11, wordBreak: 'break-all' }}>
          {data.ConfigFile || '未指定'}
        </div>
      </div>

      {data.RestartPending && (
        <div className="banner error" style={{ alignItems: 'center' }}>
          <AlertTriangle size={15} />
          <span>已有待生效的启动参数变更，重启 Ferrofin 服务后生效。</span>
        </div>
      )}

      <div className="row" style={{ gap: 6 }}>
        <div className="row" style={{ flex: 1, position: 'relative' }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: 10, color: 'var(--ink-muted)', pointerEvents: 'none' }}
          />
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder="搜索参数名或说明…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button
          type="button"
          className={`btn btn-sm ${onlyChanged ? 'btn-primary' : ''}`}
          onClick={() => setOnlyChanged((v) => !v)}
        >
          已改 ({changeCount})
        </button>
      </div>

      {!query.trim() && (
        <div className="segmented" style={{ flexWrap: 'nowrap' }}>
          <button
            type="button"
            className={activeGroup === 'ALL' ? 'active' : ''}
            onClick={() => setActiveGroup('ALL')}
          >
            全部 ({settings.length})
          </button>
          {availableGroups.map((g) => (
            <button
              key={g}
              type="button"
              className={activeGroup === g ? 'active' : ''}
              onClick={() => setActiveGroup(g)}
            >
              {GROUP_LABELS[g] || g}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="muted" style={{ padding: '12px 0' }}>
          没有匹配的参数项
        </div>
      ) : (
        <div className="col" style={{ gap: 10 }}>
          {filtered.map((s) => {
            const val = currentVal(s);
            const isModified = s.Key in drafts;
            const locked = !s.Editable || (!data.ConfigFileWritable && s.Store === 'ConfigFile');
            const unitText = s.Unit ? UNIT_LABELS[s.Unit] || s.Unit : '';
            const sourceText = SOURCE_LABELS[s.Source] || s.Source;
            const appliesText = APPLIES_LABELS[s.Applies] || s.Applies;

            return (
              <div
                key={s.Key}
                className="card col"
                style={{
                  padding: 12,
                  gap: 8,
                  borderColor: isModified ? 'var(--cyan-main)' : 'var(--border-hairline)',
                }}
              >
                <div className="row-between" style={{ alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{s.Label}</div>
                    <div className="muted">{s.Description}</div>
                    {s.Note && (
                      <div className="muted" style={{ marginTop: 2, fontSize: 11 }}>
                        {s.Note}
                      </div>
                    )}
                  </div>
                  <div className="row" style={{ gap: 4, flexShrink: 0 }}>
                    {isModified && <span className="chip cyan">待保存</span>}
                    <span className="chip">{sourceText}</span>
                  </div>
                </div>

                {s.Kind === 'Bool' && (
                  <div className="row-between">
                    <span className="muted">
                      {s.Default !== undefined ? `默认：${s.Default === 'true' ? '开启' : '关闭'}` : ''}
                    </span>
                    <label className="switch">
                      <input
                        type="checkbox"
                        disabled={locked}
                        checked={asBool(s, val)}
                        onChange={(e) => setDraft(s.Key, e.target.checked)}
                      />
                      <span className="switch-track" />
                    </label>
                  </div>
                )}

                {s.Kind === 'Choice' && (
                  <select
                    className="select"
                    disabled={locked}
                    value={val === null || val === undefined ? '' : String(val)}
                    onChange={(e) => setDraft(s.Key, e.target.value)}
                  >
                    {s.Custom &&
                      val !== undefined &&
                      !(s.Options ?? []).some((o) => o.Value === String(val)) && (
                        <option value={String(val)}>当前自定义值 ({String(val)})</option>
                      )}
                    {(s.Options ?? []).map((opt) => (
                      <option key={opt.Value} value={opt.Value}>
                        {opt.Label}
                        {opt.Note ? ` — ${opt.Note}` : ''}
                      </option>
                    ))}
                  </select>
                )}

                {(s.Kind === 'Integer' || s.Kind === 'CountOrAuto') && (
                  <div className="row" style={{ gap: 6 }}>
                    <input
                      className="input mono"
                      type={s.Kind === 'Integer' ? 'number' : 'text'}
                      disabled={locked}
                      min={s.Min}
                      max={s.Max}
                      placeholder={s.Default ? `默认 ${s.Default}` : '留空使用默认'}
                      value={val === null || val === undefined ? '' : String(val)}
                      onChange={(e) => setDraft(s.Key, e.target.value)}
                    />
                    {unitText && <span className="chip">{unitText}</span>}
                  </div>
                )}

                {(s.Kind === 'Text' || s.Kind === 'Url') && (
                  <input
                    className="input"
                    disabled={locked}
                    placeholder={s.Default ? `默认 ${s.Default}` : '留空使用默认'}
                    value={val === null || val === undefined ? '' : String(val)}
                    onChange={(e) => setDraft(s.Key, e.target.value)}
                  />
                )}

                {s.Kind === 'Secret' && (
                  <div className="row" style={{ gap: 6 }}>
                    <input
                      className="input mono"
                      style={{ flex: 1, minWidth: 0 }}
                      type={revealed[s.Key] ? 'text' : 'password'}
                      disabled={locked}
                      placeholder="未设置"
                      value={val === null || val === undefined ? '' : String(val)}
                      onChange={(e) => setDraft(s.Key, e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-icon"
                      onClick={() =>
                        setRevealed((prev) => ({ ...prev, [s.Key]: !prev[s.Key] }))
                      }
                      title={revealed[s.Key] ? '隐藏' : '显示'}
                    >
                      {revealed[s.Key] ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                )}

                {s.Kind === 'Path' && (
                  <div className="row" style={{ gap: 6 }}>
                    <input
                      className="input mono"
                      style={{ flex: 1, minWidth: 0 }}
                      disabled={locked}
                      placeholder={s.Default ? `默认 ${s.Default}` : '/path/to/...'}
                      value={val === null || val === undefined ? '' : String(val)}
                      onChange={(e) => setDraft(s.Key, e.target.value)}
                    />
                    {!locked && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          setPickerState({
                            key: s.Key,
                            mode: 'path',
                            initialPath: val ? String(val) : '',
                          })
                        }
                      >
                        <FolderOpen size={14} />
                        浏览
                      </button>
                    )}
                  </div>
                )}

                {(s.Kind === 'PathList' || s.Kind === 'NumberList') && (
                  <div className="col" style={{ gap: 6 }}>
                    {asStringArray(val).length === 0 ? (
                      <div className="muted">当前列表为空</div>
                    ) : (
                      asStringArray(val).map((item, idx) => (
                        <div key={`${item}-${idx}`} className="row-between list-item">
                          <span className="mono" style={{ wordBreak: 'break-all' }}>
                            {item}
                          </span>
                          {!locked && (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => {
                                const next = asStringArray(val).filter((_, i) => i !== idx);
                                setDraft(s.Key, next);
                              }}
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                    {!locked && (
                      <div className="row" style={{ gap: 6 }}>
                        <input
                          className="input mono"
                          style={{ flex: 1, minWidth: 0 }}
                          type={s.Kind === 'NumberList' ? 'number' : 'text'}
                          placeholder={s.Kind === 'PathList' ? '输入目录路径…' : '输入数字…'}
                          value={listInputs[s.Key] ?? ''}
                          onChange={(e) =>
                            setListInputs((prev) => ({ ...prev, [s.Key]: e.target.value }))
                          }
                        />
                        {s.Kind === 'PathList' && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() =>
                              setPickerState({
                                key: s.Key,
                                mode: 'pathList',
                                initialPath: listInputs[s.Key] ?? '',
                              })
                            }
                          >
                            <FolderOpen size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={!(listInputs[s.Key] ?? '').trim()}
                          onClick={() => {
                            const entry = (listInputs[s.Key] ?? '').trim();
                            if (!entry) return;
                            const next = [...asStringArray(val), entry];
                            setDraft(s.Key, next);
                            setListInputs((prev) => ({ ...prev, [s.Key]: '' }));
                          }}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <div className="row-wrap" style={{ gap: 4 }}>
                    <span className="chip">{appliesText}</span>
                    {s.Min !== undefined || s.Max !== undefined ? (
                      <span className="muted">
                        范围 {s.Min ?? '-∞'} ~ {s.Max ?? '∞'}
                      </span>
                    ) : null}
                    {s.LockedReason && (
                      <span className="chip warn">{s.LockedReason}</span>
                    )}
                  </div>
                  {!locked && (
                    <div className="row" style={{ gap: 4 }}>
                      {isModified && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => clearDraft(s.Key)}
                        >
                          撤销
                        </button>
                      )}
                      {(s.Source === 'ConfigFile' || s.Source === 'ServerConfiguration' || isModified) && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setDraft(s.Key, null)}
                          title="恢复服务端默认值"
                        >
                          <RotateCcw size={12} />
                          恢复默认
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="row-wrap" style={{ paddingTop: 4 }}>
        <button className="btn btn-sm" type="button" onClick={() => void load()} disabled={saving}>
          重新读取
        </button>
        {changeCount > 0 && (
          <button className="btn btn-sm" type="button" onClick={() => setDrafts({})} disabled={saving}>
            放弃 {changeCount} 项修改
          </button>
        )}
        <button
          className="btn btn-primary btn-sm"
          type="button"
          disabled={saving || changeCount === 0}
          onClick={() => void handleSave()}
        >
          <Save size={14} />
          {saving ? '保存中…' : `保存修改 (${changeCount})`}
        </button>
      </div>

      <ServerFolderPickerSheet
        open={pickerState !== null}
        initialPath={pickerState?.initialPath ?? ''}
        title="选择服务端路径"
        onClose={() => setPickerState(null)}
        onSelect={(picked) => {
          if (!pickerState) return;
          if (pickerState.mode === 'path') {
            setDraft(pickerState.key, picked);
          } else {
            const targetSetting = settings.find((x) => x.Key === pickerState.key);
            const cur = asStringArray(
              pickerState.key in drafts
                ? drafts[pickerState.key]
                : targetSetting
                  ? effectiveValue(targetSetting)
                  : []
            );
            if (!cur.includes(picked)) {
              setDraft(pickerState.key, [...cur, picked]);
            }
          }
        }}
      />
    </div>
  );
}

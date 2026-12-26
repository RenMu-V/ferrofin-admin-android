import { useCallback, useEffect, useState } from 'react';
import { Settings, Trash2 } from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import type { PlaybackPruneResultDto, PlaybackStatsSettingsDto } from '../api/types';

const RETENTION_OPTIONS = [
  { days: 0, label: '永久保留' },
  { days: 30, label: '30 天' },
  { days: 90, label: '90 天' },
  { days: 180, label: '180 天' },
  { days: 365, label: '365 天' },
  { days: 730, label: '730 天' },
];

export function PlaybackSettingsPanel({ refresh }: { refresh: number }) {
  const [settings, setSettings] = useState<PlaybackStatsSettingsDto | null>(null);
  const [ignored, setIgnored] = useState<Record<string, boolean>>({});
  const [retentionDays, setRetentionDays] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  const load = useCallback(async () => {
    setStatus('正在读取统计设置…');
    try {
      const data = await ferrofinApi.get<PlaybackStatsSettingsDto>('/Ferrofin/Playback/Settings');
      setSettings(data);
      const map: Record<string, boolean> = {};
      for (const id of data.IgnoredUserIds ?? []) map[id] = true;
      setIgnored(map);
      setRetentionDays(data.RetentionDays ?? 0);
      setStatus('');
    } catch (err) {
      setStatus(`读取失败：${formatError(err)}`);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refresh]);

  const save = async () => {
    setBusy(true);
    setStatus('正在保存…');
    try {
      const ignoredIds = Object.entries(ignored)
        .filter(([, checked]) => checked)
        .map(([id]) => id);
      const saved = await ferrofinApi.post<PlaybackStatsSettingsDto>(
        '/Ferrofin/Playback/Settings',
        { IgnoredUserIds: ignoredIds, RetentionDays: retentionDays },
      );
      setSettings(saved);
      setStatus('统计设置已保存并生效');
    } catch (err) {
      setStatus(`保存失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const prune = async () => {
    if (retentionDays <= 0) {
      setStatus('当前为永久保留，请先选择保留天数并保存。');
      return;
    }
    setBusy(true);
    setStatus('正在清理历史记录…');
    try {
      const res = await ferrofinApi.post<PlaybackPruneResultDto>('/Ferrofin/Playback/Prune', {
        OlderThanDays: retentionDays,
      });
      setStatus(
        res.DeletedEvents > 0
          ? `已清理 ${res.DeletedEvents} 条过期记录（截止 ${res.CutoffDate ?? ''}）`
          : '没有超过保留期的记录需要清理',
      );
    } catch (err) {
      setStatus(`清理失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card col">
      <h3 className="card-title">
        <Settings size={16} color="var(--cyan-main)" />
        统计设置与历史管理
      </h3>
      <div className="muted">设置深度分析排除账号与历史保留周期（TSV 备份可在网页控制台一键下载）。</div>

      <label className="field">
        历史记录保留周期
        <select
          className="select"
          value={retentionDays}
          disabled={busy}
          onChange={(e) => setRetentionDays(Number(e.target.value))}
        >
          {RETENTION_OPTIONS.map((opt) => (
            <option key={opt.days} value={opt.days}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>

      <div className="col" style={{ gap: 6 }}>
        <strong>忽略用户（不计入深度分析报表）</strong>
        {(settings?.AvailableUsers ?? []).length === 0 ? (
          <div className="muted">暂无用户列表</div>
        ) : (
          (settings?.AvailableUsers ?? []).map((u) => (
            <label key={u.UserId} className="switch-row">
              <span>{u.Name}</span>
              <span className="switch">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={!!ignored[u.UserId]}
                  onChange={(e) =>
                    setIgnored((prev) => ({ ...prev, [u.UserId]: e.target.checked }))
                  }
                />
                <span className="switch-track" />
              </span>
            </label>
          ))
        )}
      </div>

      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn" disabled={busy} onClick={() => void save()}>
          保存设置
        </button>
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void prune()}>
          <Trash2 size={14} />
          按保留期清理
        </button>
      </div>

      {status && (
        <div className="muted" role="status">
          {status}
        </div>
      )}
    </section>
  );
}

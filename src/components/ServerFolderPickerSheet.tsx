import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronRight,
  Folder,
  FolderOpen,
  HardDrive,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import type { FileSystemEntryInfo } from '../api/types';

interface ServerFolderPickerSheetProps {
  open: boolean;
  initialPath?: string;
  quickPaths?: string[];
  title?: string;
  onClose: () => void;
  onSelect: (path: string) => void;
}

export function ServerFolderPickerSheet({
  open,
  initialPath,
  quickPaths = [],
  title = '选择服务端目录',
  onClose,
  onSelect,
}: ServerFolderPickerSheetProps) {
  const [currentPath, setCurrentPath] = useState('');
  const [pathInput, setPathInput] = useState('');
  const [drives, setDrives] = useState<FileSystemEntryInfo[]>([]);
  const [entries, setEntries] = useState<FileSystemEntryInfo[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDirectory = useCallback(async (targetPath: string) => {
    const clean = targetPath.trim();
    setLoading(true);
    setError(null);
    setFilter('');
    try {
      if (!clean) {
        const list = await ferrofinApi.get<FileSystemEntryInfo[]>('/Environment/Drives');
        const rows = Array.isArray(list) ? list : [];
        setDrives(rows);
        setEntries(rows);
        setCurrentPath('');
        setPathInput('');
      } else {
        const list = await ferrofinApi.get<FileSystemEntryInfo[]>(
          '/Environment/DirectoryContents',
          {
            query: {
              path: clean,
              includeDirectories: true,
              includeFiles: false,
            },
          }
        );
        setEntries(Array.isArray(list) ? list : []);
        setCurrentPath(clean);
        setPathInput(clean);
      }
    } catch (err) {
      setError(`读取目录失败：${formatError(err)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    ferrofinApi
      .get<FileSystemEntryInfo[]>('/Environment/Drives')
      .then((list) => {
        if (!cancelled) setDrives(Array.isArray(list) ? list : []);
      })
      .catch(() => {});

    const start = initialPath?.trim() || '';
    if (start) {
      void loadDirectory(start);
    } else {
      void loadDirectory('');
    }
    return () => {
      cancelled = true;
    };
  }, [open, initialPath, loadDirectory]);

  const handleGoUp = async () => {
    if (!currentPath) return;
    setLoading(true);
    setError(null);
    try {
      const parent = await ferrofinApi.get<string | null>('/Environment/ParentPath', {
        query: { path: currentPath },
      });
      if (parent && parent !== currentPath) {
        await loadDirectory(parent);
      } else {
        await loadDirectory('');
      }
    } catch {
      await loadDirectory('');
    }
  };

  const shortcuts = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const p of [...quickPaths, ...drives.map((d) => d.Path)]) {
      const v = (p || '').trim();
      if (v && !seen.has(v)) {
        seen.add(v);
        out.push(v);
      }
    }
    return out.slice(0, 8);
  }, [quickPaths, drives]);

  const filteredEntries = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        (e.Name || '').toLowerCase().includes(q) || (e.Path || '').toLowerCase().includes(q)
    );
  }, [entries, filter]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 120 }}
      onClick={() => !loading && onClose()}
    >
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="row" style={{ gap: 6 }}>
            <FolderOpen size={17} color="var(--cyan-main)" />
            <strong>{title}</strong>
          </div>
          <button
            className="btn btn-icon"
            type="button"
            disabled={loading}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ gap: 10 }}>
          <form
            className="row"
            style={{ gap: 6 }}
            onSubmit={(e) => {
              e.preventDefault();
              void loadDirectory(pathInput);
            }}
          >
            <button
              className="btn btn-sm"
              type="button"
              disabled={loading || !currentPath}
              title="返回上级目录"
              onClick={() => void handleGoUp()}
            >
              <ArrowUp size={14} />
              上级
            </button>
            <input
              className="input mono"
              style={{ flex: 1, minWidth: 0 }}
              placeholder="输入路径，如 /home/Symlink"
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
            />
            <button className="btn btn-sm" type="submit" disabled={loading}>
              前往
            </button>
          </form>

          {shortcuts.length > 0 && (
            <div className="row-wrap" style={{ gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${!currentPath ? 'btn-primary' : ''}`}
                disabled={loading}
                onClick={() => void loadDirectory('')}
              >
                <HardDrive size={12} />
                根目录
              </button>
              {shortcuts.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`btn btn-sm mono ${currentPath === p ? 'btn-primary' : ''}`}
                  style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}
                  disabled={loading}
                  onClick={() => void loadDirectory(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          )}

          {entries.length > 6 && (
            <div className="row" style={{ gap: 6 }}>
              <Search size={14} color="var(--ink-muted)" />
              <input
                className="input"
                style={{ flex: 1 }}
                placeholder={`筛选当前目录（共 ${entries.length} 项）…`}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
          )}

          {error && <div className="banner error">{error}</div>}

          <div
            className="col"
            style={{
              gap: 6,
              maxHeight: '44vh',
              overflowY: 'auto',
              paddingRight: 2,
            }}
          >
            {loading ? (
              <div className="row" style={{ justifyContent: 'center', padding: 24, gap: 8 }}>
                <Loader2 size={18} className="spin" />
                <span className="muted">正在读取服务端目录…</span>
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="muted" style={{ textAlign: 'center', padding: 20 }}>
                {currentPath ? '该目录下没有子文件夹' : '未获取到可用挂载目录'}
              </div>
            ) : (
              filteredEntries.map((entry) => (
                <div
                  key={entry.Path}
                  className="list-item row-between"
                  style={{ gap: 8, padding: '8px 10px' }}
                >
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      background: 'transparent',
                      border: 0,
                      padding: 0,
                      color: 'inherit',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                    onClick={() => void loadDirectory(entry.Path)}
                  >
                    <Folder size={16} color="var(--cyan-main)" style={{ flexShrink: 0 }} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 13,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {entry.Name || entry.Path}
                      </div>
                      <div
                        className="mono muted"
                        style={{
                          fontSize: 11,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {entry.Path}
                      </div>
                    </div>
                    <ChevronRight size={14} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      onSelect(entry.Path);
                      onClose();
                    }}
                  >
                    <Check size={12} />
                    选定
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="modal-footer" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div
            className="mono muted"
            style={{
              flex: '1 1 100%',
              fontSize: 11,
              wordBreak: 'break-all',
            }}
          >
            当前路径：{currentPath || '未选择（请点进目录或点右侧「选定」）'}
          </div>
          <button className="btn" type="button" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-primary"
            type="button"
            disabled={!currentPath}
            onClick={() => {
              onSelect(currentPath);
              onClose();
            }}
          >
            <Check size={14} />
            选择当前目录
          </button>
        </div>
      </div>
    </div>
  );
}

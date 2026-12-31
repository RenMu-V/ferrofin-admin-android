import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ferrofinApi, formatError } from '../api/client';
import type {
  LibraryOptionsDto,
  LibraryOptionsResultDto,
  ScheduledTaskDto,
  VirtualFolderDto,
} from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CoverGeneratorSheet } from '../components/CoverGeneratorSheet';
import { LibraryOptionsEditor } from '../components/LibraryOptionsEditor';
import { ServerFolderPickerSheet } from '../components/ServerFolderPickerSheet';

interface LibrariesPageProps {
  onNotify: (msg: string) => void;
}

const COLLECTION_TYPES = [
  { value: 'movies', label: '电影 (movies)' },
  { value: 'tvshows', label: '剧集 (tvshows)' },
  { value: 'music', label: '音乐 (music)' },
  { value: 'homevideos', label: '家庭视频 / 照片 (homevideos)' },
  { value: 'books', label: '电子书 (books)' },
  { value: 'mixed', label: '混合内容 (mixed)' },
];

export function LibrariesPage({ onNotify }: LibrariesPageProps) {
  const [folders, setFolders] = useState<VirtualFolderDto[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [scanTask, setScanTask] = useState<ScheduledTaskDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [coverModal, setCoverModal] = useState<{ open: boolean; libId?: string }>({ open: false });
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('movies');
  const [newPath, setNewPath] = useState('');

  const [renameTarget, setRenameTarget] = useState<VirtualFolderDto | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [editTarget, setEditTarget] = useState<VirtualFolderDto | null>(null);
  const [addPathInput, setAddPathInput] = useState('');
  const [optionsDraft, setOptionsDraft] = useState<LibraryOptionsDto>({});
  const [availableOptions, setAvailableOptions] = useState<LibraryOptionsResultDto | null>(null);
  const [loadingAvailable, setLoadingAvailable] = useState(false);

  const [folderPicker, setFolderPicker] = useState<'new' | 'edit' | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<VirtualFolderDto | null>(null);
  const [busy, setBusy] = useState(false);

  const loadThumb = useCallback(async (itemId: string, bust?: number) => {
    try {
      const uri = await ferrofinApi.fetchImage(`/Items/${encodeURIComponent(itemId)}/Images/Primary`, {
        maxWidth: 320,
        ...(bust ? { tag: bust } : {}),
      });
      setThumbs((prev) => ({ ...prev, [itemId]: uri }));
    } catch {
      /* library has no primary cover yet */
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [vfs, tasks] = await Promise.all([
        ferrofinApi.get<VirtualFolderDto[]>('/Library/VirtualFolders'),
        ferrofinApi.get<ScheduledTaskDto[]>('/ScheduledTasks').catch(() => []),
      ]);
      const list = Array.isArray(vfs) ? vfs : [];
      setFolders(list);
      const refreshTask = (Array.isArray(tasks) ? tasks : []).find((t) => t.Key === 'RefreshLibrary');
      setScanTask(refreshTask || null);
      for (const vf of list) {
        if (vf.ItemId && vf.PrimaryImageItemId) {
          void loadThumb(vf.ItemId);
        }
      }
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, [loadThumb]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Poll scan progress while RefreshLibrary is running.
  useEffect(() => {
    if (scanTask?.State !== 'Running') return;
    const timer = window.setInterval(() => {
      ferrofinApi
        .get<ScheduledTaskDto[]>('/ScheduledTasks')
        .then((tasks) => {
          const t = (Array.isArray(tasks) ? tasks : []).find((x) => x.Key === 'RefreshLibrary');
          setScanTask(t || null);
          if (t && t.State !== 'Running') {
            void loadAll();
          }
        })
        .catch(() => {});
    }, 2500);
    return () => window.clearInterval(timer);
  }, [scanTask?.State, loadAll]);

  const coverTargets = useMemo(
    () =>
      folders
        .filter((f): f is VirtualFolderDto & { ItemId: string } => Boolean(f.ItemId))
        .map((f) => ({ id: f.ItemId, name: f.Name || f.ItemId })),
    [folders]
  );

  const quickFolderPaths = useMemo(() => {
    const parents = new Set<string>();
    for (const vf of folders) {
      for (const loc of vf.Locations || []) {
        const clean = loc.replace(/\/+$/, '');
        const idx = clean.lastIndexOf('/');
        if (idx > 0) {
          parents.add(clean.slice(0, idx));
        }
      }
    }
    return Array.from(parents);
  }, [folders]);

  const handleScanAll = async () => {
    try {
      await ferrofinApi.post('/Library/Refresh');
      onNotify('已触发全库扫描');
      void loadAll();
    } catch (err) {
      onNotify(`触发扫描失败：${formatError(err)}`);
    }
  };

  const handleScanOne = async (vf: VirtualFolderDto) => {
    if (!vf.ItemId) return;
    try {
      await ferrofinApi.post(`/Items/${encodeURIComponent(vf.ItemId)}/Refresh`, undefined, {
        query: {
          Recursive: true,
          ImageRefreshMode: 'Default',
          MetadataRefreshMode: 'Default',
          ReplaceAllImages: false,
          ReplaceAllMetadata: false,
        },
      });
      onNotify(`已触发「${vf.Name}」扫描`);
      void loadAll();
    } catch (err) {
      onNotify(`扫描失败：${formatError(err)}`);
    }
  };

  const handleAddLibrary = async () => {
    if (!newName.trim() || !newPath.trim()) return;
    setBusy(true);
    try {
      await ferrofinApi.post(
        '/Library/VirtualFolders',
        {
          LibraryOptions: {
            PathInfos: [{ Path: newPath.trim() }],
          },
        },
        {
          query: {
            name: newName.trim(),
            collectionType: newType,
            refreshLibrary: true,
          },
        }
      );
      onNotify(`已创建媒体库「${newName.trim()}」`);
      setAddOpen(false);
      setNewName('');
      setNewPath('');
      await loadAll();
    } catch (err) {
      onNotify(`创建失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async () => {
    if (!renameTarget?.Name || !renameValue.trim()) return;
    setBusy(true);
    try {
      await ferrofinApi.post('/Library/VirtualFolders/Name', undefined, {
        query: {
          name: renameTarget.Name,
          newName: renameValue.trim(),
          refreshLibrary: true,
        },
      });
      onNotify(`已重命名为「${renameValue.trim()}」`);
      setRenameTarget(null);
      await loadAll();
    } catch (err) {
      onNotify(`重命名失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLibrary = async () => {
    if (!deleteTarget?.Name) return;
    setBusy(true);
    try {
      await ferrofinApi.del('/Library/VirtualFolders', {
        query: { name: deleteTarget.Name, refreshLibrary: true },
      });
      onNotify(`已移除媒体库「${deleteTarget.Name}」`);
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      onNotify(`移除失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const openEditLibrary = useCallback(async (vf: VirtualFolderDto) => {
    setEditTarget(vf);
    setAddPathInput('');
    setOptionsDraft({ ...(vf.LibraryOptions || {}) });
    setAvailableOptions(null);
    setLoadingAvailable(true);
    try {
      const avail = await ferrofinApi.get<LibraryOptionsResultDto>('/Libraries/AvailableOptions', {
        query: {
          ...(vf.CollectionType ? { libraryContentType: vf.CollectionType } : {}),
          isNewLibrary: false,
        },
      });
      setAvailableOptions(avail);
    } catch {
      /* fallback to existing TypeOptions inside LibraryOptions */
    } finally {
      setLoadingAvailable(false);
    }
  }, []);

  const handleAddPath = async () => {
    if (!editTarget?.Name || !addPathInput.trim()) return;
    const newLoc = addPathInput.trim();
    setBusy(true);
    try {
      await ferrofinApi.post(
        '/Library/VirtualFolders/Paths',
        { Name: editTarget.Name, Path: newLoc },
        { query: { refreshLibrary: true } }
      );
      onNotify('已添加目录路径');
      setAddPathInput('');
      setEditTarget((prev) =>
        prev
          ? {
              ...prev,
              Locations: [...(prev.Locations || []), newLoc],
            }
          : null
      );
      await loadAll();
    } catch (err) {
      onNotify(`添加路径失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRemovePath = async (folderName: string, p: string) => {
    setBusy(true);
    try {
      await ferrofinApi.del('/Library/VirtualFolders/Paths', {
        query: { name: folderName, path: p, refreshLibrary: true },
      });
      onNotify('已移除目录路径');
      setEditTarget((prev) =>
        prev
          ? {
              ...prev,
              Locations: (prev.Locations || []).filter((x) => x !== p),
            }
          : null
      );
      await loadAll();
    } catch (err) {
      onNotify(`移除路径失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOptions = async () => {
    if (!editTarget?.ItemId) return;
    setBusy(true);
    try {
      await ferrofinApi.post('/Library/VirtualFolders/LibraryOptions', {
        Id: editTarget.ItemId,
        LibraryOptions: optionsDraft,
      });
      onNotify('已保存媒体库选项');
      setEditTarget(null);
      await loadAll();
    } catch (err) {
      onNotify(`保存选项失败：${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const scanPct =
    scanTask?.State === 'Running' ? Math.round(scanTask.CurrentProgressPercentage ?? 0) : null;

  return (
    <>
      <div className="row-between">
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>媒体库管理</h2>
          <div className="muted">共 {folders.length} 个媒体库 · 支持 16 套动态封面</div>
        </div>
        <button className="btn btn-sm" type="button" onClick={() => void loadAll()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          刷新
        </button>
      </div>

      <div className="row-wrap">
        <button className="btn btn-primary btn-sm" type="button" onClick={() => setAddOpen(true)}>
          <FolderPlus size={14} />
          添加媒体库
        </button>
        <button className="btn btn-sm" type="button" onClick={() => void handleScanAll()}>
          <RefreshCw size={14} />
          扫描全部
        </button>
        <button
          className="btn btn-pink btn-sm"
          type="button"
          disabled={coverTargets.length === 0}
          onClick={() => setCoverModal({ open: true })}
        >
          <Sparkles size={14} />
          动态生成封面
        </button>
      </div>

      {scanPct !== null && (
        <div className="card col" style={{ gap: 6 }}>
          <div className="row-between">
            <strong>正在扫描所有媒体库…</strong>
            <span className="chip cyan">{scanPct}%</span>
          </div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${scanPct}%` }} />
          </div>
        </div>
      )}

      {error && <div className="banner error">{error}</div>}

      {folders.map((vf) => (
        <div key={vf.ItemId || vf.Name} className="card col">
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <div className="library-thumb">
              {vf.ItemId && thumbs[vf.ItemId] ? (
                <img
                  src={thumbs[vf.ItemId]}
                  alt={vf.Name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <ImageIcon size={22} />
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="row-between">
                <strong style={{ fontSize: 15 }}>{vf.Name}</strong>
                <span className="chip">{vf.CollectionType || 'mixed'}</span>
              </div>
              <div className="mono muted" style={{ marginTop: 4, wordBreak: 'break-all' }}>
                {(vf.Locations || []).join('\n') || '未配置路径'}
              </div>
            </div>
          </div>

          <div className="row-wrap">
            {vf.ItemId && (
              <button
                className="btn btn-primary btn-sm"
                type="button"
                onClick={() => setCoverModal({ open: true, libId: vf.ItemId })}
              >
                <Sparkles size={13} />
                动态生成封面
              </button>
            )}
            <button className="btn btn-sm" type="button" onClick={() => void handleScanOne(vf)}>
              <RefreshCw size={13} />
              扫描
            </button>
            <button
              className="btn btn-sm"
              type="button"
              onClick={() => void openEditLibrary(vf)}
            >
              <SlidersHorizontal size={13} />
              路径与选项
            </button>
            <button
              className="btn btn-sm"
              type="button"
              onClick={() => {
                setRenameTarget(vf);
                setRenameValue(vf.Name || '');
              }}
            >
              <Edit3 size={13} />
              重命名
            </button>
            <button
              className="btn btn-sm btn-danger"
              type="button"
              onClick={() => setDeleteTarget(vf)}
            >
              <Trash2 size={13} />
              删除
            </button>
          </div>
        </div>
      ))}

      <CoverGeneratorSheet
        open={coverModal.open}
        libraries={coverTargets}
        initialLibraryId={coverModal.libId}
        onClose={() => setCoverModal({ open: false })}
        onApplied={(id) => {
          onNotify('媒体库封面已更新');
          void loadThumb(id, Date.now());
        }}
      />

      {addOpen && (
        <div className="modal-backdrop" onClick={() => !busy && setAddOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>添加媒体库</strong>
              <button className="btn btn-icon" type="button" onClick={() => setAddOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>媒体库名称</label>
                <input
                  className="input"
                  placeholder="例如 电影 / 剧集"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>
              <div className="field">
                <label>内容类型</label>
                <select className="select" value={newType} onChange={(e) => setNewType(e.target.value)}>
                  {COLLECTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>服务端目录路径</label>
                <div className="row" style={{ gap: 6 }}>
                  <input
                    className="input mono"
                    style={{ flex: 1, minWidth: 0 }}
                    placeholder="/home/Symlink/..."
                    value={newPath}
                    onChange={(e) => setNewPath(e.target.value)}
                  />
                  <button
                    className="btn btn-sm"
                    type="button"
                    disabled={busy}
                    onClick={() => setFolderPicker('new')}
                  >
                    <FolderOpen size={14} />
                    浏览
                  </button>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" type="button" onClick={() => setAddOpen(false)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy || !newName.trim() || !newPath.trim()}
                onClick={() => void handleAddLibrary()}
              >
                <Plus size={14} />
                创建并扫描
              </button>
            </div>
          </div>
        </div>
      )}

      {renameTarget && (
        <div className="modal-backdrop" onClick={() => !busy && setRenameTarget(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>重命名「{renameTarget.Name}」</strong>
              <button className="btn btn-icon" type="button" onClick={() => setRenameTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>新名称</label>
                <input
                  className="input"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" type="button" onClick={() => setRenameTarget(null)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy || !renameValue.trim()}
                onClick={() => void handleRename()}
              >
                保存名称
              </button>
            </div>
          </div>
        </div>
      )}

      {editTarget && (
        <div className="modal-backdrop" onClick={() => !busy && setEditTarget(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>管理「{editTarget.Name}」</strong>
              <button className="btn btn-icon" type="button" onClick={() => setEditTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>已挂载目录</label>
                {(editTarget.Locations || []).map((p) => (
                  <div key={p} className="row-between list-item">
                    <span className="mono" style={{ wordBreak: 'break-all' }}>
                      {p}
                    </span>
                    <button
                      className="btn btn-sm btn-danger"
                      type="button"
                      disabled={busy}
                      onClick={() => editTarget.Name && void handleRemovePath(editTarget.Name, p)}
                    >
                      移除
                    </button>
                  </div>
                ))}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <input
                  className="input mono"
                  style={{ flex: 1, minWidth: 0 }}
                  placeholder="新增服务端目录路径"
                  value={addPathInput}
                  onChange={(e) => setAddPathInput(e.target.value)}
                />
                <button
                  className="btn btn-sm"
                  type="button"
                  disabled={busy}
                  onClick={() => setFolderPicker('edit')}
                >
                  <FolderOpen size={14} />
                  浏览
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  type="button"
                  disabled={busy || !addPathInput.trim()}
                  onClick={() => void handleAddPath()}
                >
                  添加
                </button>
              </div>
              <div className="field">
                <label>媒体库刮削与播放选项</label>
                <LibraryOptionsEditor
                  collectionType={editTarget.CollectionType}
                  value={optionsDraft}
                  available={availableOptions}
                  loadingAvailable={loadingAvailable}
                  onChange={setOptionsDraft}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" type="button" onClick={() => setEditTarget(null)}>
                关闭
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={busy}
                onClick={() => void handleSaveOptions()}
              >
                保存选项
              </button>
            </div>
          </div>
        </div>
      )}

      <ServerFolderPickerSheet
        open={folderPicker !== null}
        initialPath={folderPicker === 'new' ? newPath : addPathInput}
        quickPaths={quickFolderPaths}
        title={folderPicker === 'new' ? '选择媒体库目录' : '选择要添加的目录'}
        onClose={() => setFolderPicker(null)}
        onSelect={(picked) => {
          if (folderPicker === 'new') {
            setNewPath(picked);
            if (!newName.trim()) {
              const base = picked.replace(/\/+$/, '').split('/').pop();
              if (base) setNewName(base);
            }
          } else {
            setAddPathInput(picked);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="移除媒体库"
        message={`确认移除媒体库「${deleteTarget?.Name || ''}」？\n（仅移除入库索引，不会删除磁盘媒体文件）`}
        confirmLabel="确认移除"
        danger
        busy={busy}
        onConfirm={() => void handleDeleteLibrary()}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

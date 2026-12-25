import React from 'react';
import {
  Activity,
  BarChart3,
  FolderKanban,
  Moon,
  Server,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import type { PublicProfile, ThemeMode } from '../api/types';

export type TabKey = 'overview' | 'libraries' | 'stats' | 'users' | 'system';

interface LayoutProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  profile: PublicProfile;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenServers: () => void;
  toast: string | null;
  children: React.ReactNode;
}

const TABS: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
  { key: 'overview', label: '总览', icon: <Activity size={19} /> },
  { key: 'libraries', label: '媒体库', icon: <FolderKanban size={19} /> },
  { key: 'stats', label: '统计', icon: <BarChart3 size={19} /> },
  { key: 'users', label: '用户', icon: <Users size={19} /> },
  { key: 'system', label: '系统', icon: <Settings size={19} /> },
];

export function Layout({
  activeTab,
  onSelectTab,
  profile,
  theme,
  onToggleTheme,
  onOpenServers,
  toast,
  children,
}: LayoutProps) {
  return (
    <>
      <div className="brand-strip" />
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-title">
            <span className="brand-dot">F</span>
            <div style={{ minWidth: 0 }}>
              <div className="topbar-name">{profile.name}</div>
              <div className="topbar-url">{profile.serverUrl}</div>
            </div>
          </div>
          <div className="row">
            <button
              className="btn btn-icon"
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? '切换浅白青粉主题' : '切换经典深色'}
              aria-label="切换主题"
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              className="btn btn-icon"
              type="button"
              onClick={onOpenServers}
              title="切换服务器"
              aria-label="切换服务器"
            >
              <Server size={17} />
            </button>
          </div>
        </div>
      </header>

      <div className="app-shell">
        <main className="page-content">{children}</main>
      </div>

      {toast && <div className="toast">{toast}</div>}

      <nav className="bottom-nav">
        <div className="bottom-nav-inner">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`nav-item ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => onSelectTab(tab.key)}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}

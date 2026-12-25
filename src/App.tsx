import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ferrofinApi } from './api/client';
import type { ProfileStorePublic, ThemeMode } from './api/types';
import { Layout, type TabKey } from './components/Layout';
import { LibrariesPage } from './pages/LibrariesPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { StatsPage } from './pages/StatsPage';
import { SystemPage } from './pages/SystemPage';
import { UsersPage } from './pages/UsersPage';

const EMPTY_STORE: ProfileStorePublic = {
  profiles: [],
  activeProfileId: null,
  theme: 'cyanrose',
};

export function App() {
  const [store, setStore] = useState<ProfileStorePublic>(EMPTY_STORE);
  const [ready, setReady] = useState(false);
  const [showServers, setShowServers] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    ferrofinApi
      .listProfiles()
      .then((s) => setStore(s))
      .catch(() => setStore(EMPTY_STORE))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', store.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', store.theme === 'dark' ? '#101418' : '#f6f8f9');
    }
  }, [store.theme]);

  const activeProfile = useMemo(
    () => store.profiles.find((p) => p.id === store.activeProfileId) || null,
    [store]
  );

  const handleToggleTheme = useCallback(async () => {
    const next: ThemeMode = store.theme === 'dark' ? 'cyanrose' : 'dark';
    setStore((prev) => ({ ...prev, theme: next }));
    try {
      await ferrofinApi.setTheme(next);
    } catch {
      /* ignore */
    }
  }, [store.theme]);

  if (!ready) {
    return (
      <div className="login-page">
        <div className="brand-strip" />
        <div className="muted">正在加载 Ferrofin 管理…</div>
      </div>
    );
  }

  if (!activeProfile || showServers) {
    return (
      <LoginPage
        store={store}
        theme={store.theme}
        onToggleTheme={() => void handleToggleTheme()}
        onStoreUpdated={(next) => {
          setStore(next);
          if (next.activeProfileId) {
            setShowServers(false);
          }
        }}
        onBack={activeProfile ? () => setShowServers(false) : undefined}
      />
    );
  }

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      profile={activeProfile}
      theme={store.theme}
      onToggleTheme={() => void handleToggleTheme()}
      onOpenServers={() => setShowServers(true)}
      toast={toast}
    >
      {activeTab === 'overview' && <OverviewPage key={activeProfile.id} onNotify={notify} />}
      {activeTab === 'libraries' && <LibrariesPage key={activeProfile.id} onNotify={notify} />}
      {activeTab === 'stats' && <StatsPage key={activeProfile.id} />}
      {activeTab === 'users' && <UsersPage key={activeProfile.id} onNotify={notify} />}
      {activeTab === 'system' && (
        <SystemPage
          key={activeProfile.id}
          theme={store.theme}
          onToggleTheme={() => void handleToggleTheme()}
          onOpenServers={() => setShowServers(true)}
          onNotify={notify}
        />
      )}
    </Layout>
  );
}

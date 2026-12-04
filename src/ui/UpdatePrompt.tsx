import { useRegisterSW } from 'virtual:pwa-register/react';

/** PWA update banner – a new version is never applied silently or served stale. */
export function UpdatePrompt() {
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Check for a new version every 30 minutes while the app is open.
      if (reg) setInterval(() => { void reg.update(); }, 30 * 60_000);
    },
  });
  if (!needRefresh) return null;
  return (
    <div className="update-banner" role="alert">
      <span>A new version of AI Woman is available.</span>
      <span className="row">
        <button className="btn ghost" onClick={() => setNeedRefresh(false)}>Later</button>
        <button className="btn primary" onClick={() => updateServiceWorker(true)}>Update</button>
      </span>
    </div>
  );
}

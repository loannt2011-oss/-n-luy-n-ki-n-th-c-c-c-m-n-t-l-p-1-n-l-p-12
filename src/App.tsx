import { useCallback, useState } from 'react';
import DashboardShell from './components/DashboardShell';
import PortalAuth from './components/PortalAuth';
import { logoutAccount } from './lib/api';
import type { SafeUser } from './types';

export default function App() {
  // Hold session Bearer token strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<SafeUser | null>(null);

  const handleAuthenticated = useCallback((nextToken: string, nextUser: SafeUser) => {
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const handleLogout = useCallback(() => {
    const activeToken = token;
    setToken(null);
    setUser(null);
    if (activeToken) {
      void logoutAccount(activeToken).catch(() => undefined);
    }
  }, [token]);

  if (!token || !user) {
    return <PortalAuth onAuthenticated={handleAuthenticated} />;
  }

  return (
    <DashboardShell
      token={token}
      user={user}
      onUserUpdated={setUser}
      onLogout={handleLogout}
    />
  );
}

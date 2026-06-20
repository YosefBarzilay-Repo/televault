import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { getAuthStatus } from "./api/client";
import Library from "./pages/Library";
import Setup from "./pages/Setup";

export default function App() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const location = useLocation();

  useEffect(() => {
    document.documentElement.lang = "he";
    document.documentElement.dir = "rtl";
    getAuthStatus()
      .then((status) => setAuthenticated(status.authenticated))
      .catch(() => setAuthenticated(false));
  }, []);

  if (authenticated === null) {
    return <div className="grid min-h-screen place-items-center bg-vault-cream text-2xl font-black text-vault-text">טלוולט</div>;
  }

  return (
    <Routes>
      <Route path="/setup" element={<Setup onAuthenticated={() => setAuthenticated(true)} />} />
      <Route
        path="/"
        element={authenticated ? <Library onLoggedOut={() => setAuthenticated(false)} /> : <Navigate to="/setup" state={{ from: location }} replace />}
      />
    </Routes>
  );
}

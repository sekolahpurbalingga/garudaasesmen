import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";

const SettingsCtx = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState({});
  const refresh = async () => {
    try { const r = await api.get("/settings"); setSettings(r.data || {}); } catch {}
  };
  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    const root = document.documentElement;
    if (settings.primary_color) root.style.setProperty("--brand-primary", settings.primary_color);
    if (settings.accent_color) root.style.setProperty("--brand-accent", settings.accent_color);
  }, [settings]);
  return <SettingsCtx.Provider value={{ settings, refresh, setSettings }}>{children}</SettingsCtx.Provider>;
}
export const useSettings = () => useContext(SettingsCtx);

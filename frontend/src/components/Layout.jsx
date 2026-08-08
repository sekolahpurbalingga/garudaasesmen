import React from "react";
import { useAuth } from "@/context/AuthContext";
import { useSettings } from "@/context/SettingsContext";
import { LogOut, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Footer() {
  return (
    <footer className="w-full py-4 text-center">
      <p className="text-xs" style={{ color: "#8B1538" }} data-testid="app-footer">
        Tim Kurikulum (App by: eka sbn Artmedia)
      </p>
    </footer>
  );
}

export function TopBar({ title, right }) {
  const { user, logout } = useAuth();
  const { settings } = useSettings();
  return (
    <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/90 border-b border-slate-200">
      <div className="max-w-[1400px] mx-auto px-6 py-3 flex items-center gap-4">
        <div className="flex items-center gap-3">
          {settings.logo_url ? (
            <img src={settings.logo_url} alt="Logo" className="w-9 h-9 object-contain rounded" />
          ) : (
            <div className="w-9 h-9 rounded flex items-center justify-center text-white"
                 style={{ background: settings.primary_color || "#0A2540" }}>
              <ShieldCheck className="w-5 h-5" />
            </div>
          )}
          <div>
            <div className="font-display font-bold text-[15px] leading-tight" data-testid="brand-name">
              {settings.app_name || "Asesmen Garuda"}
            </div>
            <div className="text-[11px] text-slate-500 leading-tight">{settings.school_name || "Sekolah"}</div>
          </div>
        </div>
        <div className="flex-1 flex items-center">
          <h1 className="font-display text-lg font-semibold text-slate-800 ml-6">{title}</h1>
        </div>
        {right}
        {user && (
          <div className="flex items-center gap-3 pl-4 border-l border-slate-200">
            <div className="text-right">
              <div className="text-sm font-semibold text-slate-800">{user.name}</div>
              <div className="text-[11px] uppercase tracking-wide text-slate-500">{user.role}{user.kelas ? ` · ${user.kelas}` : ""}</div>
            </div>
            <Button variant="outline" size="sm" onClick={logout} data-testid="btn-logout">
              <LogOut className="w-4 h-4 mr-1" /> Keluar
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}

export default function Layout({ title, right, children }) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <TopBar title={title} right={right} />
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-6 py-8">{children}</main>
      <Footer />
    </div>
  );
}

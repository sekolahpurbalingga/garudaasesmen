import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useSettings } from "@/context/SettingsContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { ShieldCheck, LogIn, Lock, User } from "lucide-react";
import { Footer } from "@/components/Layout";

export default function Login() {
  const { login } = useAuth();
  const { settings } = useSettings();
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!username || !password) { toast.error("Isi username dan password"); return; }
    setLoading(true);
    try {
      const u = await login(username.trim(), password);
      toast.success(`Selamat datang, ${u.name}`);
      const routes = { admin: "/admin", guru: "/guru", pengawas: "/pengawas", siswa: "/siswa" };
      nav(routes[u.role] || "/", { replace: true });
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Login gagal");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden"
         style={{ background: "linear-gradient(135deg, #0A2540 0%, #0F172A 60%, #1e293b 100%)" }}>
      {/* Decorative angular */}
      <div className="absolute -top-40 -right-40 w-[500px] h-[500px] rounded-full opacity-20"
           style={{ background: "radial-gradient(circle, #8B1538, transparent 70%)" }} />
      <div className="absolute -bottom-40 -left-40 w-[600px] h-[600px] rounded-full opacity-10"
           style={{ background: "radial-gradient(circle, #D97706, transparent 70%)" }} />

      <div className="flex-1 flex items-center justify-center px-6 relative z-10">
        <div className="grid md:grid-cols-2 gap-10 max-w-5xl w-full items-center">
          <div className="text-white">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs uppercase tracking-wider mb-6">
              <ShieldCheck className="w-3.5 h-3.5" /> Portal Asesmen Nasional
            </div>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.05] mb-4">
              Asesmen<br/><span style={{ color: "#F59E0B" }}>Garuda</span>
            </h1>
            <p className="text-slate-300 text-base leading-relaxed max-w-md">
              Sistem ujian sekolah berbasis Literasi & Numerasi. Cepat, aman, dan terintegrasi dari
              Admin, Guru, Pengawas hingga Siswa.
            </p>
            <div className="mt-8 grid grid-cols-2 gap-3 max-w-md">
              {[
                { l: "Multi-Peran", d: "Admin / Guru / Pengawas / Siswa" },
                { l: "Anti Curang", d: "Deteksi realtime otomatis" },
                { l: "Token Aman", d: "6 digit, rotasi 60 menit" },
                { l: "Laporan PDF", d: "Dengan KOP & tanda tangan" },
              ].map((f, i) => (
                <div key={i} className="p-3 rounded-md bg-white/5 border border-white/10">
                  <div className="text-sm font-semibold text-white">{f.l}</div>
                  <div className="text-[11px] text-slate-400">{f.d}</div>
                </div>
              ))}
            </div>
          </div>

          <Card className="border-slate-200 shadow-2xl">
            <CardHeader className="pb-4">
              <div className="w-12 h-12 rounded-lg flex items-center justify-center mb-2"
                   style={{ background: settings.primary_color || "#0A2540" }}>
                <LogIn className="w-6 h-6 text-white" />
              </div>
              <CardTitle className="font-display text-2xl">Masuk ke Portal</CardTitle>
              <p className="text-sm text-slate-500">Gunakan username & password Anda</p>
            </CardHeader>
            <CardContent>
              <form onSubmit={submit} className="space-y-4">
                <div>
                  <Label htmlFor="username">Username</Label>
                  <div className="relative mt-1">
                    <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <Input id="username" data-testid="input-username" className="pl-9"
                      value={username} onChange={(e) => setUsername(e.target.value)}
                      placeholder="mis. guru1 atau siswa1" autoComplete="username" />
                  </div>
                </div>
                <div>
                  <Label htmlFor="password">Password</Label>
                  <div className="relative mt-1">
                    <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <Input id="password" data-testid="input-password" type="password" className="pl-9"
                      value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                  </div>
                </div>
                <Button type="submit" disabled={loading} data-testid="btn-login"
                  className="w-full h-11 font-semibold"
                  style={{ background: settings.primary_color || "#0A2540" }}>
                  {loading ? "Memproses..." : "Masuk Sekarang"}
                </Button>
              </form>
              <div className="mt-4 pt-4 border-t border-slate-100">
                <div className="text-[11px] text-slate-500 mb-1">Akun uji coba:</div>
                <div className="text-[11px] text-slate-600 font-mono leading-relaxed">
                  guru1 / guru123 · pengawas1 / pengawas123 · siswa1 / siswa123
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
      <Footer />
    </div>
  );
}

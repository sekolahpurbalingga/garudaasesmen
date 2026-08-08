import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useSettings } from "@/context/SettingsContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ShieldCheck, LogIn, Lock, User, Eye, EyeOff, GraduationCap, ClipboardCheck, Users } from "lucide-react";
import { Footer } from "@/components/Layout";

export default function Login() {
  const { login } = useAuth();
  const { settings } = useSettings();
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);

  const appName = settings.app_name || "Asesmen Garuda";
  const tagline = settings.hero_tagline || "Sistem Asesmen Terintegrasi";
  const headline = settings.hero_headline || "Ujian sekolah yang rapi, aman, terpercaya.";
  const subheadline = settings.hero_subheadline || "Kelola paket soal, pantau ujian secara realtime, dan terbitkan laporan resmi ber-KOP — semua dalam satu portal untuk Admin, Guru, Pengawas, dan Siswa.";
  const heroImage = settings.hero_image_url;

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

  const fmt = null;

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <div className="flex-1 grid lg:grid-cols-2">
        {/* Left visual panel */}
        <div className="hidden lg:flex flex-col justify-between p-12 relative overflow-hidden"
             style={{ background: "linear-gradient(160deg, #F8FAFC 0%, #EEF2F7 100%)" }}>
          <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full opacity-40"
               style={{ background: "radial-gradient(circle, #DBEAFE, transparent 70%)" }} />
          <div className="absolute bottom-0 -left-24 w-80 h-80 rounded-full opacity-30"
               style={{ background: "radial-gradient(circle, #FEE2E2, transparent 70%)" }} />

          <div className="relative z-10 flex items-center gap-3">
            {settings.logo_url ? (
              <img src={settings.logo_url} alt="Logo" className="w-12 h-12 object-contain rounded-lg" />
            ) : (
              <div className="w-12 h-12 rounded-lg flex items-center justify-center text-white shadow-sm"
                   style={{ background: settings.primary_color || "#0A2540" }}>
                <ShieldCheck className="w-6 h-6" />
              </div>
            )}
            <div>
              <div className="font-display font-extrabold text-lg leading-tight text-slate-900">{appName}</div>
              <div className="text-xs text-slate-500">{settings.school_name || "Portal Asesmen Sekolah"}</div>
            </div>
          </div>

          <div className="relative z-10 max-w-md">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200 text-[11px] uppercase tracking-wider text-slate-600 mb-5">
              <ShieldCheck className="w-3.5 h-3.5" style={{ color: "#8B1538" }} /> {tagline}
            </div>
            <h1 className="font-display text-4xl xl:text-5xl font-extrabold leading-[1.1] text-slate-900 mb-4">
              {headline.split(" ").length > 3 ? (
                <>{headline.split(" ").slice(0, -3).join(" ")} <span style={{ color: "#8B1538" }}>{headline.split(" ").slice(-3).join(" ")}</span></>
              ) : <span style={{ color: "#8B1538" }}>{headline}</span>}
            </h1>
            <p className="text-slate-600 leading-relaxed">{subheadline}</p>
            {heroImage && (
              <div className="mt-6 rounded-xl overflow-hidden border border-slate-200 shadow-sm">
                <img src={heroImage} alt="hero" className="w-full h-56 object-cover" />
              </div>
            )}
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-3">
            {[
              { i: <GraduationCap className="w-4 h-4" />, l: "Multi-Peran", d: "4 tingkat akses" },
              { i: <ClipboardCheck className="w-4 h-4" />, l: "Anti-Curang", d: "Deteksi otomatis" },
              { i: <Users className="w-4 h-4" />, l: "Realtime", d: "Pantau langsung" },
            ].map((f, i) => (
              <div key={i} className="p-3 rounded-lg bg-white border border-slate-200 shadow-sm">
                <div className="w-8 h-8 rounded-md flex items-center justify-center mb-2 text-white"
                     style={{ background: settings.primary_color || "#0A2540" }}>{f.i}</div>
                <div className="text-sm font-semibold text-slate-900">{f.l}</div>
                <div className="text-[11px] text-slate-500">{f.d}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right form panel */}
        <div className="flex items-center justify-center p-6 sm:p-12">
          <div className="w-full max-w-md">
            <div className="lg:hidden flex items-center gap-3 mb-8">
              <div className="w-11 h-11 rounded-lg flex items-center justify-center text-white shadow-sm"
                   style={{ background: settings.primary_color || "#0A2540" }}>
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display font-bold text-slate-900">{appName}</div>
                <div className="text-xs text-slate-500">{settings.school_name || "Portal Asesmen"}</div>
              </div>
            </div>

            <div className="mb-8">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-100 text-[11px] font-medium text-slate-600 mb-3">
                <LogIn className="w-3 h-3" /> Masuk Portal
              </div>
              <h2 className="font-display text-3xl font-bold text-slate-900 mb-1">Selamat datang kembali</h2>
              <p className="text-sm text-slate-500">Gunakan username dan password yang diberikan admin sekolah.</p>
            </div>

            <form onSubmit={submit} className="space-y-5">
              <div>
                <Label htmlFor="username" className="text-slate-700 font-medium">Username</Label>
                <div className="relative mt-1.5">
                  <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input id="username" data-testid="input-username"
                    className="pl-10 h-11 bg-white border-slate-300 focus:border-slate-900"
                    value={username} onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username" placeholder="username Anda" />
                </div>
              </div>
              <div>
                <Label htmlFor="password" className="text-slate-700 font-medium">Password</Label>
                <div className="relative mt-1.5">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input id="password" data-testid="input-password"
                    type={showPwd ? "text" : "password"}
                    className="pl-10 pr-11 h-11 bg-white border-slate-300 focus:border-slate-900"
                    value={password} onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password" placeholder="••••••••" />
                  <button type="button" onClick={() => setShowPwd((s) => !s)} data-testid="btn-toggle-password"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors"
                    aria-label={showPwd ? "Sembunyikan password" : "Tampilkan password"}>
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" disabled={loading} data-testid="btn-login"
                className="w-full h-11 font-semibold text-white shadow-sm transition-colors"
                style={{ background: settings.primary_color || "#0A2540" }}>
                {loading ? "Memproses..." : "Masuk Sekarang"}
              </Button>
            </form>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}

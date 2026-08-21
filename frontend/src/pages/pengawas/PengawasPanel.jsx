import React, { useEffect, useState, useRef } from "react";
import Layout from "@/components/Layout";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { AlertTriangle, RefreshCw, Eye, Shield, KeyRound, Users, PlayCircle, CheckCircle2, ClipboardX, PauseCircle, Play, Trash2 } from "lucide-react";

export default function PengawasPanel() {
  const [pkgs, setPkgs] = useState([]);
  const [pkgId, setPkgId] = useState("");
  const [sessions, setSessions] = useState([]);
  const [stats, setStats] = useState({});
  const [violations, setViolations] = useState([]);
  const [token, setToken] = useState("");
  const timerRef = useRef();

  useEffect(() => { (async () => setPkgs((await api.get("/packages")).data))(); }, []);

  const loadAll = async () => {
    if (!pkgId) return;
    const [act, st, vl] = await Promise.all([
      api.get(`/pengawas/activity?package_id=${pkgId}`),
      api.get(`/pengawas/stats?package_id=${pkgId}`),
      api.get(`/pengawas/violations?package_id=${pkgId}`),
    ]);
    // detect new violation notifications
    setViolations((prev) => {
      if (vl.data.length > prev.length && prev.length > 0) {
        const newest = vl.data[0];
        toast.error(`Kecurangan: ${newest.user_name} — ${newest.kind}`, { duration: 6000 });
      }
      return vl.data;
    });
    setSessions(act.data); setStats(st.data);
    try { const t = await api.get(`/packages/${pkgId}/token`); setToken(t.data.token); } catch {}
  };

  useEffect(() => {
    if (!pkgId) return;
    loadAll();
    timerRef.current = setInterval(loadAll, 5000);
    return () => clearInterval(timerRef.current);
    // eslint-disable-next-line
  }, [pkgId]);

  const clearAll = async () => {
    const fd = new FormData(); fd.append("package_id", pkgId);
    await api.post("/pengawas/clear-violations", fd);
    toast.success("Notifikasi kecurangan dibersihkan"); loadAll();
  };

  const pauseSession = async (sid, name) => {
    try { await api.post(`/pengawas/session/${sid}/pause`); toast.success(`Ujian ${name} dihentikan sementara`); loadAll(); }
    catch { toast.error("Gagal menghentikan"); }
  };
  const resumeSession = async (sid, name) => {
    try { await api.post(`/pengawas/session/${sid}/resume`); toast.success(`Ujian ${name} dilanjutkan`); loadAll(); }
    catch { toast.error("Gagal melanjutkan"); }
  };
  const deleteSession = async (sid, name) => {
    if (!window.confirm(`Hapus sesi ujian ${name}? Semua jawaban akan hilang dan siswa harus mulai dari awal.`)) return;
    try { await api.delete(`/pengawas/session/${sid}`); toast.success(`Sesi ${name} dihapus`); loadAll(); }
    catch { toast.error("Gagal menghapus"); }
  };

  const kindLabel = { tab_switch: "Berpindah Tab", blur: "Keluar Fokus", copy: "Menyalin", paste: "Menempel", right_click: "Klik Kanan", fullscreen_exit: "Keluar Fullscreen" };

  const statCards = [
    { label: "Siswa Dalam Kelas", value: stats.total_kelas || 0, icon: <Users className="w-4 h-4" />, color: "text-slate-900", bg: "bg-slate-100" },
    { label: "Sedang Mengerjakan", value: stats.mengerjakan || 0, icon: <PlayCircle className="w-4 h-4" />, color: "text-blue-700", bg: "bg-blue-100" },
    { label: "Sudah Selesai", value: stats.selesai || 0, icon: <CheckCircle2 className="w-4 h-4" />, color: "text-emerald-700", bg: "bg-emerald-100" },
    { label: "Notifikasi Kecurangan", value: stats.total_kecurangan || 0, icon: <AlertTriangle className="w-4 h-4" />, color: "text-red-700", bg: "bg-red-100" },
  ];

  return (
    <Layout title="Panel Pengawas Kelas">
      {/* Selector + Token */}
      <div className="grid md:grid-cols-2 gap-4 mb-6">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wide text-slate-500 flex items-center gap-2"><Shield className="w-3.5 h-3.5" /> Paket Diawasi</CardTitle></CardHeader>
          <CardContent>
            <Select value={pkgId} onValueChange={setPkgId}>
              <SelectTrigger data-testid="select-package"><SelectValue placeholder="Pilih paket aktif untuk diawasi" /></SelectTrigger>
              <SelectContent>
                {pkgs.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} — Kelas {p.kelas}</SelectItem>)}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wide text-slate-500 flex items-center gap-2"><KeyRound className="w-3.5 h-3.5" /> Token Aktif <span className="text-[10px] text-slate-400">(rotasi 60 menit)</span></CardTitle></CardHeader>
          <CardContent><div className="font-mono text-4xl font-bold tracking-widest" data-testid="token-display">{token || "------"}</div></CardContent>
        </Card>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {statCards.map((s, i) => (
          <Card key={i}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${s.bg} ${s.color}`}>{s.icon}</div>
              <div>
                <div className="text-[11px] uppercase tracking-wide text-slate-500">{s.label}</div>
                <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Activity + violations feed */}
      <div className="grid lg:grid-cols-[1fr_360px] gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2"><Eye className="w-4 h-4" /> Aktivitas Siswa Realtime</CardTitle>
            <Button size="sm" variant="outline" onClick={loadAll} data-testid="btn-refresh"><RefreshCw className="w-4 h-4 mr-1" /> Refresh</Button>
          </CardHeader>
          <CardContent>
            {!pkgId && <p className="text-slate-500 text-sm text-center py-10">Pilih paket untuk mulai memantau</p>}
            {pkgId && sessions.length === 0 && <p className="text-slate-500 text-sm text-center py-10">Belum ada siswa yang memulai</p>}
            <div className="space-y-2">
              {sessions.map((s) => {
                const pct = (s.answered_count / Math.max(1, s.total_questions)) * 100;
                const hasViol = s.violations?.length > 0;
                return (
                  <div key={s.id}
                       className={`p-3 rounded-md border flex items-center gap-4 ${hasViol ? "border-red-400 bg-red-50/60" : "border-slate-200 bg-white"}`}>
                    <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm"
                         style={{ background: hasViol ? "#DC2626" : "#0A2540" }}>
                      {s.user_name?.split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase()}
                    </div>
                    <div className="w-52 shrink-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">{s.user_name}</div>
                      <div className="text-[11px] text-slate-500">{s.kelas}</div>
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1">
                        <span>Progress: {s.answered_count} / {s.total_questions}</span>
                        <span className="font-medium">{pct.toFixed(0)}%</span>
                      </div>
                      <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full transition-all" style={{ width: `${pct}%`, background: pct === 100 ? "#059669" : "#0A2540" }} />
                      </div>
                    </div>
                    <div className="w-28 flex justify-end">
                      {s.submitted ? <Badge className="bg-emerald-600">Selesai</Badge> :
                        s.paused ? <Badge className="bg-amber-500 animate-pulse">Dijeda</Badge> :
                                    <Badge variant="secondary" className="animate-pulse">Mengerjakan</Badge>}
                    </div>
                    <div className="w-14 flex justify-end">
                      {hasViol && <Badge variant="destructive" className="text-[10px]">{s.violations.length}</Badge>}
                    </div>
                    {!s.submitted && (
                      <div className="flex items-center gap-1 shrink-0">
                        {s.paused ? (
                          <Button size="sm" variant="outline" className="h-8 w-8 p-0" title="Lanjutkan"
                            onClick={() => resumeSession(s.id, s.user_name)} data-testid={`btn-resume-${s.id}`}>
                            <Play className="w-4 h-4 text-emerald-700" />
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" className="h-8 w-8 p-0" title="Hentikan sementara"
                            onClick={() => pauseSession(s.id, s.user_name)} data-testid={`btn-pause-${s.id}`}>
                            <PauseCircle className="w-4 h-4 text-amber-600" />
                          </Button>
                        )}
                        <Button size="sm" variant="outline" className="h-8 w-8 p-0" title="Hapus sesi"
                          onClick={() => deleteSession(s.id, s.user_name)} data-testid={`btn-delete-${s.id}`}>
                          <Trash2 className="w-4 h-4 text-red-600" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Right sidebar: violations feed */}
        <Card className="self-start sticky top-24">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base flex items-center gap-2 text-red-700">
              <AlertTriangle className="w-4 h-4" /> Notifikasi Kecurangan
            </CardTitle>
            <Button size="sm" variant="outline" onClick={clearAll} data-testid="btn-clear-violations">
              <ClipboardX className="w-3.5 h-3.5 mr-1" /> Bersihkan
            </Button>
          </CardHeader>
          <CardContent className="p-3 max-h-[600px] overflow-y-auto space-y-2">
            {violations.length === 0 ? (
              <div className="text-center py-8 text-sm text-slate-500">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-500" />
                Tidak ada pelanggaran
              </div>
            ) : violations.map((v, i) => (
              <div key={i} className={`p-3 rounded-md border border-red-200 bg-red-50 ${i === 0 ? "animate-pulse" : ""}`}>
                <div className="flex items-center gap-2 mb-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <div className="font-semibold text-sm text-red-900 flex-1 truncate">{v.user_name}</div>
                  <span className="text-[10px] text-red-700">{v.kelas}</span>
                </div>
                <div className="text-xs text-red-800 font-medium">{kindLabel[v.kind] || v.kind}</div>
                <div className="text-[10px] text-slate-500 mt-0.5">{new Date(v.at).toLocaleTimeString("id-ID")}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}

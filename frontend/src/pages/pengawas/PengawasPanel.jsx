import React, { useEffect, useState, useRef } from "react";
import Layout from "@/components/Layout";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { AlertTriangle, RefreshCw, Eye, Shield, KeyRound } from "lucide-react";

export default function PengawasPanel() {
  const [pkgs, setPkgs] = useState([]);
  const [pkgId, setPkgId] = useState("");
  const [sessions, setSessions] = useState([]);
  const [token, setToken] = useState("");
  const timerRef = useRef();

  useEffect(() => { (async () => setPkgs((await api.get("/packages")).data))(); }, []);

  const loadActivity = async () => {
    if (!pkgId) return;
    const r = await api.get(`/pengawas/activity?package_id=${pkgId}`);
    // Detect new violations
    setSessions((prev) => {
      r.data.forEach((s) => {
        const oldS = prev.find((x) => x.id === s.id);
        const oldCount = oldS?.violations?.length || 0;
        const newCount = s.violations?.length || 0;
        if (newCount > oldCount) {
          toast.error(`Kecurangan: ${s.user_name} (${newCount - oldCount} pelanggaran baru)`, { duration: 6000 });
        }
      });
      return r.data;
    });
    try { const t = await api.get(`/packages/${pkgId}/token`); setToken(t.data.token); } catch {}
  };

  useEffect(() => {
    if (!pkgId) return;
    loadActivity();
    timerRef.current = setInterval(loadActivity, 5000);
    return () => clearInterval(timerRef.current);
    // eslint-disable-next-line
  }, [pkgId]);

  const clearAll = async () => {
    const fd = new FormData(); fd.append("package_id", pkgId);
    await api.post("/pengawas/clear-violations", fd);
    toast.success("Notifikasi kecurangan dibersihkan"); loadActivity();
  };

  const totalViol = sessions.reduce((a, s) => a + (s.violations?.length || 0), 0);

  return (
    <Layout title="Panel Pengawas Kelas">
      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wide text-slate-500 flex items-center gap-2"><Shield className="w-3.5 h-3.5" /> Paket Diawasi</CardTitle></CardHeader>
          <CardContent>
            <Select value={pkgId} onValueChange={setPkgId}>
              <SelectTrigger data-testid="select-package"><SelectValue placeholder="Pilih paket aktif" /></SelectTrigger>
              <SelectContent>
                {pkgs.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} — {p.kelas}</SelectItem>)}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wide text-slate-500 flex items-center gap-2"><KeyRound className="w-3.5 h-3.5" /> Token Aktif</CardTitle></CardHeader>
          <CardContent><div className="font-mono text-3xl font-bold tracking-widest" data-testid="token-display">{token || "------"}</div><div className="text-[11px] text-slate-500">Berganti setiap 60 menit</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wide text-slate-500 flex items-center gap-2"><AlertTriangle className="w-3.5 h-3.5" /> Total Pelanggaran</CardTitle></CardHeader>
          <CardContent className="flex items-center justify-between">
            <div className={`text-3xl font-bold ${totalViol > 0 ? "text-red-600" : "text-slate-800"}`}>{totalViol}</div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={loadActivity} data-testid="btn-refresh"><RefreshCw className="w-4 h-4 mr-1" /> Refresh</Button>
              <Button size="sm" variant="destructive" onClick={clearAll} data-testid="btn-clear-violations">Bersihkan</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Eye className="w-4 h-4" /> Aktivitas Siswa Realtime</CardTitle></CardHeader>
        <CardContent>
          {!pkgId && <p className="text-slate-500 text-sm text-center py-10">Pilih paket untuk mulai memantau</p>}
          {pkgId && sessions.length === 0 && <p className="text-slate-500 text-sm text-center py-10">Belum ada siswa yang memulai</p>}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {sessions.map((s) => (
              <div key={s.id} className={`p-4 rounded-md border ${s.violations?.length ? "border-red-500 animate-pulse bg-red-50" : "border-slate-200 bg-white"}`}>
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <div className="font-semibold text-sm">{s.user_name}</div>
                    <div className="text-xs text-slate-500">{s.kelas}</div>
                  </div>
                  {s.submitted ? <Badge>Selesai</Badge> : <Badge variant="secondary" className="animate-pulse">Mengerjakan</Badge>}
                </div>
                <div className="text-xs text-slate-600 mb-1">Progress: {s.answered_count} / {s.total_questions}</div>
                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-600 transition-all" style={{ width: `${(s.answered_count / Math.max(1, s.total_questions)) * 100}%` }} />
                </div>
                {s.violations?.length > 0 && (
                  <div className="mt-3 text-xs text-red-700 font-medium flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> {s.violations.length} kecurangan terdeteksi
                  </div>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </Layout>
  );
}

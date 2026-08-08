import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "@/components/Layout";
import { api, API } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { PlayCircle, FileDown, Clock, BookOpen, Trophy, CheckCircle2, Megaphone, CalendarClock, Timer } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

function useCountdown(target) {
  const [t, setT] = useState(() => Math.max(0, new Date(target).getTime() - Date.now()));
  useEffect(() => {
    if (!target) return;
    const iv = setInterval(() => setT(Math.max(0, new Date(target).getTime() - Date.now())), 1000);
    return () => clearInterval(iv);
  }, [target]);
  const d = Math.floor(t / 86400000);
  const h = Math.floor((t % 86400000) / 3600000);
  const m = Math.floor((t % 3600000) / 60000);
  const s = Math.floor((t % 60000) / 1000);
  return { d, h, m, s, done: t === 0 };
}

function CountdownCard({ pkg }) {
  const { d, h, m, s, done } = useCountdown(pkg.jadwal_mulai);
  return (
    <div className="p-4 rounded-md border-2 border-dashed" style={{ borderColor: "#F59E0B", background: "linear-gradient(135deg, #FFFBEB, #FEF3C7)" }}>
      <div className="flex items-center gap-2 mb-2">
        <CalendarClock className="w-4 h-4" style={{ color: "#8B1538" }} />
        <div className="font-semibold text-slate-900 text-sm">{pkg.name}</div>
        <Badge variant="outline" className="text-[10px]">{pkg.kelas}</Badge>
      </div>
      <div className="text-xs text-slate-600 mb-2">
        {pkg.mata_pelajaran} · {pkg.durasi_menit} menit ·
        Mulai <span className="font-medium text-slate-800">{new Date(pkg.jadwal_mulai).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
      </div>
      {done ? (
        <div className="text-sm font-semibold text-emerald-700 flex items-center gap-1"><PlayCircle className="w-4 h-4" /> Sudah waktunya! Silakan mulai kerjakan</div>
      ) : (
        <div className="flex items-center gap-2">
          <Timer className="w-4 h-4" style={{ color: "#8B1538" }} />
          {[{v: d, l: "Hari"}, {v: h, l: "Jam"}, {v: m, l: "Menit"}, {v: s, l: "Detik"}].map((x, i) => (
            <div key={i} className="px-2.5 py-1 rounded bg-white border border-amber-300 min-w-[54px] text-center">
              <div className="font-mono text-lg font-bold" style={{ color: "#8B1538" }}>{String(x.v).padStart(2, "0")}</div>
              <div className="text-[9px] uppercase tracking-wide text-slate-500">{x.l}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SiswaPanel() {
  const [pkgs, setPkgs] = useState([]);
  const [mySessions, setMySessions] = useState([]);
  const [starting, setStarting] = useState(null);
  const [token, setToken] = useState("");
  const nav = useNavigate();
  const { user } = useAuth();

  const load = async () => {
    const [a, b] = await Promise.all([api.get("/packages"), api.get("/siswa/my-sessions")]);
    setPkgs(a.data); setMySessions(b.data);
  };
  useEffect(() => { load(); }, []);

  const sessionFor = (pid) => mySessions.find((s) => s.package_id === pid);

  const startExam = async () => {
    if (!starting) return;
    const existing = sessionFor(starting.id);
    if (existing?.submitted) { toast.info("Anda sudah menyelesaikan paket ini"); setStarting(null); return; }
    try {
      const fd = new FormData(); fd.append("token", token);
      const r = await api.post(`/exam/${starting.id}/start`, fd);
      nav(`/siswa/exam/${r.data.id}`);
    } catch (e) { toast.error(e?.response?.data?.detail || "Gagal"); }
  };

  const done = mySessions.filter((s) => s.submitted);
  const best = done.length ? Math.max(...done.map((s) => s.nilai_akhir || 0)) : 0;

  const announcePkgs = pkgs.filter((p) => !sessionFor(p.id)?.submitted);

  // Upcoming packages (jadwal_mulai in the future, within 48 hours)
  const now = Date.now();
  const upcoming = pkgs.filter((p) => {
    if (!p.jadwal_mulai) return false;
    const t = new Date(p.jadwal_mulai).getTime();
    return t > now && t - now < 48 * 3600 * 1000 && !sessionFor(p.id)?.submitted;
  });

  const downloadBtn = done.length > 0 ? (
    <a href={`${API}/reports/siswa-lengkap`} target="_blank" rel="noreferrer" data-testid="btn-download-lengkap">
      <Button variant="outline" style={{ borderColor: "#8B1538", color: "#8B1538" }}>
        <FileDown className="w-4 h-4 mr-1.5" /> Unduh Laporan PDF
      </Button>
    </a>
  ) : null;

  // Compute totals for Riwayat table
  const totalAkhir = done.reduce((a, s) => a + (s.nilai_akhir || 0), 0);
  const rataAkhir = done.length ? totalAkhir / done.length : 0;

  return (
    <Layout title={`Beranda ${user?.name?.split(" ")[0] || "Siswa"}`} right={downloadBtn}>
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-lg flex items-center justify-center bg-slate-100 text-slate-900"><BookOpen className="w-5 h-5" /></div>
          <div><div className="text-[11px] uppercase tracking-wide text-slate-500">Paket Tersedia</div><div className="text-2xl font-bold">{pkgs.length}</div></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-lg flex items-center justify-center bg-emerald-100 text-emerald-700"><CheckCircle2 className="w-5 h-5" /></div>
          <div><div className="text-[11px] uppercase tracking-wide text-slate-500">Sudah Dikerjakan</div><div className="text-2xl font-bold text-emerald-700">{done.length}</div></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-lg flex items-center justify-center" style={{ background: "#FEF3C7", color: "#8B1538" }}><Trophy className="w-5 h-5" /></div>
          <div><div className="text-[11px] uppercase tracking-wide text-slate-500">Nilai Terbaik</div><div className="text-2xl font-bold" style={{ color: "#8B1538" }}>{best.toFixed(1)}</div></div>
        </CardContent></Card>
      </div>

      {/* H-1 Countdown Banner */}
      {upcoming.length > 0 && (
        <Card className="mb-6" style={{ borderColor: "#F59E0B", borderWidth: 2 }}>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarClock className="w-5 h-5" style={{ color: "#F59E0B" }} />
              Paket Akan Datang — Countdown H-1
              <Badge className="bg-amber-500 text-white text-[10px]">{upcoming.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid md:grid-cols-2 gap-3" data-testid="countdown-list">
            {upcoming.map((p) => <CountdownCard key={p.id} pkg={p} />)}
          </CardContent>
        </Card>
      )}

      {/* Announcements — only paket yang belum dikerjakan */}
      {announcePkgs.length > 0 && (
        <Card className="mb-6 border-l-4" style={{ borderLeftColor: "#8B1538" }}>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Megaphone className="w-4 h-4" style={{ color: "#8B1538" }} />
              Pengumuman Paket Aktif ({announcePkgs.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="grid md:grid-cols-2 gap-2">
              {announcePkgs.map((p) => (
                <div key={p.id} className="p-3 rounded-md bg-slate-50 border border-slate-200 text-sm flex items-start gap-3">
                  <div className="w-8 h-8 rounded-md flex items-center justify-center text-white shrink-0" style={{ background: "#8B1538" }}>
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{p.name}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap mt-0.5">
                      <span>{p.mata_pelajaran}</span>
                      <Badge variant="outline" className="text-[10px]">{p.kelas}</Badge>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {p.durasi_menit} menit</span>
                    </div>
                    {(p.jadwal_mulai || p.jadwal_selesai) && (
                      <div className="text-[11px] text-slate-500 mt-1">
                        {p.jadwal_mulai && <>Mulai: <span className="font-medium">{new Date(p.jadwal_mulai).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></>}
                        {p.jadwal_selesai && <> · Selesai: <span className="font-medium">{new Date(p.jadwal_selesai).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></>}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Available packages */}
      <h2 className="font-display text-lg font-bold mb-3 flex items-center gap-2 text-slate-800"><BookOpen className="w-5 h-5" /> Paket Asesmen Tersedia</h2>
      {pkgs.length === 0 && <Card><CardContent className="py-10 text-center text-slate-500">Belum ada paket aktif untuk kelas Anda</CardContent></Card>}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        {pkgs.map((p) => {
          const s = sessionFor(p.id);
          const submitted = s?.submitted;
          return (
            <Card key={p.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <Badge variant="outline">{p.kelas}</Badge>
                  <div className="text-xs text-slate-500 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {p.durasi_menit} menit</div>
                </div>
                <CardTitle className="text-base mt-2">{p.name}</CardTitle>
                <p className="text-sm text-slate-500">{p.mata_pelajaran}</p>
              </CardHeader>
              <CardContent>
                {submitted ? (
                  <div className="grid grid-cols-3 gap-1 text-center">
                    <div className="p-2 rounded bg-slate-50"><div className="text-[10px] text-slate-500 uppercase">Lit</div><div className="text-sm font-bold">{(s.nilai_literasi || 0).toFixed(1)}</div></div>
                    <div className="p-2 rounded bg-slate-50"><div className="text-[10px] text-slate-500 uppercase">Num</div><div className="text-sm font-bold">{(s.nilai_numerasi || 0).toFixed(1)}</div></div>
                    <div className="p-2 rounded" style={{ background: "#FEF3C7" }}><div className="text-[10px] uppercase" style={{ color: "#8B1538" }}>Akhir</div><div className="text-sm font-bold" style={{ color: "#8B1538" }}>{(s.nilai_akhir || 0).toFixed(1)}</div></div>
                  </div>
                ) : (
                  <Button className="w-full" onClick={() => { setStarting(p); setToken(""); }} data-testid={`btn-start-${p.id}`}>
                    <PlayCircle className="w-4 h-4 mr-1" /> Mulai Kerjakan
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Riwayat nilai — matches PDF format */}
      {done.length > 0 && (
        <>
          <h2 className="font-display text-lg font-bold mb-3 flex items-center gap-2 text-slate-800"><Trophy className="w-5 h-5" style={{ color: "#8B1538" }} /> Riwayat Nilai Saya</h2>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">No</TableHead>
                    <TableHead>Mata Pelajaran</TableHead>
                    <TableHead className="text-center">Nilai Literasi</TableHead>
                    <TableHead className="text-center">Nilai Numerasi</TableHead>
                    <TableHead className="text-center">Nilai Akhir</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {done.map((s, i) => (
                    <TableRow key={s.id}>
                      <TableCell>{i + 1}</TableCell>
                      <TableCell className="font-medium">{s.mata_pelajaran || s.package_name || "-"}</TableCell>
                      <TableCell className="text-center">{(s.nilai_literasi || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-center">{(s.nilai_numerasi || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-center font-bold" style={{ color: "#8B1538" }}>{(s.nilai_akhir || 0).toFixed(2)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-slate-50 font-semibold">
                    <TableCell colSpan={4} className="text-right">Jumlah Nilai</TableCell>
                    <TableCell className="text-center">{totalAkhir.toFixed(2)}</TableCell>
                  </TableRow>
                  <TableRow className="bg-slate-50 font-bold">
                    <TableCell colSpan={4} className="text-right">Rata-rata</TableCell>
                    <TableCell className="text-center" style={{ color: "#8B1538" }}>{rataAkhir.toFixed(2)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}

      <Dialog open={!!starting} onOpenChange={(o)=>{if(!o) setStarting(null);}}>
        <DialogContent>
          <DialogHeader><DialogTitle>Masukkan Token</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-500">Token 6 digit diberikan oleh pengawas kelas.</p>
          <div className="space-y-2">
            <Label>Token</Label>
            <Input data-testid="input-token" value={token} onChange={(e)=>setToken(e.target.value)} maxLength={6} className="text-center font-mono text-2xl tracking-widest h-14" />
          </div>
          <Button onClick={startExam} data-testid="btn-confirm-start">Mulai Sekarang</Button>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}

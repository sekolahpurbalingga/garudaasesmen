import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Layout from "@/components/Layout";
import { api, API } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { PlayCircle, FileDown, Clock, BookOpen } from "lucide-react";

export default function SiswaPanel() {
  const [pkgs, setPkgs] = useState([]);
  const [mySessions, setMySessions] = useState([]);
  const [starting, setStarting] = useState(null);
  const [token, setToken] = useState("");
  const nav = useNavigate();

  const load = async () => {
    const r = await api.get("/packages"); setPkgs(r.data);
  };
  useEffect(() => { load(); }, []);

  const startExam = async () => {
    if (!starting) return;
    try {
      const fd = new FormData(); fd.append("token", token);
      const r = await api.post(`/exam/${starting.id}/start`, fd);
      nav(`/siswa/exam/${r.data.id}`);
    } catch (e) { toast.error(e?.response?.data?.detail || "Gagal"); }
  };

  return (
    <Layout title="Beranda Siswa">
      <div className="grid gap-4">
        <div>
          <h2 className="font-display text-xl font-bold mb-3 flex items-center gap-2"><BookOpen className="w-5 h-5" /> Paket Asesmen Tersedia</h2>
          {pkgs.length === 0 && <Card><CardContent className="py-10 text-center text-slate-500">Belum ada paket aktif untuk kelas Anda</CardContent></Card>}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pkgs.map((p) => (
              <Card key={p.id} className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <Badge>{p.kelas}</Badge>
                    <div className="text-xs text-slate-500 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {p.durasi_menit} menit</div>
                  </div>
                  <CardTitle className="text-base mt-2">{p.name}</CardTitle>
                  <p className="text-sm text-slate-500">{p.mata_pelajaran}</p>
                </CardHeader>
                <CardContent>
                  <Button className="w-full" onClick={() => { setStarting(p); setToken(""); }} data-testid={`btn-start-${p.id}`}>
                    <PlayCircle className="w-4 h-4 mr-1" /> Mulai Kerjakan
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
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

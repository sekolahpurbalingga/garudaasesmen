import React, { useEffect, useState } from "react";
import Layout from "@/components/Layout";
import { api, API } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Package, FileText, ClipboardList, Plus, Upload, Download, Trash2, Edit, Copy, FileSpreadsheet, AlertTriangle, BarChart3, ImagePlus, Clock3, Send, Sparkles, CheckCircle2 } from "lucide-react";
import ImageUpload from "@/components/ImageUpload";

export default function GuruPanel() {
  return (
    <Layout title="Panel Guru">
      <Tabs defaultValue="packages" className="w-full">
        <TabsList className="mb-6">
          <TabsTrigger value="packages" data-testid="tab-guru-packages"><Package className="w-4 h-4 mr-2" /> Paket Soal</TabsTrigger>
          <TabsTrigger value="answers" data-testid="tab-guru-answers"><ClipboardList className="w-4 h-4 mr-2" /> Nilai & Jawaban</TabsTrigger>
          <TabsTrigger value="analytics" data-testid="tab-guru-analytics"><BarChart3 className="w-4 h-4 mr-2" /> Analisis Butir Soal</TabsTrigger>
          <TabsTrigger value="cheating" data-testid="tab-guru-cheating"><AlertTriangle className="w-4 h-4 mr-2" /> Laporan Kecurangan</TabsTrigger>
        </TabsList>
        <TabsContent value="packages"><PackagesTabView /></TabsContent>
        <TabsContent value="answers"><AnswersTabView /></TabsContent>
        <TabsContent value="analytics"><AnalyticsTabView /></TabsContent>
        <TabsContent value="cheating"><CheatingTabView /></TabsContent>
      </Tabs>
    </Layout>
  );
}

// ============ Paket Soal ============
function PackagesTabView() {
  const [pkgs, setPkgs] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const selected = pkgs.find((p) => p.id === selectedId) || null;
  const [creating, setCreating] = useState(false);
  const [mapelList, setMapelList] = useState([]);
  const [guruList, setGuruList] = useState([]);
  const [sendingPid, setSendingPid] = useState("");
  const [sendTarget, setSendTarget] = useState("");
  const emptyForm = { name: "", mata_pelajaran: "", kelas: "", durasi_menit: 60, persen_literasi: 50, persen_numerasi: 50, status: "nonaktif" };
  const [form, setForm] = useState(emptyForm);

  const loadPkgs = async () => setPkgs((await api.get("/packages")).data);
  useEffect(() => { (async () => {
    loadPkgs();
    try { setMapelList((await api.get("/mata-pelajaran")).data); } catch {}
    try { setGuruList((await api.get("/guru/list")).data); } catch {}
  })(); }, []);

  const createPkg = async (e) => {
    e.preventDefault();
    try {
      const r = await api.post("/packages", form);
      toast.success("Paket dibuat"); setCreating(false); setForm(emptyForm);
      await loadPkgs(); setSelectedId(r.data.id);
    } catch { toast.error("Gagal membuat"); }
  };
  const setStatus = async (id, status) => {
    const fd = new FormData(); fd.append("status", status);
    await api.patch(`/packages/${id}/status`, fd); await loadPkgs();
  };
  const delPkg = async (id) => { if (!window.confirm("Hapus paket & semua soalnya?")) return; await api.delete(`/packages/${id}`); await loadPkgs(); if (selectedId === id) setSelectedId(""); };
  const duplicate = async (id) => {
    const kelas = window.prompt("Duplikat untuk kelas apa?", "7A"); if (!kelas) return;
    const fd = new FormData(); fd.append("kelas", kelas);
    await api.post(`/packages/${id}/duplicate`, fd); toast.success("Terduplikat"); loadPkgs();
  };
  const renamePkg = async (id, currentName) => {
    const nm = window.prompt("Nama paket baru:", currentName || "");
    if (!nm || !nm.trim()) return;
    const fd = new FormData(); fd.append("name", nm.trim());
    try { await api.patch(`/packages/${id}/rename`, fd); toast.success("Nama paket diperbarui"); await loadPkgs(); }
    catch (e) { toast.error(e?.response?.data?.detail || "Gagal rename"); }
  };
  const openSend = (pid) => { setSendingPid(pid); setSendTarget(""); };
  const sendPkg = async () => {
    if (!sendTarget) { toast.error("Pilih guru tujuan"); return; }
    const fd = new FormData(); fd.append("target_guru_id", sendTarget);
    try { const r = await api.post(`/packages/${sendingPid}/transfer`, fd); toast.success(`Paket dikirim ke ${r.data.target}`); setSendingPid(""); loadPkgs(); }
    catch (e) { toast.error(e?.response?.data?.detail || "Gagal kirim"); }
  };

  if (selected) {
    return (
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={() => setSelectedId("")} data-testid="btn-back-packages">← Kembali ke daftar paket</Button>
        <PackageDetail pkg={selected}
          onDelete={() => delPkg(selected.id)}
          onStatus={(s)=>setStatus(selected.id, s)}
          onDuplicate={()=>duplicate(selected.id)}
          onRename={() => renamePkg(selected.id, selected.name)} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-800">Daftar Paket Soal ({pkgs.length})</h2>
          <p className="text-xs text-slate-500">Klik kartu untuk mengelola soal di dalam paket</p>
        </div>
        <Dialog open={creating} onOpenChange={setCreating}>
          <DialogTrigger asChild><Button size="sm" data-testid="btn-create-package"><Plus className="w-4 h-4 mr-1" /> Buat Paket Baru</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Buat Paket Soal</DialogTitle></DialogHeader>
            <form onSubmit={createPkg} className="space-y-3">
              <div><Label>Nama Paket</Label><Input data-testid="input-pkg-name" value={form.name} onChange={(e)=>setForm({...form, name: e.target.value})} required /></div>
              <div><Label>Mata Pelajaran</Label>
                {mapelList.length > 0 ? (
                  <Select value={form.mata_pelajaran} onValueChange={(v)=>setForm({...form, mata_pelajaran: v})}>
                    <SelectTrigger data-testid="select-mapel"><SelectValue placeholder="Pilih mata pelajaran" /></SelectTrigger>
                    <SelectContent>
                      {mapelList.map((m) => <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input value={form.mata_pelajaran} onChange={(e)=>setForm({...form, mata_pelajaran: e.target.value})} placeholder="Belum ada mata pelajaran di admin, ketik manual" required />
                )}
              </div>
              <div><Label>Kelas</Label><Input value={form.kelas} onChange={(e)=>setForm({...form, kelas: e.target.value})} placeholder="7A" required /></div>
              <div className="grid grid-cols-3 gap-2">
                <div><Label>Durasi (menit)</Label><Input type="number" value={form.durasi_menit} onChange={(e)=>setForm({...form, durasi_menit: parseInt(e.target.value)||60})} /></div>
                <div><Label>% Literasi</Label><Input type="number" value={form.persen_literasi} onChange={(e)=>setForm({...form, persen_literasi: parseFloat(e.target.value)||0})} /></div>
                <div><Label>% Numerasi</Label><Input type="number" value={form.persen_numerasi} onChange={(e)=>setForm({...form, persen_numerasi: parseFloat(e.target.value)||0})} /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><Label>Jadwal Mulai</Label><Input type="datetime-local" value={form.jadwal_mulai || ""} onChange={(e)=>setForm({...form, jadwal_mulai: e.target.value})} /></div>
                <div><Label>Jadwal Selesai</Label><Input type="datetime-local" value={form.jadwal_selesai || ""} onChange={(e)=>setForm({...form, jadwal_selesai: e.target.value})} /></div>
              </div>
              <Button type="submit" className="w-full" data-testid="btn-save-package">Simpan</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {pkgs.length === 0 ? (
        <Card><CardContent className="py-16 text-center text-slate-500">Belum ada paket soal. Klik "Buat Paket Baru" untuk mulai.</CardContent></Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" data-testid="pkg-card-grid">
          {pkgs.map((p) => (
            <div key={p.id} className="group relative rounded-lg border-2 border-slate-200 hover:border-slate-900 hover:shadow-lg transition-all cursor-pointer bg-white overflow-hidden"
                 onClick={() => setSelectedId(p.id)} data-testid={`pkg-card-${p.id}`}>
              <div className="h-1.5" style={{ background: p.status === "aktif" ? "#059669" : "#94A3B8" }} />
              <div className="p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="w-10 h-10 rounded-md flex items-center justify-center text-white shrink-0" style={{ background: "#0A2540" }}>
                    <Package className="w-5 h-5" />
                  </div>
                  <div className="flex gap-1">
                    <Badge variant={p.status === "aktif" ? "default" : "secondary"} className="text-[10px]">{p.status}</Badge>
                    <Badge variant="outline" className="text-[10px]">{p.kelas}</Badge>
                  </div>
                </div>
                <div className="font-display font-bold text-slate-900 text-sm mb-1 line-clamp-2 min-h-[2.5rem]" title={p.name}>{p.name}</div>
                <div className="text-xs text-slate-500 mb-3">{p.mata_pelajaran}</div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-3">
                  <span className="flex items-center gap-1"><Clock3 className="w-3 h-3" /> {p.durasi_menit}m</span>
                  <span>·</span>
                  <span>Token <span className="font-mono font-bold text-slate-800">{p.token}</span></span>
                </div>
                <div className="flex gap-1 flex-wrap" onClick={(e) => e.stopPropagation()}>
                  {p.status === "aktif"
                    ? <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setStatus(p.id, "nonaktif")} data-testid={`btn-card-deactivate-${p.id}`}>Nonaktifkan</Button>
                    : <Button size="sm" className="h-7 text-[11px]" onClick={() => setStatus(p.id, "aktif")} data-testid={`btn-card-activate-${p.id}`}>Aktifkan</Button>}
                  <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => renamePkg(p.id, p.name)} data-testid={`btn-card-rename-${p.id}`}><Edit className="w-3 h-3 mr-1" /> Rename</Button>
                  <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => duplicate(p.id)} data-testid={`btn-card-duplicate-${p.id}`}><Copy className="w-3 h-3 mr-1" /> Duplikat</Button>
                  <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => openSend(p.id)} data-testid={`btn-card-send-${p.id}`}><Send className="w-3 h-3 mr-1" /> Kirim</Button>
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => delPkg(p.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Kirim Paket Dialog */}
      <Dialog open={!!sendingPid} onOpenChange={(o) => { if (!o) setSendingPid(""); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Kirim Paket ke Guru Lain</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-500">Paket beserta semua soal akan dipindahkan kepemilikannya ke guru yang dipilih.</p>
          <div className="space-y-2">
            <Label>Guru Tujuan</Label>
            <Select value={sendTarget} onValueChange={setSendTarget}>
              <SelectTrigger data-testid="select-target-guru"><SelectValue placeholder="Pilih guru tujuan" /></SelectTrigger>
              <SelectContent>
                {guruList.map((g) => <SelectItem key={g.id} value={g.id}>{g.name} <span className="text-xs text-slate-500">({g.username})</span></SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2 mt-3">
            <Button variant="outline" className="flex-1" onClick={() => setSendingPid("")}>Batal</Button>
            <Button className="flex-1" onClick={sendPkg} data-testid="btn-confirm-send"><Send className="w-4 h-4 mr-1" /> Kirim</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PackageDetail({ pkg, onDelete, onStatus, onDuplicate, onRename }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div>
          <h2 className="font-display text-xl font-bold flex items-center gap-2">
            {pkg.name}
            <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={onRename} data-testid="btn-detail-rename" title="Rename paket"><Edit className="w-3.5 h-3.5" /></Button>
          </h2>
          <p className="text-sm text-slate-500">{pkg.mata_pelajaran} · Kelas {pkg.kelas} · {pkg.durasi_menit} menit · Token <span className="font-mono font-bold">{pkg.token}</span></p>
        </div>
        <div className="flex gap-2">
          {pkg.status === "aktif" ? <Button size="sm" variant="outline" onClick={() => onStatus("nonaktif")} data-testid="btn-detail-deactivate">Nonaktifkan</Button> :
                                     <Button size="sm" onClick={() => onStatus("aktif")} data-testid="btn-detail-activate">Aktifkan</Button>}
          <Button size="sm" variant="outline" onClick={onDuplicate} data-testid="btn-duplicate"><Copy className="w-4 h-4 mr-1" /> Duplikat</Button>
          <Button size="sm" variant="ghost" onClick={onDelete}><Trash2 className="w-4 h-4" /></Button>
        </div>
      </div>
      <QuestionsTab pkg={pkg} />
    </div>
  );
}

function QuestionsTab({ pkg }) {
  const [qs, setQs] = useState([]);
  const [editing, setEditing] = useState(null);
  const [openForm, setOpenForm] = useState(false);
  const emptyQ = { kelompok: "Literasi", bentuk: "pg", nomor: 1, teks: "", image_url: "", pilihan_a: "", pilihan_b: "", pilihan_c: "", pilihan_d: "", pilihan_a_image: "", pilihan_b_image: "", pilihan_c_image: "", pilihan_d_image: "", kunci: "", score: 1 };
  const [form, setForm] = useState(emptyQ);

  const load = async () => setQs((await api.get(`/packages/${pkg.id}/questions`)).data);
  useEffect(() => { load(); }, [pkg.id]);

  const openAdd = () => {
    setEditing(null);
    setForm({...emptyQ, nomor: (qs[qs.length-1]?.nomor || 0) + 1});
    setOpenForm(true);
  };
  const openEdit = (q) => { setEditing(q.id); setForm(q); setOpenForm(true); };

  const save = async (e) => {
    e.preventDefault();
    try {
      if (editing) { await api.put(`/questions/${editing}`, form); toast.success("Diperbarui"); }
      else { await api.post(`/packages/${pkg.id}/questions`, form); toast.success("Soal ditambahkan"); }
      setOpenForm(false); setEditing(null); load();
    } catch { toast.error("Gagal"); }
  };
  const del = async (id) => { if (!window.confirm("Hapus soal?")) return; await api.delete(`/questions/${id}`); load(); };
  const importXlsx = async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const fd = new FormData(); fd.append("file", f);
    try { const r = await api.post(`/packages/${pkg.id}/questions/import`, fd); toast.success(`${r.data.imported} soal diimport`); load(); }
    catch (er) { toast.error(er?.response?.data?.detail || "Gagal"); }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
        <CardTitle className="text-base">Bank Soal ({qs.length})</CardTitle>
        <div className="flex gap-2 flex-wrap">
          <a href={`${API}/packages/questions/template`}><Button size="sm" variant="outline"><Download className="w-4 h-4 mr-1" /> Template</Button></a>
          <label className="cursor-pointer">
            <input type="file" accept=".xlsx" className="hidden" onChange={importXlsx} data-testid="input-import-questions" />
            <div className="flex items-center px-3 h-9 rounded-md bg-slate-100 text-slate-800 text-sm font-medium hover:bg-slate-200"><Upload className="w-3.5 h-3.5 mr-1" /> Import Excel</div>
          </label>
          <Button size="sm" onClick={openAdd} data-testid="btn-open-add-question"><Plus className="w-4 h-4 mr-1" /> Tambah Soal</Button>
        </div>
      </CardHeader>
      <CardContent>
        {qs.length === 0 ? (
          <div className="text-center py-10 text-slate-500 text-sm">
            Belum ada soal. Klik <span className="font-semibold">"Tambah Soal"</span> atau <span className="font-semibold">"Import Excel"</span> di atas.
          </div>
        ) : (
          <div className="space-y-3">
            {qs.map((q) => (
              <div key={q.id} className="border border-slate-200 rounded-md p-4 hover:border-slate-400 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-md flex items-center justify-center text-white font-bold text-sm shrink-0" style={{ background: "#0A2540" }}>{q.nomor}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <Badge variant="outline" className="text-[10px]">{q.kelompok}</Badge>
                      <Badge variant="secondary" className="text-[10px]">
                        {q.bentuk === "pg" ? "Pilihan Ganda" : q.bentuk === "isian" ? "Isian Singkat" : q.bentuk === "uraian" ? "Uraian" : q.bentuk === "benar_salah" ? "Benar/Salah" : q.bentuk === "checkbox" ? "Checkbox" : q.bentuk}
                      </Badge>
                      <span className="text-[11px] text-slate-500">Skor: <span className="font-semibold text-slate-700">{q.score}</span></span>
                      {q.kunci && <span className="text-[11px] text-slate-500">Kunci: <span className="font-mono font-bold text-emerald-700">{q.kunci}</span></span>}
                    </div>
                    <div className="text-sm text-slate-800 whitespace-pre-wrap mb-2">{q.teks}</div>
                    {q.image_url && (
                      <img src={q.image_url} alt="soal" className="max-h-40 rounded-md border border-slate-200 bg-slate-50 mb-2" />
                    )}
                    {q.bentuk === "pg" && (
                      <div className="grid sm:grid-cols-2 gap-1.5 mt-2">
                        {["A", "B", "C", "D"].map((letter) => {
                          const text = q[`pilihan_${letter.toLowerCase()}`];
                          const img = q[`pilihan_${letter.toLowerCase()}_image`];
                          if (!text && !img) return null;
                          const isKey = String(q.kunci).toUpperCase() === letter;
                          return (
                            <div key={letter} className={`flex items-start gap-2 p-2 rounded text-sm ${isKey ? "bg-emerald-50 border border-emerald-300" : "bg-slate-50 border border-slate-200"}`}>
                              <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-bold text-xs shrink-0 ${isKey ? "bg-emerald-600 text-white" : "bg-white border border-slate-300 text-slate-700"}`}>{letter}</span>
                              <div className="flex-1 space-y-1">
                                {text && <div className="text-slate-800">{text}</div>}
                                {img && <img src={img} alt={`pilihan-${letter}`} className="max-h-24 rounded border border-slate-200 bg-white" />}
                              </div>
                              {isKey && <span className="ml-auto text-[10px] font-bold text-emerald-700 shrink-0">✓ KUNCI</span>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(q)} data-testid={`btn-edit-q-${q.nomor}`}><Edit className="w-3.5 h-3.5" /></Button>
                    <Button size="sm" variant="ghost" onClick={() => del(q.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <Dialog open={openForm} onOpenChange={setOpenForm}>
          <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{editing ? "Edit Soal" : "Tambah Soal Baru"}</DialogTitle></DialogHeader>
            <form onSubmit={save} className="grid md:grid-cols-2 gap-6">
              {/* LEFT COLUMN: metadata + question text + image */}
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div><Label>Nomor</Label><Input type="number" value={form.nomor} onChange={(e)=>setForm({...form, nomor: parseInt(e.target.value)||1})} /></div>
                  <div><Label>Kelompok</Label>
                    <Select value={form.kelompok} onValueChange={(v)=>setForm({...form, kelompok: v})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="Literasi">Literasi</SelectItem><SelectItem value="Numerasi">Numerasi</SelectItem></SelectContent>
                    </Select>
                  </div>
                  <div><Label>Bentuk</Label>
                    <Select value={form.bentuk} onValueChange={(v)=>setForm({...form, bentuk: v})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="pg">Pilihan Ganda</SelectItem><SelectItem value="isian">Isian Singkat</SelectItem><SelectItem value="uraian">Uraian</SelectItem><SelectItem value="benar_salah">Benar / Salah</SelectItem><SelectItem value="checkbox">Checkbox (Pilih Banyak)</SelectItem></SelectContent>
                    </Select>
                  </div>
                </div>
                <div><Label>Teks Soal</Label><Textarea data-testid="input-q-text" value={form.teks} onChange={(e)=>setForm({...form, teks: e.target.value})} rows={6} required /></div>
                <div>
                  <Label className="flex items-center gap-1 text-xs"><ImagePlus className="w-3.5 h-3.5" /> Gambar Soal (opsional)</Label>
                  <ImageUpload value={form.image_url || ""} onChange={(v) => setForm({...form, image_url: v})} testid="upload-soal-img" previewHeight="h-40" compact />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Kunci Jawaban</Label><Input value={form.kunci} onChange={(e)=>setForm({...form, kunci: e.target.value})} placeholder={form.bentuk==="pg"?"A/B/C/D":"jawaban"} /></div>
                  <div><Label>Skor</Label><Input type="number" step="0.5" value={form.score} onChange={(e)=>setForm({...form, score: parseFloat(e.target.value)||1})} /></div>
                </div>
              </div>

              {/* RIGHT COLUMN: pilihan jawaban + image per pilihan */}
              <div className="space-y-2">
                {(form.bentuk === "pg" || form.bentuk === "checkbox") ? (
                  <>
                    <Label className="text-xs uppercase tracking-wide text-slate-500">
                      {form.bentuk === "checkbox" ? "Pilihan Jawaban (Kunci bisa lebih dari satu, pisah dengan koma. Contoh: A,C)" : "Pilihan Jawaban"}
                    </Label>
                    {["a", "b", "c", "d"].map((L) => (
                      <div key={L} className="p-2 rounded border border-slate-200 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full font-bold text-xs bg-slate-100">{L.toUpperCase()}</span>
                          <Input placeholder={`Teks pilihan ${L.toUpperCase()}`} value={form[`pilihan_${L}`]} onChange={(e)=>setForm({...form, [`pilihan_${L}`]: e.target.value})} className="flex-1" />
                        </div>
                        <ImageUpload value={form[`pilihan_${L}_image`] || ""} onChange={(v) => setForm({...form, [`pilihan_${L}_image`]: v})} testid={`upload-pil-${L}`} previewHeight="h-20" compact />
                      </div>
                    ))}
                  </>
                ) : form.bentuk === "benar_salah" ? (
                  <div className="p-4 rounded border border-dashed border-slate-300 space-y-2">
                    <Label className="text-xs uppercase tracking-wide text-slate-500">Bentuk Benar/Salah</Label>
                    <p className="text-sm text-slate-600">Siswa akan diberi 2 tombol besar: <b className="text-emerald-700">BENAR</b> dan <b className="text-red-600">SALAH</b>.</p>
                    <p className="text-xs text-slate-500">Isi <b>Kunci Jawaban</b> di kolom kiri dengan <code className="bg-slate-100 px-1 rounded">B</code> (untuk Benar) atau <code className="bg-slate-100 px-1 rounded">S</code> (untuk Salah).</p>
                  </div>
                ) : (
                  <div className="p-4 rounded border border-dashed border-slate-300 text-center text-slate-500 text-sm">
                    Bentuk "{form.bentuk === "isian" ? "Isian Singkat" : "Uraian"}" tidak menggunakan pilihan A/B/C/D.
                    <br />Cukup isi <b>Kunci Jawaban</b> di kolom kiri sebagai pedoman koreksi.
                  </div>
                )}
              </div>

              <div className="md:col-span-2 flex gap-2 border-t pt-4">
                <Button type="submit" className="flex-1" data-testid="btn-save-question">{editing ? "Perbarui" : "Tambah"}</Button>
                <Button type="button" variant="outline" onClick={() => setOpenForm(false)}>Batal</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

// ============ Nilai & Jawaban ============
function AnswersTabView() {
  const [pkgs, setPkgs] = useState([]);
  const [pid, setPid] = useState("");
  const [sessions, setSessions] = useState([]);
  const [qs, setQs] = useState([]);
  const [selected, setSelected] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPerQ, setAiPerQ] = useState({});

  useEffect(() => { (async () => setPkgs((await api.get("/packages")).data))(); }, []);
  useEffect(() => {
    if (!pid) return;
    (async () => {
      setSessions((await api.get(`/guru/sessions?package_id=${pid}`)).data);
      setQs((await api.get(`/packages/${pid}/questions`)).data);
    })();
  }, [pid]);

  const reload = async () => setSessions((await api.get(`/guru/sessions?package_id=${pid}`)).data);
  const refreshSelected = async (sid) => {
    if (selected?.id !== sid) return;
    const r = await api.get(`/exam/session/${sid}`); setSelected(r.data);
  };
  const grade = async (session_id, question_id, earned) => {
    await api.post("/guru/manual-grade", { session_id, question_id, earned: parseFloat(earned) });
    toast.success("Nilai disimpan"); reload();
    await refreshSelected(session_id);
  };

  const aiGradeOne = async (qid) => {
    if (!selected) return;
    setAiPerQ((m) => ({ ...m, [qid]: { loading: true } }));
    try {
      const r = await api.post("/guru/ai-grade-one", { session_id: selected.id, question_id: qid });
      toast.success(`Saran AI: ${r.data.suggested} / ${r.data.max}`);
      await refreshSelected(selected.id);
    } catch (e) { toast.error(e?.response?.data?.detail || "AI gagal"); }
    finally { setAiPerQ((m) => ({ ...m, [qid]: { loading: false } })); }
  };
  const aiGradeAll = async (applyAll = false) => {
    if (!selected) return;
    setAiLoading(true);
    try {
      const r = await api.post(`/guru/ai-grade-session/${selected.id}?apply=${applyAll}`);
      toast.success(`AI selesai: ${r.data.count} soal ${applyAll ? `(${r.data.applied} diterapkan)` : "disarankan"}`);
      await refreshSelected(selected.id); reload();
    } catch (e) { toast.error(e?.response?.data?.detail || "AI gagal"); }
    finally { setAiLoading(false); }
  };

  const needsAI = qs.filter((q) => q.bentuk === "isian" || q.bentuk === "uraian").length;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <Select value={pid} onValueChange={setPid}>
          <SelectTrigger className="w-[400px]" data-testid="select-pkg-answers"><SelectValue placeholder="Pilih paket soal" /></SelectTrigger>
          <SelectContent>{pkgs.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} — {p.kelas}</SelectItem>)}</SelectContent>
        </Select>
        {pid && <a href={`${API}/guru/answers-excel?package_id=${pid}`}><Button size="sm" variant="outline"><FileSpreadsheet className="w-4 h-4 mr-1" /> Excel Jawaban</Button></a>}
        {pid && <a href={`${API}/reports/nilai/${pid}`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><Download className="w-4 h-4 mr-1" /> PDF Nilai</Button></a>}
        {pid && <a href={`${API}/reports/answers/${pid}`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><Download className="w-4 h-4 mr-1" /> PDF Jawaban</Button></a>}
      </div>
      {!pid ? <Card><CardContent className="py-12 text-center text-slate-500">Pilih paket untuk melihat nilai & jawaban</CardContent></Card> : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader><TableRow><TableHead>Nama</TableHead><TableHead>Kelas</TableHead><TableHead>Literasi</TableHead><TableHead>Numerasi</TableHead><TableHead>Nilai Akhir</TableHead><TableHead>Kecurangan</TableHead><TableHead>Status</TableHead><TableHead></TableHead></TableRow></TableHeader>
              <TableBody>
                {sessions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.user_name}</TableCell>
                    <TableCell>{s.kelas}</TableCell>
                    <TableCell>{(s.nilai_literasi || 0).toFixed(2)}</TableCell>
                    <TableCell>{(s.nilai_numerasi || 0).toFixed(2)}</TableCell>
                    <TableCell className="font-bold">{(s.nilai_akhir || 0).toFixed(2)}</TableCell>
                    <TableCell>{s.violations?.length ? <Badge variant="destructive">{s.violations.length}</Badge> : "-"}</TableCell>
                    <TableCell>{s.submitted ? <Badge>Selesai</Badge> : <Badge variant="secondary">Berjalan</Badge>}</TableCell>
                    <TableCell><Button size="sm" variant="outline" onClick={() => setSelected(s)} data-testid={`btn-view-session-${s.id}`}>Lihat</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      <Dialog open={!!selected} onOpenChange={(o)=>{if (!o) { setSelected(null); setAiPerQ({}); }}}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Jawaban {selected?.user_name}
              {needsAI > 0 && <Badge variant="outline" className="ml-2 text-[10px]">{needsAI} soal butuh koreksi</Badge>}
            </DialogTitle>
          </DialogHeader>
          {needsAI > 0 && (
            <div className="p-3 rounded-md border border-purple-200 bg-purple-50 flex items-center gap-3 flex-wrap" data-testid="ai-banner">
              <Sparkles className="w-5 h-5 text-purple-600 shrink-0" />
              <div className="flex-1 min-w-[200px]">
                <div className="text-sm font-semibold text-purple-900">Koreksi Otomatis dengan AI</div>
                <div className="text-xs text-purple-700">AI (Claude Sonnet 5) akan menyarankan skor untuk soal Isian Singkat & Uraian. Anda tetap bisa menimpa secara manual.</div>
              </div>
              <Button size="sm" variant="outline" onClick={() => aiGradeAll(false)} disabled={aiLoading} data-testid="btn-ai-suggest-all">
                {aiLoading ? "Menganalisis…" : <><Sparkles className="w-4 h-4 mr-1" /> Sarankan Semua</>}
              </Button>
              <Button size="sm" style={{ background: "#7C3AED", color: "white" }} onClick={() => { if (window.confirm("Terapkan semua nilai saran AI? Anda tetap bisa edit manual setelahnya.")) aiGradeAll(true); }} disabled={aiLoading} data-testid="btn-ai-apply-all">
                <CheckCircle2 className="w-4 h-4 mr-1" /> Terapkan Semua
              </Button>
            </div>
          )}
          <div className="space-y-3">
            {qs.map((q) => {
              const a = selected?.answers?.[q.id] || {};
              const pg = selected?.grade?.per_question?.[q.id] || {};
              const ai = selected?.ai_suggestions?.[q.id];
              const canAI = q.bentuk === "isian" || q.bentuk === "uraian";
              const busy = aiPerQ[q.id]?.loading;
              return (
                <div key={q.id} className="p-3 border border-slate-200 rounded-md">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <Badge variant="outline" className="text-[10px]">No {q.nomor}</Badge>
                    <Badge variant="secondary" className="text-[10px]">{q.kelompok}</Badge>
                    <Badge variant="secondary" className="text-[10px]">{q.bentuk}</Badge>
                    {pg.manual && <Badge variant="destructive" className="text-[10px]">Perlu Koreksi</Badge>}
                    {ai && <Badge className="text-[10px] bg-purple-600"><Sparkles className="w-2.5 h-2.5 mr-0.5" /> AI: {ai.suggested}/{ai.max}</Badge>}
                  </div>
                  <div className="text-sm mb-1">{q.teks}</div>
                  <div className="text-sm text-slate-700 bg-slate-50 p-2 rounded">Jawaban: <span className="font-mono">{a.jawaban || "-"}</span></div>
                  {q.bentuk !== "pg" && q.bentuk !== "benar_salah" && q.bentuk !== "checkbox" && (
                    <div className="mt-2 space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Label className="text-xs">Nilai (max {q.score}):</Label>
                        <Input type="number" step="0.5" max={q.score} min={0} defaultValue={pg.earned || 0}
                               key={`${q.id}-${pg.earned || 0}`}
                               className="w-24 h-8" onBlur={(e) => grade(selected.id, q.id, e.target.value)} data-testid={`grade-${q.id}`} />
                        {canAI && (
                          <>
                            <Button size="sm" variant="outline" className="h-8" onClick={() => aiGradeOne(q.id)} disabled={busy} data-testid={`btn-ai-one-${q.id}`}>
                              {busy ? "…" : <><Sparkles className="w-3.5 h-3.5 mr-1 text-purple-600" /> Saran AI</>}
                            </Button>
                            {ai && (
                              <Button size="sm" className="h-8" style={{ background: "#7C3AED", color: "white" }}
                                      onClick={() => grade(selected.id, q.id, ai.suggested)} data-testid={`btn-ai-apply-${q.id}`}>
                                Terapkan {ai.suggested}
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                      {ai?.feedback && (
                        <div className="text-xs text-purple-900 bg-purple-50 border border-purple-200 rounded p-2">
                          <b className="text-purple-700">Umpan balik AI:</b> {ai.feedback}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ============ Analisis Butir Soal ============
function AnalyticsTabView() {
  const [pkgs, setPkgs] = useState([]);
  const [pid, setPid] = useState("");
  const [items, setItems] = useState([]);
  const [classes, setClasses] = useState([]);
  useEffect(() => { (async () => {
    setPkgs((await api.get("/packages")).data);
    setClasses((await api.get("/guru/class-analytics")).data);
  })(); }, []);
  useEffect(() => { if (!pid) return; (async () => setItems((await api.get(`/guru/analytics?package_id=${pid}`)).data))(); }, [pid]);

  const badgeColor = (level) => level === "Mudah" ? "bg-emerald-600" : level === "Sedang" ? "bg-amber-500" : "bg-red-600";
  const maxAvg = Math.max(1, ...classes.flatMap((c) => [c.avg_literasi, c.avg_numerasi]), 100);

  return (
    <div className="space-y-6">
      {/* Bar chart Lit vs Num per kelas */}
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><BarChart3 className="w-4 h-4" /> Perbandingan Literasi vs Numerasi Per Kelas</CardTitle></CardHeader>
        <CardContent>
          {classes.length === 0 ? (
            <div className="text-center py-10 text-slate-500 text-sm">Belum ada data nilai. Selesaikan asesmen dulu untuk melihat perbandingan.</div>
          ) : (
            <>
              <div className="flex items-center gap-6 mb-4 text-xs">
                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-sm" style={{ background: "#0A2540" }} /> Rata-rata Literasi</div>
                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-sm" style={{ background: "#8B1538" }} /> Rata-rata Numerasi</div>
                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-sm" style={{ background: "#F59E0B" }} /> Rata-rata Akhir</div>
              </div>
              <div className="space-y-4">
                {classes.map((c) => (
                  <div key={c.kelas}>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="text-sm font-semibold text-slate-800">Kelas {c.kelas}</div>
                      <div className="text-xs text-slate-500">{c.count} peserta</div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <BarRow value={c.avg_literasi} max={100} color="#0A2540" label="Lit" />
                      <BarRow value={c.avg_numerasi} max={100} color="#8B1538" label="Num" />
                      <BarRow value={c.avg_akhir} max={100} color="#F59E0B" label="Akhir" />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Butir soal detail */}
      <Card>
        <CardHeader><CardTitle className="text-base">Analisis Per Butir Soal</CardTitle></CardHeader>
        <CardContent>
          <Select value={pid} onValueChange={setPid}>
            <SelectTrigger className="w-full max-w-md" data-testid="select-pkg-analytics"><SelectValue placeholder="Pilih paket soal untuk analisis butir" /></SelectTrigger>
            <SelectContent>{pkgs.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} — {p.kelas}</SelectItem>)}</SelectContent>
          </Select>
          {!pid ? <div className="py-8 text-center text-slate-500 text-sm">Pilih paket untuk melihat analisis butir</div> : (
            <div className="space-y-3 mt-4">
              {items.length === 0 && <div className="py-6 text-center text-slate-500 text-sm">Belum ada siswa yang menyelesaikan</div>}
              {items.map((it) => {
                const dist = it.distribusi || {};
                const maxCount = Math.max(1, ...Object.values(dist));
                return (
                  <div key={it.id} className="border border-slate-200 rounded-md p-4">
                    <div className="grid md:grid-cols-[1fr_320px] gap-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <Badge variant="outline">No {it.nomor}</Badge>
                          <Badge variant="secondary">{it.kelompok}</Badge>
                          <Badge variant="secondary">{it.bentuk}</Badge>
                          <Badge className={`${badgeColor(it.level)} text-white`}>{it.level}</Badge>
                          {it.kunci && <span className="text-xs text-slate-500">Kunci: <span className="font-mono font-bold">{it.kunci}</span></span>}
                        </div>
                        <div className="text-sm text-slate-800">{it.teks}</div>
                        <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
                          <div className="p-2 rounded bg-slate-50"><div className="text-slate-500">Peserta</div><div className="text-lg font-bold">{it.total_peserta}</div></div>
                          <div className="p-2 rounded bg-slate-50"><div className="text-slate-500">Menjawab</div><div className="text-lg font-bold">{it.answered}</div></div>
                          <div className="p-2 rounded bg-slate-50"><div className="text-slate-500">Benar</div><div className="text-lg font-bold text-emerald-700">{it.correct} <span className="text-xs">({it.pct_correct.toFixed(0)}%)</span></div></div>
                        </div>
                      </div>
                      {it.bentuk === "pg" && (
                        <div>
                          <div className="text-xs uppercase tracking-wide text-slate-500 mb-2">Distribusi Jawaban</div>
                          <div className="space-y-1.5">
                            {["A", "B", "C", "D", "kosong"].map((k) => {
                              const c = dist[k] || 0;
                              const w = (c / maxCount) * 100;
                              const isKey = String(it.kunci).toUpperCase() === k;
                              return (
                                <div key={k} className="flex items-center gap-2">
                                  <div className="w-6 text-xs font-mono font-bold">{k}</div>
                                  <div className="flex-1 h-5 bg-slate-100 rounded overflow-hidden">
                                    <div className={`h-full ${isKey ? "bg-emerald-600" : "bg-slate-400"}`} style={{ width: `${w}%` }} />
                                  </div>
                                  <div className="w-8 text-xs text-right font-medium">{c}</div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function BarRow({ value, max, color, label }) {
  const w = Math.min(100, (value / max) * 100);
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] mb-1"><span className="text-slate-500 uppercase font-semibold">{label}</span><span className="font-bold text-slate-800">{value.toFixed(1)}</span></div>
      <div className="h-6 bg-slate-100 rounded overflow-hidden">
        <div className="h-full transition-all" style={{ width: `${w}%`, background: color }} />
      </div>
    </div>
  );
}

// ============ Laporan Kecurangan ============
function CheatingTabView() {
  const [violations, setViolations] = useState([]);
  const load = async () => setViolations((await api.get("/guru/violations")).data);
  useEffect(() => { load(); }, []);

  const kindLabel = { tab_switch: "Berpindah Tab", blur: "Keluar Fokus", copy: "Menyalin", paste: "Menempel", right_click: "Klik Kanan", fullscreen_exit: "Keluar Layar Penuh" };
  const grouped = violations.reduce((acc, v) => {
    const key = `${v.user_name}||${v.package_name}`;
    if (!acc[key]) acc[key] = { user_name: v.user_name, kelas: v.kelas, package_name: v.package_name, count: 0, kinds: {}, last: v.at };
    acc[key].count += 1;
    acc[key].kinds[v.kind] = (acc[key].kinds[v.kind] || 0) + 1;
    return acc;
  }, {});
  const summary = Object.values(grouped).sort((a, b) => b.count - a.count);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wide text-slate-500">Total Pelanggaran</CardTitle></CardHeader><CardContent><div className="text-3xl font-bold text-red-600">{violations.length}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wide text-slate-500">Siswa Terdeteksi</CardTitle></CardHeader><CardContent><div className="text-3xl font-bold">{summary.length}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wide text-slate-500">Jenis Terbanyak</CardTitle></CardHeader><CardContent><div className="text-sm font-semibold">
          {(() => {
            const kinds = violations.reduce((a, v) => ({...a, [v.kind]: (a[v.kind]||0)+1}), {});
            const top = Object.entries(kinds).sort((a,b)=>b[1]-a[1])[0];
            return top ? `${kindLabel[top[0]] || top[0]} (${top[1]}x)` : "-";
          })()}
        </div></CardContent></Card>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">Rekap Kecurangan Per Siswa</CardTitle></CardHeader>
        <CardContent>
          {summary.length === 0 ? <div className="text-center py-8 text-slate-500 text-sm">Belum ada kecurangan terdeteksi.</div> : (
            <Table>
              <TableHeader><TableRow><TableHead>Siswa</TableHead><TableHead>Kelas</TableHead><TableHead>Paket</TableHead><TableHead>Total</TableHead><TableHead>Jenis Pelanggaran</TableHead></TableRow></TableHeader>
              <TableBody>
                {summary.map((s, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{s.user_name}</TableCell>
                    <TableCell>{s.kelas}</TableCell>
                    <TableCell className="text-sm">{s.package_name}</TableCell>
                    <TableCell><Badge variant="destructive">{s.count}x</Badge></TableCell>
                    <TableCell><div className="flex flex-wrap gap-1">
                      {Object.entries(s.kinds).map(([k, c]) => (
                        <Badge key={k} variant="outline" className="text-[10px]">{kindLabel[k] || k}: {c}</Badge>
                      ))}
                    </div></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Timeline Kecurangan</CardTitle></CardHeader>
        <CardContent className="space-y-2 max-h-[400px] overflow-y-auto">
          {violations.slice(0, 100).map((v, i) => (
            <div key={i} className="flex items-center gap-3 p-2 rounded-md border border-red-100 bg-red-50/50">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <div className="flex-1 text-sm">
                <span className="font-medium">{v.user_name}</span> ({v.kelas})
                <span className="text-slate-500"> · {v.package_name}</span>
              </div>
              <Badge variant="destructive" className="text-[10px]">{kindLabel[v.kind] || v.kind}</Badge>
              <div className="text-[11px] text-slate-500 w-32 text-right">{new Date(v.at).toLocaleString("id-ID")}</div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

import React, { useEffect, useState } from "react";
import Layout from "@/components/Layout";
import { api, API } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useSettings } from "@/context/SettingsContext";
import { Popover, PopoverTrigger, PopoverContent } from "../../components/ui/popover";
import { Checkbox } from "../../components/ui/checkbox";
import { LayoutDashboard, Users, Settings, Upload, Trash2, Plus, Download, Palette, Package, GraduationCap, ClipboardCheck, User as UserIcon, BookOpen, CheckCircle2, XCircle, Image as ImageIcon, FileSpreadsheet, Mail, Globe, FileBarChart } from "lucide-react";
import ImageUpload from "@/components/ImageUpload";

export default function AdminPanel() {
  return (
    <Layout title="Panel Administrator">
      <Tabs defaultValue="dashboard" className="w-full">
        <TabsList className="mb-6">
          <TabsTrigger value="dashboard" data-testid="tab-admin-dashboard"><LayoutDashboard className="w-4 h-4 mr-2" /> Dashboard</TabsTrigger>
          <TabsTrigger value="settings" data-testid="tab-admin-settings"><Settings className="w-4 h-4 mr-2" /> Pengaturan</TabsTrigger>
          <TabsTrigger value="users" data-testid="tab-admin-users"><Users className="w-4 h-4 mr-2" /> Pengguna</TabsTrigger>
          <TabsTrigger value="mapel" data-testid="tab-admin-mapel"><BookOpen className="w-4 h-4 mr-2" /> Mata Pelajaran</TabsTrigger>
          <TabsTrigger value="packages" data-testid="tab-admin-packages"><Package className="w-4 h-4 mr-2" /> Paket Soal</TabsTrigger>
          <TabsTrigger value="laporan" data-testid="tab-admin-laporan"><FileBarChart className="w-4 h-4 mr-2" /> Laporan Hasil</TabsTrigger>
        </TabsList>
        <TabsContent value="dashboard"><DashboardTab /></TabsContent>
        <TabsContent value="settings"><SettingsTab /></TabsContent>
        <TabsContent value="users"><UsersTab /></TabsContent>
        <TabsContent value="mapel"><MapelTab /></TabsContent>
        <TabsContent value="packages"><PackagesTab /></TabsContent>
        <TabsContent value="laporan"><LaporanHasilTab /></TabsContent>
      </Tabs>
    </Layout>
  );
}

function DashboardTab() {
  const [data, setData] = useState(null);
  useEffect(() => { (async () => setData((await api.get("/admin/dashboard")).data))(); }, []);
  if (!data) return <div className="py-12 text-center text-slate-500 text-sm">Memuat dashboard...</div>;
  const { counts, siswa_per_kelas, pengawas_list } = data;
  const stats = [
    { label: "Jumlah Guru", value: counts.guru, icon: <GraduationCap className="w-5 h-5" />, color: "text-blue-700", bg: "bg-blue-100" },
    { label: "Jumlah Pengawas", value: counts.pengawas, icon: <ClipboardCheck className="w-5 h-5" />, color: "text-amber-700", bg: "bg-amber-100" },
    { label: "Jumlah Siswa", value: counts.siswa, icon: <Users className="w-5 h-5" />, color: "text-emerald-700", bg: "bg-emerald-100" },
    { label: "Jumlah Paket Soal", value: counts.total_paket, icon: <Package className="w-5 h-5" />, color: "text-slate-800", bg: "bg-slate-100" },
    { label: "Paket Aktif", value: counts.paket_aktif, icon: <CheckCircle2 className="w-5 h-5" />, color: "text-emerald-700", bg: "bg-emerald-100" },
    { label: "Paket Nonaktif", value: counts.paket_nonaktif, icon: <XCircle className="w-5 h-5" />, color: "text-slate-500", bg: "bg-slate-100" },
  ];
  const maxK = Math.max(1, ...siswa_per_kelas.map((k) => k.count));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {stats.map((s, i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <div className={`w-11 h-11 rounded-lg flex items-center justify-center mb-3 ${s.bg} ${s.color}`}>{s.icon}</div>
              <div className="text-[11px] uppercase tracking-wide text-slate-500 mb-1">{s.label}</div>
              <div className={`text-3xl font-bold ${s.color}`} data-testid={`stat-${s.label.toLowerCase().replace(/\s/g,'-')}`}>{s.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><BookOpen className="w-4 h-4" /> Distribusi Siswa Per Kelas</CardTitle></CardHeader>
          <CardContent>
            {siswa_per_kelas.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">Belum ada data siswa dengan kelas terisi</div>
            ) : (
              <div className="space-y-2.5 py-2" data-testid="siswa-per-kelas-chart">
                {siswa_per_kelas.map((k) => {
                  const w = (k.count / maxK) * 100;
                  return (
                    <div key={k.kelas} className="flex items-center gap-3">
                      <div className="w-20 shrink-0 text-sm font-semibold text-slate-700 text-right">Kelas {k.kelas}</div>
                      <div className="flex-1 h-7 bg-slate-100 rounded overflow-hidden relative">
                        <div className="h-full rounded transition-all" style={{
                          width: `${w}%`, minWidth: "12px",
                          background: "linear-gradient(90deg, #0A2540 0%, #1e3a8a 100%)"
                        }} title={`${k.count} siswa`} />
                        <span className="absolute inset-y-0 right-2 flex items-center text-xs font-bold text-slate-700">{k.count}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><ClipboardCheck className="w-4 h-4" /> Pengawas Aktif <Badge className="bg-emerald-600 text-[10px]">{counts.pengawas_aktif || 0}</Badge></CardTitle></CardHeader>
          <CardContent className="p-0">
            {(pengawas_list || []).length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">Belum ada pengawas terdaftar</div>
            ) : (
              <div className="divide-y divide-slate-200 max-h-[240px] overflow-y-auto">
                {pengawas_list.map((p) => (
                  <div key={p.id} className="p-3 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                         style={{ background: p.aktif ? "#059669" : "#94A3B8" }}>
                      {p.name.split(" ").map((x)=>x[0]).slice(0,2).join("").toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <div className="font-semibold text-sm truncate">{p.name}</div>
                        {p.aktif ? <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700"><span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />Online</span>
                                  : <span className="text-[10px] text-slate-400">Offline</span>}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {p.watching_package ? <>Mengawasi: <span className="font-medium text-slate-700">{p.watching_package}</span> <Badge variant="outline" className="ml-1 text-[9px] py-0 px-1">{p.watching_kelas}</Badge></> : "Belum memilih paket"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function UsersTab() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({ username: "", password: "", name: "", role: "siswa", kelas: "", nip: "" });
  const load = async () => setUsers((await api.get("/admin/users")).data);
  useEffect(() => { load(); }, []);
  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post("/admin/users", { ...form, kelas: form.kelas || null, nip: form.nip || null });
      toast.success("Pengguna ditambahkan"); setForm({ username: "", password: "", name: "", role: "siswa", kelas: "", nip: "" }); load();
    } catch (e) { toast.error(e?.response?.data?.detail || "Gagal"); }
  };
  const del = async (id) => { if (!window.confirm("Hapus?")) return; await api.delete(`/admin/users/${id}`); load(); };
  const importXlsx = async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const fd = new FormData(); fd.append("file", f);
    try { const r = await api.post("/admin/users/import", fd); toast.success(`${r.data.created} dibuat, ${r.data.skipped} dilewati`); load(); }
    catch (er) { toast.error(er?.response?.data?.detail || "Gagal import"); }
  };
  const roleColor = { admin: "bg-slate-800", guru: "bg-blue-700", pengawas: "bg-amber-700", siswa: "bg-emerald-700" };

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <Card className="lg:col-span-1">
        <CardHeader><CardTitle className="text-base">Tambah Pengguna</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={create} className="space-y-3">
            <div><Label>Username</Label><Input data-testid="input-new-username" value={form.username} onChange={(e) => setForm({...form, username: e.target.value})} /></div>
            <div><Label>Password</Label><Input data-testid="input-new-password" value={form.password} onChange={(e) => setForm({...form, password: e.target.value})} /></div>
            <div><Label>Nama</Label><Input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} /></div>
            <div>
              <Label>Peran</Label>
              <Select value={form.role} onValueChange={(v) => setForm({...form, role: v})}>
                <SelectTrigger data-testid="select-new-role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="guru">Guru</SelectItem>
                  <SelectItem value="pengawas">Pengawas</SelectItem>
                  <SelectItem value="siswa">Siswa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.role === "siswa" && (<div><Label>Kelas</Label><Input value={form.kelas} onChange={(e) => setForm({...form, kelas: e.target.value})} placeholder="7A" /></div>)}
            {form.role === "guru" && (<div><Label>NIP</Label><Input data-testid="input-new-nip" value={form.nip} onChange={(e) => setForm({...form, nip: e.target.value})} placeholder="198501012010011003" /></div>)}
            <Button type="submit" className="w-full" data-testid="btn-create-user"><Plus className="w-4 h-4 mr-1" /> Tambah</Button>
          </form>
          <div className="mt-6 pt-4 border-t border-slate-200 space-y-2">
            <Label className="text-xs uppercase tracking-wide text-slate-500">Import & Ekspor Excel</Label>
            <div className="grid grid-cols-2 gap-2">
              <a href={`${API}/admin/users/template`}><Button variant="outline" className="w-full" data-testid="btn-download-template"><Download className="w-4 h-4 mr-1" /> Template</Button></a>
              <a href={`${API}/admin/users/export`}><Button variant="outline" className="w-full" data-testid="btn-export-users" style={{ borderColor: "#0A2540", color: "#0A2540" }}><FileSpreadsheet className="w-4 h-4 mr-1" /> Unduh Pengguna</Button></a>
            </div>
            <label className="cursor-pointer block">
              <input type="file" accept=".xlsx" className="hidden" onChange={importXlsx} data-testid="input-import-users" />
              <div className="flex items-center justify-center h-9 rounded-md bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 px-4"><Upload className="w-4 h-4 mr-1" /> Upload Excel</div>
            </label>
          </div>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle className="text-base">Daftar Pengguna ({users.length})</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Username</TableHead><TableHead>Nama</TableHead><TableHead>Peran</TableHead><TableHead>Kelas</TableHead><TableHead>NIP</TableHead><TableHead className="text-right">Aksi</TableHead></TableRow></TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-mono text-xs">{u.username}</TableCell>
                  <TableCell>{u.name}</TableCell>
                  <TableCell><Badge className={`${roleColor[u.role]} text-white`}>{u.role}</Badge></TableCell>
                  <TableCell>{u.kelas || "-"}</TableCell>
                  <TableCell className="font-mono text-xs">{u.nip || "-"}</TableCell>
                  <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => del(u.id)} data-testid={`btn-del-user-${u.username}`}><Trash2 className="w-4 h-4" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function MapelTab() {
  const [items, setItems] = useState([]);
  const [name, setName] = useState("");
  const load = async () => { try { setItems((await api.get("/mata-pelajaran")).data); } catch {} };
  useEffect(() => { load(); }, []);
  const add = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const fd = new FormData(); fd.append("name", name.trim());
    try { await api.post("/admin/mata-pelajaran", fd); toast.success("Mata pelajaran ditambahkan"); setName(""); load(); }
    catch (er) { toast.error(er?.response?.data?.detail || "Gagal"); }
  };
  const del = async (id) => { if (!window.confirm("Hapus mata pelajaran ini?")) return; await api.delete(`/admin/mata-pelajaran/${id}`); load(); };

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <Card className="lg:col-span-1">
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><BookOpen className="w-4 h-4" /> Tambah Mata Pelajaran</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={add} className="space-y-3">
            <div><Label>Nama Mata Pelajaran</Label><Input data-testid="input-new-mapel" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bahasa Indonesia" /></div>
            <Button type="submit" className="w-full" data-testid="btn-add-mapel"><Plus className="w-4 h-4 mr-1" /> Tambah</Button>
          </form>
          <p className="text-xs text-slate-500 mt-4">Mata pelajaran yang dibuat akan otomatis muncul sebagai pilihan dropdown saat guru membuat paket soal.</p>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle className="text-base">Daftar Mata Pelajaran ({items.length})</CardTitle></CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <div className="text-center py-8 text-slate-500 text-sm">Belum ada mata pelajaran</div>
          ) : (
            <Table>
              <TableHeader><TableRow><TableHead>Nama</TableHead><TableHead>Dibuat</TableHead><TableHead className="text-right">Aksi</TableHead></TableRow></TableHeader>
              <TableBody>
                {items.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell className="text-xs text-slate-500">{(m.created_at || "").slice(0, 10)}</TableCell>
                    <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => del(m.id)} data-testid={`btn-del-mapel-${m.id}`}><Trash2 className="w-4 h-4" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function PackagesTab() {
  const [pkgs, setPkgs] = useState([]);
  const load = async () => setPkgs((await api.get("/packages")).data);
  useEffect(() => { load(); }, []);
  const setStatus = async (id, status) => {
    const fd = new FormData(); fd.append("status", status);
    await api.patch(`/packages/${id}/status`, fd); load();
  };
  const del = async (id) => { if (!window.confirm("Hapus paket beserta soalnya?")) return; await api.delete(`/packages/${id}`); load(); };
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Semua Paket Soal ({pkgs.length})</CardTitle></CardHeader>
      <CardContent>
        <Table>
          <TableHeader><TableRow><TableHead>Nama</TableHead><TableHead>Mapel</TableHead><TableHead>Kelas</TableHead><TableHead>Guru</TableHead><TableHead>Status</TableHead><TableHead>Token</TableHead><TableHead className="text-right">Aksi</TableHead></TableRow></TableHeader>
          <TableBody>
            {pkgs.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.name}</TableCell>
                <TableCell>{p.mata_pelajaran}</TableCell>
                <TableCell>{p.kelas}</TableCell>
                <TableCell className="text-xs">{p.created_by_name}</TableCell>
                <TableCell><Badge variant={p.status === "aktif" ? "default" : "secondary"}>{p.status}</Badge></TableCell>
                <TableCell className="font-mono">{p.token}</TableCell>
                <TableCell className="text-right space-x-2">
                  {p.status === "aktif" ? (
                    <Button size="sm" variant="outline" onClick={() => setStatus(p.id, "nonaktif")} data-testid={`btn-deactivate-${p.id}`}>Nonaktifkan</Button>
                  ) : (
                    <Button size="sm" onClick={() => setStatus(p.id, "aktif")} data-testid={`btn-activate-${p.id}`}>Aktifkan</Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => del(p.id)} data-testid={`btn-del-pkg-${p.id}`}><Trash2 className="w-4 h-4" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function LaporanHasilTab() {
  const [kelas, setKelas] = useState("7");
  const [data, setData] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]); // empty = all
  const [popOpen, setPopOpen] = useState(false);

  useEffect(() => { (async () => {
    try {
      const q = selectedIds.length > 0 ? `&package_ids=${selectedIds.join(",")}` : "";
      const r = await api.get(`/admin/laporan-hasil?kelas_prefix=${kelas}${q}`);
      setData(r.data);
    } catch { toast.error("Gagal memuat laporan"); }
  })(); }, [kelas, selectedIds]);

  // Load all packages once per kelas for the checkbox picker
  const [allPkgs, setAllPkgs] = useState([]);
  useEffect(() => { (async () => {
    try {
      const r = await api.get(`/admin/laporan-hasil?kelas_prefix=${kelas}`);
      setAllPkgs(r.data.packages || []);
      setSelectedIds([]); // reset when switching kelas
    } catch {}
  })(); }, [kelas]);

  const displayed = data?.packages || [];
  const fmt = (n) => (n ?? 0).toFixed(2);
  const toggleId = (id) => setSelectedIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  const clearAll = () => setSelectedIds([]);
  const selectAll = () => setSelectedIds(allPkgs.map((p) => p.package_id));

  const pdfHref = `${API}/reports/admin-laporan/${kelas}${selectedIds.length > 0 ? `?package_ids=${selectedIds.join(",")}` : ""}`;
  const filterLabel = selectedIds.length === 0
    ? `Semua paket (${allPkgs.length})`
    : `${selectedIds.length} paket dipilih`;

  return (
    <div className="space-y-4">
      <Tabs value={kelas} onValueChange={setKelas} className="w-full">
        <TabsList>
          <TabsTrigger value="7" data-testid="tab-laporan-7">Kelas 7</TabsTrigger>
          <TabsTrigger value="8" data-testid="tab-laporan-8">Kelas 8</TabsTrigger>
          <TabsTrigger value="9" data-testid="tab-laporan-9">Kelas 9</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Label className="text-xs">Filter Paket:</Label>
          <Popover open={popOpen} onOpenChange={setPopOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-[380px] justify-between" data-testid="select-laporan-pkg">
                <span className="truncate">{filterLabel}</span>
                <BookOpen className="w-4 h-4 ml-2 shrink-0 opacity-60" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[380px] p-0" align="start">
              <div className="flex items-center justify-between px-3 py-2 border-b bg-slate-50">
                <span className="text-xs font-semibold text-slate-700">Pilih paket untuk dianalisis</span>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" className="h-6 text-[10px] px-2" onClick={selectAll} data-testid="btn-filter-all">Semua</Button>
                  <Button size="sm" variant="ghost" className="h-6 text-[10px] px-2" onClick={clearAll} data-testid="btn-filter-clear">Reset</Button>
                </div>
              </div>
              <div className="max-h-[300px] overflow-y-auto py-1">
                {allPkgs.length === 0 ? (
                  <div className="px-3 py-6 text-center text-xs text-slate-500">Belum ada paket yang diujikan</div>
                ) : allPkgs.map((p) => {
                  const checked = selectedIds.includes(p.package_id);
                  return (
                    <label key={p.package_id} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm" data-testid={`chk-pkg-${p.package_id}`}>
                      <Checkbox checked={checked} onCheckedChange={() => toggleId(p.package_id)} />
                      <span className="flex-1 truncate">{p.name}</span>
                      <span className="text-[10px] text-slate-500 shrink-0">{p.kelas}</span>
                    </label>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        </div>
        <a href={pdfHref} target="_blank" rel="noreferrer" data-testid={`btn-download-laporan-${kelas}`}>
          <Button style={{ background: "#8B1538" }} className="text-white">
            <Download className="w-4 h-4 mr-1.5" /> Download Laporan PDF (Kelas {kelas})
          </Button>
        </a>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {displayed.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm">
              Belum ada paket yang diujikan untuk Kelas {kelas}
            </div>
          ) : (
            <table className="w-full text-xs border-collapse" data-testid={`laporan-table-${kelas}`}>
              <thead>
                <tr style={{ background: "#0A2540" }} className="text-white">
                  <th rowSpan={2} className="border border-slate-300 p-2 w-10">No</th>
                  <th rowSpan={2} className="border border-slate-300 p-2 text-left">Nama Paket</th>
                  <th rowSpan={2} className="border border-slate-300 p-2 text-left">Mata Pelajaran</th>
                  <th rowSpan={2} className="border border-slate-300 p-2">Kelas</th>
                  <th colSpan={3} className="border border-slate-300 p-2" style={{ background: "#1E3A8A" }}>Literasi</th>
                  <th colSpan={3} className="border border-slate-300 p-2" style={{ background: "#065F46" }}>Numerasi</th>
                  <th colSpan={3} className="border border-slate-300 p-2" style={{ background: "#8B1538" }}>Nilai Akhir</th>
                </tr>
                <tr style={{ background: "#0A2540" }} className="text-white">
                  <th className="border border-slate-300 p-1">Tertinggi</th><th className="border border-slate-300 p-1">Terendah</th><th className="border border-slate-300 p-1">Rata-rata</th>
                  <th className="border border-slate-300 p-1">Tertinggi</th><th className="border border-slate-300 p-1">Terendah</th><th className="border border-slate-300 p-1">Rata-rata</th>
                  <th className="border border-slate-300 p-1">Tertinggi</th><th className="border border-slate-300 p-1">Terendah</th><th className="border border-slate-300 p-1">Rata-rata</th>
                </tr>
              </thead>
              <tbody>
                {displayed.map((p, i) => (
                  <tr key={p.package_id} className={i % 2 ? "bg-slate-50" : "bg-white"}>
                    <td className="border border-slate-300 p-2 text-center font-mono">{i + 1}</td>
                    <td className="border border-slate-300 p-2 font-medium">{p.name}</td>
                    <td className="border border-slate-300 p-2">{p.mata_pelajaran}</td>
                    <td className="border border-slate-300 p-2 text-center">{p.kelas}</td>
                    <td className="border border-slate-300 p-1 text-center">{fmt(p.stats.lit.max)}</td>
                    <td className="border border-slate-300 p-1 text-center">{fmt(p.stats.lit.min)}</td>
                    <td className="border border-slate-300 p-1 text-center font-semibold">{fmt(p.stats.lit.avg)}</td>
                    <td className="border border-slate-300 p-1 text-center">{fmt(p.stats.num.max)}</td>
                    <td className="border border-slate-300 p-1 text-center">{fmt(p.stats.num.min)}</td>
                    <td className="border border-slate-300 p-1 text-center font-semibold">{fmt(p.stats.num.avg)}</td>
                    <td className="border border-slate-300 p-1 text-center" style={{ background: "#FEF3C7" }}>{fmt(p.stats.akhir.max)}</td>
                    <td className="border border-slate-300 p-1 text-center" style={{ background: "#FEF3C7" }}>{fmt(p.stats.akhir.min)}</td>
                    <td className="border border-slate-300 p-1 text-center font-bold" style={{ background: "#FEF3C7", color: "#8B1538" }}>{fmt(p.stats.akhir.avg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {data?.overall && data.overall.count > 0 && (
        <Card className="border-l-4" style={{ borderLeftColor: "#8B1538" }}>
          <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><FileBarChart className="w-4 h-4" style={{ color: "#8B1538" }} /> Analisis Rata-rata Kelas {kelas} <Badge variant="outline">{data.overall.count} peserta</Badge></CardTitle></CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-3 gap-4">
              {[
                { label: "Literasi", data: data.overall.lit, color: "#1E3A8A" },
                { label: "Numerasi", data: data.overall.num, color: "#065F46" },
                { label: "Nilai Akhir", data: data.overall.akhir, color: "#8B1538" },
              ].map((g) => (
                <div key={g.label} className="rounded-md border border-slate-200 overflow-hidden">
                  <div className="px-3 py-2 text-white text-sm font-semibold" style={{ background: g.color }}>{g.label}</div>
                  <div className="p-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div><div className="text-slate-500">Tertinggi</div><div className="text-lg font-bold">{fmt(g.data.max)}</div></div>
                    <div><div className="text-slate-500">Terendah</div><div className="text-lg font-bold">{fmt(g.data.min)}</div></div>
                    <div><div className="text-slate-500">Rata-rata</div><div className="text-lg font-bold" style={{ color: g.color }}>{fmt(g.data.avg)}</div></div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function SettingsTab() {
  const { settings, refresh } = useSettings();
  const [f, setF] = useState({});
  useEffect(() => { setF(settings || {}); }, [settings]);
  const save = async () => {
    try { await api.put("/admin/settings", f); toast.success("Tersimpan"); refresh(); }
    catch (e) { toast.error("Gagal menyimpan"); }
  };
  return (
    <Card>
      <CardHeader><CardTitle className="text-base flex items-center gap-2"><Palette className="w-4 h-4" /> Kustomisasi & Identitas Sekolah</CardTitle></CardHeader>
      <CardContent className="space-y-6">
        <div>
          <Label className="text-xs uppercase tracking-wide text-slate-500">Identitas Aplikasi</Label>
          <div className="mt-2">
            <Label>Nama Aplikasi (tampil di header & login)</Label>
            <Input data-testid="input-app-name" value={f.app_name || ""} onChange={(e) => setF({...f, app_name: e.target.value})} placeholder="Asesmen Garuda" />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200">
          <Label className="text-xs uppercase tracking-wide text-slate-500 flex items-center gap-2"><ImageIcon className="w-3.5 h-3.5" /> Tampilan Halaman Login</Label>
          <div className="grid md:grid-cols-2 gap-4 mt-2">
            <div className="md:col-span-2">
              <Label>Logo Sekolah / Icon (upload PNG/JPG, tampil di header & KOP PDF)</Label>
              <ImageUpload value={f.logo_url || ""} onChange={(v) => setF({...f, logo_url: v})} testid="upload-logo" previewHeight="h-20" />
            </div>
            <div className="md:col-span-2">
              <Label>Gambar Sekolah / Hero (tampil di halaman login)</Label>
              <ImageUpload value={f.hero_image_url || ""} onChange={(v) => setF({...f, hero_image_url: v})} testid="upload-hero" previewHeight="h-32" />
            </div>
            <div><Label>Tagline (chip kecil di atas judul)</Label><Input value={f.hero_tagline || ""} onChange={(e) => setF({...f, hero_tagline: e.target.value})} placeholder="Sistem Asesmen Terintegrasi" /></div>
            <div><Label>Headline (judul besar)</Label><Input value={f.hero_headline || ""} onChange={(e) => setF({...f, hero_headline: e.target.value})} placeholder="Ujian sekolah yang rapi, aman, terpercaya." /></div>
            <div className="md:col-span-2"><Label>Sub-headline (deskripsi)</Label><Input value={f.hero_subheadline || ""} onChange={(e) => setF({...f, hero_subheadline: e.target.value})} placeholder="Kelola paket soal, pantau ujian secara realtime..." /></div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200">
          <Label className="text-xs uppercase tracking-wide text-slate-500">Identitas Sekolah</Label>
          <div className="grid md:grid-cols-2 gap-4 mt-2">
            <div><Label>Nama Sekolah</Label><Input data-testid="input-school-name" value={f.school_name || ""} onChange={(e) => setF({...f, school_name: e.target.value})} /></div>
            <div><Label>Alamat Sekolah</Label><Input value={f.school_address || ""} onChange={(e) => setF({...f, school_address: e.target.value})} /></div>
            <div><Label>Kota</Label><Input value={f.school_city || ""} onChange={(e) => setF({...f, school_city: e.target.value})} /></div>
            <div><Label>Nama Kepala Sekolah</Label><Input data-testid="input-principal" value={f.principal_name || ""} onChange={(e) => setF({...f, principal_name: e.target.value})} /></div>
            <div><Label>NIP Kepala Sekolah</Label><Input value={f.principal_nip || ""} onChange={(e) => setF({...f, principal_nip: e.target.value})} /></div>
            <div><Label className="flex items-center gap-1"><Mail className="w-3 h-3" /> Email Sekolah (untuk KOP)</Label><Input data-testid="input-email" type="email" value={f.email || ""} onChange={(e) => setF({...f, email: e.target.value})} placeholder="info@sekolah.sch.id" /></div>
            <div><Label className="flex items-center gap-1"><Globe className="w-3 h-3" /> Website Sekolah (untuk KOP)</Label><Input data-testid="input-website" value={f.website || ""} onChange={(e) => setF({...f, website: e.target.value})} placeholder="www.sekolah.sch.id" /></div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200">
          <Label className="text-xs uppercase tracking-wide text-slate-500">KOP Laporan</Label>
          <div className="grid md:grid-cols-2 gap-4 mt-2">
            <div><Label>Baris 1</Label><Input value={f.kop_line1 || ""} onChange={(e) => setF({...f, kop_line1: e.target.value})} placeholder="PEMERINTAH KABUPATEN ..." /></div>
            <div><Label>Baris 2</Label><Input value={f.kop_line2 || ""} onChange={(e) => setF({...f, kop_line2: e.target.value})} placeholder="DINAS PENDIDIKAN ..." /></div>
          </div>
        </div>
        <div className="pt-4 border-t border-slate-200">
          <Label className="text-xs uppercase tracking-wide text-slate-500">Tampilan Website</Label>
          <div className="grid md:grid-cols-3 gap-4 mt-2">
            <div><Label>Warna Primer</Label><Input type="color" value={f.primary_color || "#0A2540"} onChange={(e) => setF({...f, primary_color: e.target.value})} /></div>
            <div><Label>Warna Aksen</Label><Input type="color" value={f.accent_color || "#8B1538"} onChange={(e) => setF({...f, accent_color: e.target.value})} /></div>
            <div><Label>Font</Label>
              <Select value={f.font_family || "IBM Plex Sans"} onValueChange={(v) => setF({...f, font_family: v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="IBM Plex Sans">IBM Plex Sans</SelectItem>
                  <SelectItem value="Manrope">Manrope</SelectItem>
                  <SelectItem value="Merriweather">Merriweather</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <Button onClick={save} data-testid="btn-save-settings" className="w-full md:w-auto">Simpan Pengaturan</Button>
      </CardContent>
    </Card>
  );
}

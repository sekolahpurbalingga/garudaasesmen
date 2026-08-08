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
import { Users, Settings, FileSpreadsheet, Upload, Trash2, Plus, Download, Palette, Package } from "lucide-react";

export default function AdminPanel() {
  return (
    <Layout title="Panel Administrator">
      <Tabs defaultValue="settings" className="w-full">
        <TabsList className="mb-6">
          <TabsTrigger value="settings" data-testid="tab-admin-settings"><Settings className="w-4 h-4 mr-2" /> Pengaturan</TabsTrigger>
          <TabsTrigger value="users" data-testid="tab-admin-users"><Users className="w-4 h-4 mr-2" /> Pengguna</TabsTrigger>
          <TabsTrigger value="packages" data-testid="tab-admin-packages"><Package className="w-4 h-4 mr-2" /> Paket Soal</TabsTrigger>
        </TabsList>
        <TabsContent value="settings"><SettingsTab /></TabsContent>
        <TabsContent value="users"><UsersTab /></TabsContent>
        <TabsContent value="packages"><PackagesTab /></TabsContent>
      </Tabs>
    </Layout>
  );
}

function UsersTab() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({ username: "", password: "", name: "", role: "siswa", kelas: "" });
  const load = async () => setUsers((await api.get("/admin/users")).data);
  useEffect(() => { load(); }, []);
  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post("/admin/users", { ...form, kelas: form.kelas || null });
      toast.success("Pengguna ditambahkan"); setForm({ username: "", password: "", name: "", role: "siswa", kelas: "" }); load();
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
            {form.role === "siswa" && (<div><Label>Kelas</Label><Input value={form.kelas} onChange={(e) => setForm({...form, kelas: e.target.value})} placeholder="6A" /></div>)}
            <Button type="submit" className="w-full" data-testid="btn-create-user"><Plus className="w-4 h-4 mr-1" /> Tambah</Button>
          </form>
          <div className="mt-6 pt-4 border-t border-slate-200 space-y-2">
            <Label className="text-xs uppercase tracking-wide text-slate-500">Import Excel</Label>
            <div className="flex gap-2">
              <a href={`${API}/admin/users/template`} className="flex-1"><Button variant="outline" className="w-full" data-testid="btn-download-template"><Download className="w-4 h-4 mr-1" /> Template</Button></a>
              <label className="flex-1 cursor-pointer">
                <input type="file" accept=".xlsx" className="hidden" onChange={importXlsx} data-testid="input-import-users" />
                <div className="flex items-center justify-center h-9 rounded-md bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 px-4"><Upload className="w-4 h-4 mr-1" /> Upload</div>
              </label>
            </div>
          </div>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle className="text-base">Daftar Pengguna ({users.length})</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Username</TableHead><TableHead>Nama</TableHead><TableHead>Peran</TableHead><TableHead>Kelas</TableHead><TableHead className="text-right">Aksi</TableHead></TableRow></TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-mono text-xs">{u.username}</TableCell>
                  <TableCell>{u.name}</TableCell>
                  <TableCell><Badge className={`${roleColor[u.role]} text-white`}>{u.role}</Badge></TableCell>
                  <TableCell>{u.kelas || "-"}</TableCell>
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
        <div className="grid md:grid-cols-2 gap-4">
          <div><Label>Nama Sekolah</Label><Input data-testid="input-school-name" value={f.school_name || ""} onChange={(e) => setF({...f, school_name: e.target.value})} /></div>
          <div><Label>Alamat Sekolah</Label><Input value={f.school_address || ""} onChange={(e) => setF({...f, school_address: e.target.value})} /></div>
          <div><Label>Kota</Label><Input value={f.school_city || ""} onChange={(e) => setF({...f, school_city: e.target.value})} /></div>
          <div><Label>Nama Kepala Sekolah</Label><Input data-testid="input-principal" value={f.principal_name || ""} onChange={(e) => setF({...f, principal_name: e.target.value})} /></div>
          <div><Label>NIP Kepala Sekolah</Label><Input value={f.principal_nip || ""} onChange={(e) => setF({...f, principal_nip: e.target.value})} /></div>
          <div><Label>Logo URL</Label><Input value={f.logo_url || ""} onChange={(e) => setF({...f, logo_url: e.target.value})} placeholder="https://..." /></div>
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

# Asesmen Garuda (Asesmen SPENDAGA) — Product Requirements

## Original Problem
Website ujian sekolah profesional untuk Asesmen Nasional (ANBK-style) dengan 4 peran (Admin, Guru, Pengawas, Siswa), fokus Literasi & Numerasi.

## Architecture
- **Backend**: FastAPI + Motor (MongoDB) + PyJWT + bcrypt + reportlab + pandas/openpyxl
- **Frontend**: React 19 + TailwindCSS + Shadcn UI + sonner + lucide-react + react-router-dom
- **Auth**: JWT (Bearer via localStorage), roles: admin / guru / pengawas / siswa
- **PDF**: reportlab (backend) with KOP + colored tables + signatures + footer credit
- **Anti-cheat**: visibilitychange, blur, copy/paste, contextmenu, fullscreenchange → POST /violation + WebAudio beep

## User Personas
1. **Admin** — kontrol website, theming, KOP, import pengguna (+NIP), mata pelajaran, laporan hasil per kelas
2. **Guru** — buat/edit soal (landscape form + gambar), 5 bentuk soal (PG, Isian, Uraian, Benar/Salah, Checkbox), Excel import, jadwal, duplikat, rename, kirim ke guru lain, laporan nilai PDF
3. **Pengawas** — realtime monitor + notif kecurangan + kontrol per-siswa (stop/lanjutkan/hapus sesi)
4. **Siswa** — kerjakan soal dengan token 6 digit, autosave 120 detik, hasil PDF, overlay "dijeda"

## Bentuk Soal (5 tipe)
- Pilihan Ganda (PG) — kunci A/B/C/D
- Isian Singkat — kunci teks (case-insensitive)
- Uraian — dikoreksi manual oleh guru
- Benar / Salah — kunci "B" atau "S"
- Checkbox (pilih banyak) — kunci "A,C" (dipisah koma, urutan bebas)

## Implemented (2026-08-21)
- Full backend server.py (~1250 lines)
- Full frontend: Login, AdminPanel (6 tabs: Dashboard, Pengaturan, Pengguna, Mata Pelajaran, Paket Soal, Laporan Hasil), GuruPanel (card grid paket + landscape edit form), PengawasPanel (kontrol per-siswa), SiswaPanel, SiswaExam (paused overlay + beep + 120s autosave)
- Admin Laporan Hasil: sub-tabs Kelas 7/8/9, tabel warna dengan header grouped (Literasi/Numerasi/Nilai Akhir tiap Tertinggi/Terendah/Rata-rata), filter dropdown paket, analisis rata-rata, PDF landscape berwarna dengan KOP + tanda tangan
- Kirim paket ke guru lain (transfer ownership dropdown)
- Mata Pelajaran CRUD (admin) → dropdown otomatis saat guru buat paket
- Pengawas: pause / resume / delete sesi ujian per siswa
- Siswa: audio beep saat kecurangan + overlay saat sesi dipause

## Test Credentials
See `/app/memory/test_credentials.md`

## Backlog (P1/P2 — deferred)
- P1: WebSocket for true realtime pengawas notif (currently 5s polling)
- P1: Excel Import/Export end-to-end verification (pengguna + soal)
- P2: Auto-lock exam after X violations
- P2: Ranking siswa per kelas di dashboard Admin
- P2: Sertifikat digital PDF untuk top scorer bulanan
- P2: WhatsApp share hasil siswa ke ortu
- P2: Refactor server.py → split routers (auth/packages/exam/reports/admin)

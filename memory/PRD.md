# Asesmen Garuda — Product Requirements

## Original Problem
Website ujian sekolah profesional untuk Asesmen Nasional (ANBK-style) dengan 4 peran (Admin, Guru, Pengawas, Siswa), fokus Literasi & Numerasi. Nama: **Asesmen Garuda**.

## Architecture
- **Backend**: FastAPI + Motor (MongoDB) + PyJWT + bcrypt + reportlab + pandas/openpyxl
- **Frontend**: React 19 + TailwindCSS + Shadcn UI + sonner + lucide-react + react-router-dom
- **Auth**: JWT (Bearer via localStorage), roles: admin / guru / pengawas / siswa
- **PDF**: reportlab (backend) with KOP + signatures + footer credit
- **Anti-cheat**: visibilitychange, blur, copy/paste, contextmenu, fullscreenchange → POST /violation

## User Personas
1. **Admin (owner)** — kontrol website, theming, KOP, import pengguna, aktif/nonaktif/hapus paket
2. **Guru** — buat/edit soal (manual+Excel), jadwal, duplikat, laporan nilai PDF, koreksi manual
3. **Pengawas Kelas** — realtime monitor aktivitas + notifikasi kecurangan
4. **Siswa** — kerjakan soal dengan token 6 digit, auto-save 3 menit, hasil PDF

## Static Core Requirements (all met in MVP)
- Multi-role login (username/password JWT)
- Import Excel pengguna & soal (dengan template download)
- Manajemen paket: aktif/nonaktif/hapus, jadwal, duplikat, prosentase Lit/Num
- Editor soal: PG / isian singkat / uraian; edit per nomor
- Token 6 digit yang berganti tiap 60 menit
- Exam UI: nomor grid, tombol Sebelumnya/Ragu-ragu/Selanjutnya/Periksa Ulang/Kirim
- Auto-save tiap 3 menit; auto-submit saat waktu habis
- Anti-cheat detection + realtime notif ke pengawas
- Laporan PDF (nilai, jawaban, hasil siswa) dengan KOP, tanda tangan, tanggal, footer merah
- Grading otomatis + manual (uraian/isian) dengan clamp anti-inflasi

## Implemented (2026-02-08)
- Full backend server.py (~800 lines) — 27/27 pytest passing
- Full frontend: Login, AdminPanel (3 tabs), GuruPanel (packages+questions+sessions+reports), PengawasPanel (realtime), SiswaPanel, SiswaExam (timer+anti-cheat+autosave)
- Design: Deep Navy (#0A2540) + Burgundy (#8B1538) — "Institutional Trust"
- Fonts: Manrope (display), IBM Plex Sans (body), Merriweather (PDF KOP)
- Seeded: admin (sekolahpurbalingga@gmail.com), guru1, pengawas1, siswa1-3 (kelas 6A) + default settings

## Backlog (P1/P2 — deferred)
- P1: WebSocket for true realtime pengawas notif (currently 5s polling)
- P1: Rate limit login (brute-force lockout 5-fail/15min per playbook)
- P1: Chart visualisasi nilai per kelas / distribusi
- P2: Bank soal shared antar guru + tag/kategori
- P2: Multi-sekolah / multi-tenant
- P2: Notification email hasil via Resend
- P2: WhatsApp share hasil siswa ke ortu
- P2: Refactor server.py → split routers (auth/packages/exam/reports/admin)

## Test Credentials
See `/app/memory/test_credentials.md`

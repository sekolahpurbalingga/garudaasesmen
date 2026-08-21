import React, { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api, API } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { Clock, ChevronLeft, ChevronRight, HelpCircle, Send, CheckCircle2, FileDown, AlertTriangle } from "lucide-react";
import { Footer } from "@/components/Layout";

export default function SiswaExam() {
  const { sid } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [session, setSession] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({}); // qid -> {jawaban, ragu}
  const [idx, setIdx] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState(null);
  const [reviewMode, setReviewMode] = useState(false);
  const [violationAlert, setViolationAlert] = useState(null);
  const [violationCount, setViolationCount] = useState(0);
  const answersRef = useRef({});
  const submittedRef = useRef(false);

  // Load
  useEffect(() => {
    (async () => {
      try {
        const s = await api.get(`/exam/session/${sid}`);
        setSession(s.data); setAnswers(s.data.answers || {}); answersRef.current = s.data.answers || {};
        if (s.data.submitted) { setSubmitted(true); setResult(s.data); }
        const q = await api.get(`/packages/${s.data.package_id}/questions`);
        setQuestions(q.data);
      } catch { toast.error("Gagal memuat"); nav("/siswa"); }
    })();
  }, [sid, nav]);

  // Timer
  useEffect(() => {
    if (!session || submitted) return;
    const start = new Date(session.started_at).getTime();
    const dur = session.duration_min * 60 * 1000;
    const tick = () => {
      const left = Math.max(0, Math.floor((start + dur - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0 && !submittedRef.current) { doSubmit(true); }
    };
    tick(); const iv = setInterval(tick, 1000); return () => clearInterval(iv);
    // eslint-disable-next-line
  }, [session, submitted]);

  // Autosave every 120 seconds
  useEffect(() => {
    if (submitted) return;
    const iv = setInterval(async () => {
      try { await api.post(`/exam/session/${sid}/save`, { answers: answersRef.current }); toast.success("Jawaban tersimpan otomatis (120 detik)", { duration: 2000 }); } catch {}
    }, 120000);
    return () => clearInterval(iv);
  }, [sid, submitted]);

  // Poll session status (detect pengawas pause/resume) every 8 seconds
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (submitted) return;
    const check = async () => {
      try {
        const r = await api.get(`/exam/session/${sid}`);
        setPaused(!!r.data.paused);
        if (r.data.submitted && !submittedRef.current) {
          submittedRef.current = true; setSubmitted(true); setResult(r.data);
        }
      } catch {}
    };
    check();
    const iv = setInterval(check, 8000);
    return () => clearInterval(iv);
  }, [sid, submitted]);

  // Anti-cheat with audio beep
  const beep = useCallback(() => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square"; osc.frequency.value = 880;
      gain.gain.value = 0.25;
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start();
      // 2 quick beeps: 150ms on, 100ms off, 150ms on
      setTimeout(() => { osc.frequency.value = 660; }, 150);
      setTimeout(() => { osc.stop(); ctx.close(); }, 500);
    } catch {}
  }, []);
  useEffect(() => {
    if (submitted) return;
    const violate = (kind, detail = "") => {
      api.post(`/exam/session/${sid}/violation`, { session_id: sid, kind, detail }).catch(()=>{});
      setViolationCount((c) => c + 1);
      setViolationAlert({ kind, detail, at: new Date().toISOString() });
      beep();
    };
    const onVis = () => { if (document.hidden) violate("tab_switch", "user hid the tab"); };
    const onBlur = () => violate("blur", "window lost focus");
    const onCopy = (e) => { e.preventDefault(); violate("copy"); };
    const onPaste = (e) => { e.preventDefault(); violate("paste"); };
    const onContext = (e) => { e.preventDefault(); violate("right_click"); };
    const onFsChange = () => { if (!document.fullscreenElement) violate("fullscreen_exit"); };
    const onBefore = (e) => { e.preventDefault(); e.returnValue = ""; };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    document.addEventListener("copy", onCopy);
    document.addEventListener("paste", onPaste);
    document.addEventListener("contextmenu", onContext);
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("beforeunload", onBefore);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("contextmenu", onContext);
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("beforeunload", onBefore);
    };
  }, [sid, submitted]);

  const setAns = (qid, val) => {
    const next = { ...answers, [qid]: { ...(answers[qid] || {}), jawaban: val } };
    setAnswers(next); answersRef.current = next;
  };
  const toggleRagu = (qid) => {
    const next = { ...answers, [qid]: { ...(answers[qid] || {}), ragu: !(answers[qid]?.ragu) } };
    setAnswers(next); answersRef.current = next;
  };

  const doSubmit = useCallback(async (auto=false) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    try {
      await api.post(`/exam/session/${sid}/save`, { answers: answersRef.current });
      const r = await api.post(`/exam/session/${sid}/submit`);
      setSubmitted(true); setResult(r.data);
      toast.success(auto ? "Waktu habis, jawaban terkirim" : "Jawaban terkirim");
    } catch { toast.error("Gagal mengirim"); submittedRef.current = false; }
  }, [sid]);

  if (!session || questions.length === 0) return <div className="min-h-screen flex items-center justify-center">Memuat...</div>;

  const answeredCount = questions.filter((q) => (answers[q.id]?.jawaban || "").length > 0).length;
  const allAnswered = answeredCount === questions.length;
  const cur = questions[idx];
  const timeExpired = remaining === 0;

  if (submitted && result) {
    const nl = result.nilai_literasi || 0, nn = result.nilai_numerasi || 0, na = result.nilai_akhir || 0;
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <div className="max-w-2xl mx-auto pt-16 px-6 w-full">
          <Card className="border-emerald-200">
            <CardContent className="py-10 text-center">
              <CheckCircle2 className="w-16 h-16 mx-auto text-emerald-600 mb-4" />
              <h1 className="font-display text-3xl font-bold mb-1">Asesmen Selesai</h1>
              <p className="text-slate-500 mb-8">Terima kasih, {user?.name}. Berikut nilai Anda:</p>
              <div className="grid grid-cols-3 gap-4 mb-8">
                <div className="p-4 rounded-md bg-slate-50 border border-slate-200"><div className="text-xs text-slate-500 uppercase">Literasi</div><div className="text-3xl font-bold" style={{ color: "#0A2540" }}>{nl.toFixed(1)}</div></div>
                <div className="p-4 rounded-md bg-slate-50 border border-slate-200"><div className="text-xs text-slate-500 uppercase">Numerasi</div><div className="text-3xl font-bold" style={{ color: "#0A2540" }}>{nn.toFixed(1)}</div></div>
                <div className="p-4 rounded-md border-2" style={{ borderColor: "#8B1538" }}><div className="text-xs uppercase" style={{ color: "#8B1538" }}>Nilai Akhir</div><div className="text-3xl font-bold" style={{ color: "#8B1538" }}>{na.toFixed(1)}</div></div>
              </div>
              <div className="flex gap-3 justify-center">
                <Button variant="outline" onClick={() => nav("/siswa")}>Kembali ke Beranda</Button>
              </div>
            </CardContent>
          </Card>
        </div>
        <Footer />
      </div>
    );
  }

  const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = String(remaining % 60).padStart(2, "0");
  const timeUrgent = remaining < 300;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col exam-lock">
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/95 border-b border-slate-200">
        <div className="max-w-[1400px] mx-auto px-6 py-3 flex items-center gap-4">
          <div>
            <div className="font-display font-bold text-sm">Asesmen Garuda</div>
            <div className="text-[11px] text-slate-500">{user?.name} · {user?.kelas}</div>
          </div>
          <div className="flex-1" />
          <div className={`px-4 py-2 rounded-md font-mono font-bold text-xl flex items-center gap-2 ${timeUrgent ? "bg-red-100 text-red-700 animate-pulse" : "bg-slate-100 text-slate-800"}`} data-testid="exam-timer">
            <Clock className="w-4 h-4" /> {mm}:{ss}
          </div>
          <Badge variant="secondary">{answeredCount} / {questions.length} terjawab</Badge>
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] mx-auto w-full px-6 py-6 grid lg:grid-cols-[1fr_280px] gap-6">
        <div>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-2 mb-4">
                <Badge>No {cur.nomor}</Badge>
                <Badge variant="outline">{cur.kelompok}</Badge>
                <Badge variant="secondary">{cur.bentuk === "pg" ? "Pilihan Ganda" : cur.bentuk === "isian" ? "Isian Singkat" : cur.bentuk === "uraian" ? "Uraian" : cur.bentuk === "benar_salah" ? "Benar/Salah" : cur.bentuk === "checkbox" ? "Checkbox" : cur.bentuk}</Badge>
                {answers[cur.id]?.ragu && <Badge className="bg-amber-500">Ragu-ragu</Badge>}
              </div>
              <div className="prose max-w-none mb-4 text-slate-800 whitespace-pre-wrap">{cur.teks}</div>
              {cur.image_url && <img src={cur.image_url} alt="soal" className="max-h-72 rounded-md border border-slate-200 mb-4 bg-slate-50" />}

              {cur.bentuk === "pg" && (
                <div className="space-y-2">
                  {["A", "B", "C", "D"].map((letter) => {
                    const text = cur[`pilihan_${letter.toLowerCase()}`];
                    const img = cur[`pilihan_${letter.toLowerCase()}_image`];
                    if (!text && !img) return null;
                    const selected = answers[cur.id]?.jawaban === letter;
                    return (
                      <button key={letter} onClick={() => setAns(cur.id, letter)} data-testid={`opt-${letter}`}
                        className={`w-full text-left p-3 rounded-md border-2 transition-colors flex items-start gap-3 ${selected ? "border-slate-900 bg-slate-50" : "border-slate-200 hover:border-slate-400"}`}>
                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full border-2 font-bold text-sm shrink-0"
                              style={{ borderColor: selected ? "#0A2540" : "#cbd5e1", background: selected ? "#0A2540" : "white", color: selected ? "white" : "#334155" }}>{letter}</span>
                        <div className="flex-1 space-y-2">
                          {text && <div>{text}</div>}
                          {img && <img src={img} alt={`pilihan-${letter}`} className="max-h-40 rounded border border-slate-200 bg-white" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              {cur.bentuk === "benar_salah" && (
                <div className="grid grid-cols-2 gap-3">
                  {[{k:"B",label:"BENAR",color:"#059669"},{k:"S",label:"SALAH",color:"#DC2626"}].map(({k,label,color}) => {
                    const selected = answers[cur.id]?.jawaban === k;
                    return (
                      <button key={k} onClick={() => setAns(cur.id, k)} data-testid={`opt-${k}`}
                        className={`p-6 rounded-md border-2 font-bold text-lg transition-all ${selected ? "text-white" : "hover:border-slate-400"}`}
                        style={{ borderColor: selected ? color : "#cbd5e1", background: selected ? color : "white" }}>
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
              {cur.bentuk === "checkbox" && (
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 mb-2 italic">Pilih semua jawaban yang benar (bisa lebih dari satu)</div>
                  {["A","B","C","D"].map((letter) => {
                    const text = cur[`pilihan_${letter.toLowerCase()}`];
                    const img = cur[`pilihan_${letter.toLowerCase()}_image`];
                    if (!text && !img) return null;
                    const arr = (answers[cur.id]?.jawaban || "").split(",").filter(Boolean);
                    const selected = arr.includes(letter);
                    const toggle = () => {
                      const next = selected ? arr.filter((x) => x !== letter) : [...arr, letter];
                      setAns(cur.id, next.sort().join(","));
                    };
                    return (
                      <button key={letter} onClick={toggle} data-testid={`opt-cb-${letter}`}
                        className={`w-full text-left p-3 rounded-md border-2 transition-colors flex items-start gap-3 ${selected ? "border-slate-900 bg-slate-50" : "border-slate-200 hover:border-slate-400"}`}>
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded border-2 font-bold text-xs shrink-0"
                              style={{ borderColor: selected ? "#0A2540" : "#cbd5e1", background: selected ? "#0A2540" : "white", color: selected ? "white" : "#334155" }}>{selected ? "✓" : letter}</span>
                        <div className="flex-1 space-y-2">
                          {text && <div>{text}</div>}
                          {img && <img src={img} alt={`pilihan-${letter}`} className="max-h-40 rounded border border-slate-200 bg-white" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              {cur.bentuk === "isian" && (
                <Input value={answers[cur.id]?.jawaban || ""} onChange={(e) => setAns(cur.id, e.target.value)} placeholder="Ketik jawaban singkat..." data-testid="input-answer-isian" className="text-base" />
              )}
              {cur.bentuk === "uraian" && (
                <Textarea rows={8} value={answers[cur.id]?.jawaban || ""} onChange={(e) => setAns(cur.id, e.target.value)} placeholder="Uraikan jawaban Anda..." data-testid="input-answer-uraian" />
              )}
            </CardContent>
          </Card>
          <div className="mt-4 flex items-center justify-between">
            <Button variant="outline" disabled={idx === 0} onClick={() => setIdx((i) => i - 1)} data-testid="btn-prev">
              <ChevronLeft className="w-4 h-4 mr-1" /> Sebelumnya
            </Button>
            <Button variant="outline" onClick={() => toggleRagu(cur.id)} data-testid="btn-ragu"
              className={answers[cur.id]?.ragu ? "border-amber-500 text-amber-700" : ""}>
              <HelpCircle className="w-4 h-4 mr-1" /> Ragu-ragu
            </Button>
            {idx < questions.length - 1 ? (
              <Button onClick={() => setIdx((i) => i + 1)} data-testid="btn-next">
                Selanjutnya <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            ) : allAnswered ? (
              timeExpired || reviewMode ? (
                <Button style={{ background: "#8B1538" }} className="text-white" onClick={() => doSubmit(false)} data-testid="btn-submit">
                  <Send className="w-4 h-4 mr-1" /> Kirim
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => { setReviewMode(true); setIdx(0); toast.info("Silakan periksa jawaban dari nomor 1. Klik 'Kirim' pada halaman terakhir untuk mengirim."); }} data-testid="btn-review">
                  Periksa Ulang
                </Button>
              )
            ) : (
              <Button disabled>Isi semua soal</Button>
            )}
          </div>
        </div>

        <aside>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs uppercase tracking-wide text-slate-500 mb-3">Navigasi Soal</div>
              <div className="grid grid-cols-5 gap-1.5">
                {questions.map((q, i) => {
                  const a = answers[q.id];
                  const filled = a?.jawaban;
                  const ragu = a?.ragu;
                  const active = i === idx;
                  let bg = "bg-white", border = "border-slate-300", color = "text-slate-700";
                  if (filled) { bg = "bg-emerald-600"; border = "border-emerald-600"; color = "text-white"; }
                  if (ragu) { bg = "bg-amber-500"; border = "border-amber-500"; color = "text-white"; }
                  if (active) border = "border-slate-900 ring-2 ring-slate-900";
                  return (
                    <button key={q.id} onClick={() => setIdx(i)} data-testid={`nav-q-${q.nomor}`}
                      className={`q-tile h-9 rounded border-2 text-xs font-bold ${bg} ${border} ${color}`}>{q.nomor}</button>
                  );
                })}
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200 space-y-1 text-[11px]">
                <div className="flex items-center gap-2"><div className="w-3 h-3 bg-emerald-600 rounded-sm" /> Terjawab</div>
                <div className="flex items-center gap-2"><div className="w-3 h-3 bg-amber-500 rounded-sm" /> Ragu-ragu</div>
                <div className="flex items-center gap-2"><div className="w-3 h-3 bg-white border border-slate-400 rounded-sm" /> Belum</div>
              </div>
              {allAnswered && !timeExpired && !reviewMode && (
                <Button className="w-full mt-4" variant="secondary" onClick={() => { setReviewMode(true); setIdx(0); toast.info("Silakan periksa jawaban dari nomor 1"); }} data-testid="btn-review-side">Periksa Ulang</Button>
              )}
              {(timeExpired || (reviewMode && allAnswered)) && (
                <Button className="w-full mt-4 text-white" style={{ background: "#8B1538" }} onClick={() => doSubmit(false)} data-testid="btn-submit-side">
                  <Send className="w-4 h-4 mr-1" /> Kirim Sekarang
                </Button>
              )}
            </CardContent>
          </Card>
        </aside>
      </main>

      <Dialog open={reviewing} onOpenChange={setReviewing}>
        <DialogContent>
          <DialogHeader><DialogTitle className="flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-amber-500" /> Konfirmasi Kirim</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-600">Yakin ingin mengirim jawaban sekarang? Jawaban tidak dapat diubah setelah dikirim.</p>
          <div className="flex gap-2 mt-4">
            <Button variant="outline" className="flex-1" onClick={() => setReviewing(false)}>Batal</Button>
            <Button className="flex-1 text-white" style={{ background: "#8B1538" }} onClick={() => { setReviewing(false); doSubmit(false); }} data-testid="btn-submit-confirm">
              <Send className="w-4 h-4 mr-1" /> Ya, Kirim
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Paused overlay - blocks all interaction when pengawas pauses */}
      {paused && (
        <div className="fixed inset-0 z-[100] bg-slate-900/85 backdrop-blur-sm flex items-center justify-center p-6" data-testid="paused-overlay">
          <div className="max-w-md w-full bg-white rounded-lg shadow-2xl p-8 text-center border-4" style={{ borderColor: "#F59E0B" }}>
            <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center mb-4" style={{ background: "#FEF3C7" }}>
              <Clock className="w-9 h-9" style={{ color: "#B45309" }} />
            </div>
            <h2 className="font-display text-2xl font-extrabold mb-2" style={{ color: "#B45309" }}>Ujian Dihentikan Sementara</h2>
            <p className="text-slate-700 text-sm">Pengawas kelas telah menghentikan asesmen ini sementara. Silakan tunggu sampai pengawas melanjutkan sesi.</p>
            <div className="mt-4 text-xs text-slate-500">Timer & autosave dinonaktifkan sampai sesi dilanjutkan.</div>
          </div>
        </div>
      )}

      {/* Cheating warning modal — big, centered */}
      <Dialog open={!!violationAlert} onOpenChange={(o) => { if (!o) setViolationAlert(null); }}>
        <DialogContent className="max-w-lg border-4" style={{ borderColor: "#DC2626" }} data-testid="violation-modal">
          <div className="text-center py-4">
            <div className="w-20 h-20 rounded-full mx-auto flex items-center justify-center mb-4 animate-pulse" style={{ background: "#FEE2E2" }}>
              <AlertTriangle className="w-12 h-12" style={{ color: "#DC2626" }} />
            </div>
            <h2 className="font-display text-2xl font-extrabold mb-2" style={{ color: "#DC2626" }}>
              PERINGATAN KECURANGAN!
            </h2>
            <p className="text-sm font-semibold text-slate-800 mb-3">
              Anda terdeteksi melakukan: <span className="font-bold" style={{ color: "#DC2626" }}>
                {({ tab_switch: "Berpindah Tab / Aplikasi", blur: "Keluar Fokus Halaman", copy: "Menyalin Konten", paste: "Menempel Konten", right_click: "Klik Kanan Mouse", fullscreen_exit: "Keluar Layar Penuh" })[violationAlert?.kind] || violationAlert?.kind}
              </span>
            </p>
            <div className="p-4 rounded-md text-left text-sm mb-4" style={{ background: "#FEF2F2", border: "1px solid #FECACA" }}>
              <p className="font-bold mb-2" style={{ color: "#991B1B" }}>DILARANG melakukan tindakan ini!</p>
              <p className="text-slate-700 leading-relaxed">
                Setiap pelanggaran <b>tercatat otomatis</b> dan langsung dilaporkan ke <b>guru & pengawas kelas</b>.
                Pelanggaran berulang dapat menyebabkan asesmen Anda <b>dibatalkan</b>. Fokuslah pada pengerjaan
                soal Anda tanpa berpindah halaman atau membuka aplikasi lain.
              </p>
            </div>
            <div className="text-xs text-slate-500 mb-4">Total pelanggaran Anda: <span className="font-bold text-red-600">{violationCount}x</span></div>
            <Button onClick={() => setViolationAlert(null)} data-testid="btn-understand"
              className="w-full h-11 text-white font-semibold" style={{ background: "#DC2626" }}>
              Saya Mengerti dan Berjanji Tidak Mengulangi
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
}

import React, { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Upload, X, Link2, ImagePlus } from "lucide-react";
import { toast } from "sonner";

export default function ImageUpload({ value, onChange, previewHeight = "h-24", placeholder = "https:// atau upload gambar", testid = "img-upload", allowUrl = true, compact = false }) {
  const [urlMode, setUrlMode] = useState(false);
  const ref = useRef();
  const [busy, setBusy] = useState(false);

  const handleFile = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    if (f.size > 800 * 1024) { toast.error("Ukuran gambar maks 800KB"); return; }
    if (!f.type.startsWith("image/")) { toast.error("Harus file gambar"); return; }
    setBusy(true);
    const reader = new FileReader();
    reader.onload = () => { onChange(reader.result); setBusy(false); };
    reader.onerror = () => { toast.error("Gagal baca file"); setBusy(false); };
    reader.readAsDataURL(f);
  };

  return (
    <div className="space-y-1.5">
      {value ? (
        <div className="relative inline-block">
          <img src={value} alt="preview" className={`${previewHeight} rounded-md border border-slate-200 object-contain bg-slate-50`} />
          <button type="button" onClick={() => onChange("")} data-testid={`${testid}-clear`}
            className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center shadow hover:bg-red-700">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className={`${compact ? "" : "border border-dashed border-slate-300 rounded-md p-3 bg-slate-50"} flex items-center gap-2`}>
          <input type="file" ref={ref} accept="image/*" className="hidden" onChange={handleFile} data-testid={`${testid}-file`} />
          <Button type="button" variant="outline" size="sm" onClick={() => ref.current?.click()} disabled={busy} data-testid={`${testid}-upload`}>
            <Upload className="w-3.5 h-3.5 mr-1" /> {busy ? "Memuat..." : "Upload"}
          </Button>
          {allowUrl && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setUrlMode((v) => !v)}>
              <Link2 className="w-3.5 h-3.5 mr-1" /> URL
            </Button>
          )}
          {!compact && <span className="text-[11px] text-slate-500">Maks 800KB</span>}
        </div>
      )}
      {urlMode && !value && (
        <Input value="" onChange={(e) => onChange(e.target.value)} placeholder={placeholder} data-testid={`${testid}-url`} className="text-xs" />
      )}
    </div>
  );
}

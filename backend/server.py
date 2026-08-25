from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import io
import uuid
import random
import string
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Any

import bcrypt
import jwt
import pandas as pd
from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, ConfigDict
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.lib.units import cm
from reportlab.lib import colors
from reportlab.platypus import Table, TableStyle

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ---------- DB ----------
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

# ---------- Auth ----------
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = "HS256"

def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()

def verify_password(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False

def create_access_token(user_id: str, role: str, username: str) -> str:
    payload = {
        "sub": user_id, "role": role, "username": username,
        "exp": datetime.now(timezone.utc) + timedelta(hours=12),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(401, "Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user

def require_role(*roles):
    async def _check(user=Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(403, f"Requires role: {roles}")
        return user
    return _check

# ---------- Models ----------
class LoginIn(BaseModel):
    username: str
    password: str

class UserOut(BaseModel):
    id: str
    username: str
    name: str
    role: str
    kelas: Optional[str] = None

class UserCreate(BaseModel):
    username: str
    password: str
    name: str
    role: str  # admin | guru | pengawas | siswa
    kelas: Optional[str] = None
    nip: Optional[str] = None

class SettingsIn(BaseModel):
    app_name: Optional[str] = None
    school_name: Optional[str] = None
    school_address: Optional[str] = None
    school_city: Optional[str] = None
    principal_name: Optional[str] = None
    principal_nip: Optional[str] = None
    logo_url: Optional[str] = None
    primary_color: Optional[str] = None
    accent_color: Optional[str] = None
    font_family: Optional[str] = None
    kop_line1: Optional[str] = None
    kop_line2: Optional[str] = None
    kop_line3: Optional[str] = None
    email: Optional[str] = None
    website: Optional[str] = None
    hero_headline: Optional[str] = None
    hero_subheadline: Optional[str] = None
    hero_image_url: Optional[str] = None
    hero_tagline: Optional[str] = None

class QuestionIn(BaseModel):
    kelompok: str  # Literasi | Numerasi
    bentuk: str    # pg | isian | uraian
    nomor: int
    teks: str
    image_url: Optional[str] = ""
    pilihan_a: Optional[str] = ""
    pilihan_a_image: Optional[str] = ""
    pilihan_b: Optional[str] = ""
    pilihan_b_image: Optional[str] = ""
    pilihan_c: Optional[str] = ""
    pilihan_c_image: Optional[str] = ""
    pilihan_d: Optional[str] = ""
    pilihan_d_image: Optional[str] = ""
    kunci: Optional[str] = ""
    score: float = 1.0

class PackageIn(BaseModel):
    name: Optional[str] = None
    mata_pelajaran: str
    kelas: str
    durasi_menit: int = 60
    persen_literasi: float = 50.0
    persen_numerasi: float = 50.0
    jadwal_mulai: Optional[str] = None  # ISO
    jadwal_selesai: Optional[str] = None
    status: str = "nonaktif"  # aktif | nonaktif

class AnswerIn(BaseModel):
    question_id: str
    jawaban: str = ""
    ragu: bool = False

class ViolationIn(BaseModel):
    session_id: str
    kind: str  # tab_switch | fullscreen_exit | copy | paste | right_click | blur
    detail: Optional[str] = ""

# ---------- Utils ----------
def now_iso():
    return datetime.now(timezone.utc).isoformat()

def gen_token_6():
    return "".join(random.choices(string.digits, k=6))

# ---------- App ----------
app = FastAPI(title="Asesmen Garuda API")
api = APIRouter(prefix="/api")

# ---------- Auth Endpoints ----------
@api.post("/auth/login")
async def login(body: LoginIn, response: Response):
    u = await db.users.find_one({"username": body.username.lower().strip()})
    if not u or not verify_password(body.password, u["password_hash"]):
        raise HTTPException(401, "Username atau password salah")
    token = create_access_token(u["id"], u["role"], u["username"])
    response.set_cookie("access_token", token, httponly=True, secure=True, samesite="none", max_age=43200, path="/")
    return {
        "user": {"id": u["id"], "username": u["username"], "name": u["name"], "role": u["role"], "kelas": u.get("kelas")},
        "token": token,
    }

@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user

@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}

# ---------- Public Settings ----------
@api.get("/settings")
async def get_settings():
    s = await db.settings.find_one({"id": "global"}, {"_id": 0}) or {}
    s.pop("id", None)
    return s

@api.get("/announcements")
async def announcements():
    pkgs = await db.packages.find({"status": "aktif"}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return [{
        "name": p["name"], "mata_pelajaran": p["mata_pelajaran"], "kelas": p["kelas"],
        "durasi_menit": p["durasi_menit"], "jadwal_mulai": p.get("jadwal_mulai"),
        "jadwal_selesai": p.get("jadwal_selesai"),
    } for p in pkgs]

# ---------- Admin Dashboard ----------
@api.get("/admin/dashboard")
async def admin_dashboard(user=Depends(require_role("admin"))):
    guru = await db.users.count_documents({"role": "guru"})
    pengawas = await db.users.count_documents({"role": "pengawas"})
    siswa = await db.users.count_documents({"role": "siswa"})
    admin_c = await db.users.count_documents({"role": "admin"})
    total_pkg = await db.packages.count_documents({})
    pkg_aktif = await db.packages.count_documents({"status": "aktif"})
    pkg_nonaktif = await db.packages.count_documents({"status": "nonaktif"})
    total_soal = await db.questions.count_documents({})
    # siswa per kelas
    pipeline = [{"$match": {"role": "siswa", "kelas": {"$nin": [None, ""]}}},
                {"$group": {"_id": "$kelas", "count": {"$sum": 1}}},
                {"$sort": {"_id": 1}}]
    per_kelas = [{"kelas": doc["_id"], "count": doc["count"]} async for doc in db.users.aggregate(pipeline)]
    # Pengawas aktif (updated in last 5 min)
    from datetime import timedelta as _td
    cutoff = (datetime.now(timezone.utc) - _td(minutes=5)).isoformat()
    pengawas_docs = await db.users.find({"role": "pengawas"}, {"_id": 0, "password_hash": 0}).to_list(200)
    pkg_ids = list({u.get("watching_package_id") for u in pengawas_docs if u.get("watching_package_id")})
    pkgs_map = {p["id"]: p async for p in db.packages.find({"id": {"$in": pkg_ids}}, {"_id": 0})}
    pengawas_aktif = []
    for u in pengawas_docs:
        wpid = u.get("watching_package_id"); wat = u.get("watching_at")
        aktif = bool(wat and wat >= cutoff)
        pkg = pkgs_map.get(wpid) if wpid else None
        pengawas_aktif.append({
            "id": u["id"], "name": u["name"], "username": u["username"],
            "aktif": aktif, "watching_package": pkg.get("name") if pkg else None,
            "watching_kelas": pkg.get("kelas") if pkg else None,
            "watching_at": wat,
        })
    pengawas_aktif.sort(key=lambda x: (not x["aktif"], x["name"]))
    return {
        "counts": {"guru": guru, "pengawas": pengawas, "siswa": siswa, "admin": admin_c,
                   "total_paket": total_pkg, "paket_aktif": pkg_aktif, "paket_nonaktif": pkg_nonaktif,
                   "total_soal": total_soal, "pengawas_aktif": sum(1 for x in pengawas_aktif if x["aktif"])},
        "siswa_per_kelas": per_kelas,
        "pengawas_list": pengawas_aktif,
    }

# ---------- Guru Class Analytics ----------
@api.get("/guru/class-analytics")
async def guru_class_analytics(user=Depends(require_role("guru", "admin"))):
    q = {"created_by": user["id"]} if user["role"] == "guru" else {}
    pkgs = await db.packages.find(q, {"_id": 0}).to_list(500)
    pids = [p["id"] for p in pkgs]
    sessions = await db.exam_sessions.find({"package_id": {"$in": pids}, "submitted": True}, {"_id": 0}).to_list(2000)
    # Group by kelas
    bykls = {}
    for s in sessions:
        kls = s.get("kelas") or "Tanpa Kelas"
        if kls not in bykls: bykls[kls] = {"lit": [], "num": [], "akhir": [], "count": 0}
        bykls[kls]["lit"].append(s.get("nilai_literasi", 0))
        bykls[kls]["num"].append(s.get("nilai_numerasi", 0))
        bykls[kls]["akhir"].append(s.get("nilai_akhir", 0))
        bykls[kls]["count"] += 1
    result = []
    for kls, v in sorted(bykls.items()):
        n = max(1, len(v["lit"]))
        result.append({
            "kelas": kls,
            "avg_literasi": sum(v["lit"]) / n,
            "avg_numerasi": sum(v["num"]) / n,
            "avg_akhir": sum(v["akhir"]) / n,
            "count": v["count"],
        })
    return result

# ---------- Admin ----------
@api.put("/admin/settings")
async def update_settings(body: SettingsIn, user=Depends(require_role("admin"))):
    data = {k: v for k, v in body.model_dump().items() if v is not None}
    data["updated_at"] = now_iso()
    await db.settings.update_one({"id": "global"}, {"$set": data}, upsert=True)
    s = await db.settings.find_one({"id": "global"}, {"_id": 0})
    s.pop("id", None)
    return s

@api.get("/admin/users")
async def list_users(user=Depends(require_role("admin"))):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(2000)
    return users

@api.post("/admin/users")
async def create_user(body: UserCreate, user=Depends(require_role("admin"))):
    body.username = body.username.lower().strip()
    if body.role not in ("admin", "guru", "pengawas", "siswa"):
        raise HTTPException(400, "Role tidak valid")
    if await db.users.find_one({"username": body.username}):
        raise HTTPException(400, "Username sudah dipakai")
    doc = {
        "id": str(uuid.uuid4()),
        "username": body.username,
        "password_hash": hash_password(body.password),
        "name": body.name,
        "role": body.role,
        "kelas": body.kelas,
        "nip": body.nip,
        "created_at": now_iso(),
    }
    await db.users.insert_one(doc)
    doc.pop("password_hash", None); doc.pop("_id", None); return doc

@api.delete("/admin/users/{user_id}")
async def delete_user(user_id: str, user=Depends(require_role("admin"))):
    if user_id == user["id"]:
        raise HTTPException(400, "Tidak boleh hapus diri sendiri")
    await db.users.delete_one({"id": user_id})
    return {"ok": True}

@api.post("/admin/users/import")
async def import_users(file: UploadFile = File(...), user=Depends(require_role("admin"))):
    content = await file.read()
    try:
        df = pd.read_excel(io.BytesIO(content))
    except Exception as e:
        raise HTTPException(400, f"Gagal baca Excel: {e}")
    required = {"username", "password", "name", "role"}
    if not required.issubset({c.lower() for c in df.columns}):
        raise HTTPException(400, f"Kolom wajib: {required}")
    df.columns = [c.lower() for c in df.columns]
    created, skipped = 0, 0
    for _, row in df.iterrows():
        uname = str(row["username"]).lower().strip()
        if not uname or uname == "nan":
            continue
        if await db.users.find_one({"username": uname}):
            skipped += 1; continue
        doc = {
            "id": str(uuid.uuid4()),
            "username": uname,
            "password_hash": hash_password(str(row["password"])),
            "name": str(row["name"]),
            "role": str(row["role"]).lower().strip(),
            "kelas": str(row["kelas"]) if "kelas" in df.columns and pd.notna(row.get("kelas")) else None,
            "nip": str(row["nip"]) if "nip" in df.columns and pd.notna(row.get("nip")) else None,
            "created_at": now_iso(),
        }
        await db.users.insert_one(doc); created += 1
    return {"created": created, "skipped": skipped}

@api.get("/admin/users/export")
async def export_users(user=Depends(require_role("admin"))):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(5000)
    rows = [{"Username": u.get("username"), "Nama": u.get("name"), "Peran": u.get("role"),
             "Kelas": u.get("kelas") or "", "NIP": u.get("nip") or "",
             "Dibuat": u.get("created_at", "")[:10]} for u in users]
    df = pd.DataFrame(rows)
    buf = io.BytesIO(); df.to_excel(buf, index=False); buf.seek(0)
    return StreamingResponse(buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=daftar_pengguna.xlsx"})

@api.get("/admin/users/template")
async def users_template():
    df = pd.DataFrame([
        {"username": "guru2", "password": "pass123", "name": "Contoh Guru", "role": "guru", "kelas": "", "nip": "197901012005011002"},
        {"username": "siswa2", "password": "pass123", "name": "Contoh Siswa", "role": "siswa", "kelas": "7A", "nip": ""},
    ])
    buf = io.BytesIO(); df.to_excel(buf, index=False); buf.seek(0)
    return StreamingResponse(buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=template_pengguna.xlsx"})

# ---------- Mata Pelajaran ----------
@api.get("/mata-pelajaran")
async def list_mapel(user=Depends(get_current_user)):
    items = await db.mata_pelajaran.find({}, {"_id": 0}).sort("name", 1).to_list(500)
    return items

@api.post("/admin/mata-pelajaran")
async def create_mapel(name: str = Form(...), user=Depends(require_role("admin"))):
    name = name.strip()
    if not name: raise HTTPException(400, "Nama tidak boleh kosong")
    if await db.mata_pelajaran.find_one({"name": name}):
        raise HTTPException(400, "Mata pelajaran sudah ada")
    doc = {"id": str(uuid.uuid4()), "name": name, "created_at": now_iso()}
    await db.mata_pelajaran.insert_one(doc); doc.pop("_id", None); return doc

@api.delete("/admin/mata-pelajaran/{mid}")
async def delete_mapel(mid: str, user=Depends(require_role("admin"))):
    r = await db.mata_pelajaran.delete_one({"id": mid})
    if r.deleted_count == 0: raise HTTPException(404, "Tidak ditemukan")
    return {"ok": True}

# ---------- Packages (shared admin/guru) ----------
@api.get("/packages")
async def list_packages(user=Depends(get_current_user)):
    q = {}
    if user["role"] == "guru":
        q = {"created_by": user["id"]}
    elif user["role"] == "siswa":
        q = {"status": "aktif", "kelas": user.get("kelas")}
    elif user["role"] == "pengawas":
        q = {"status": "aktif"}
    pkgs = await db.packages.find(q, {"_id": 0}).to_list(500)
    return pkgs

@api.post("/packages")
async def create_package(body: PackageIn, user=Depends(require_role("guru", "admin"))):
    doc = body.model_dump()
    if not doc.get("name"):
        doc["name"] = f"{doc['mata_pelajaran']} - Kelas {doc['kelas']}"
    doc["id"] = str(uuid.uuid4())
    doc["created_by"] = user["id"]
    doc["created_by_name"] = user["name"]
    doc["created_at"] = now_iso()
    doc["token"] = gen_token_6()
    doc["token_rotated_at"] = now_iso()
    result = await db.packages.insert_one(doc); doc.pop("_id", None)
    return {k: v for k, v in doc.items() if k != "_id"}

@api.put("/packages/{pid}")
async def update_package(pid: str, body: PackageIn, user=Depends(require_role("guru", "admin"))):
    await db.packages.update_one({"id": pid}, {"$set": body.model_dump()})
    p = await db.packages.find_one({"id": pid}, {"_id": 0}); return p

@api.patch("/packages/{pid}/rename")
async def rename_package(pid: str, name: str = Form(...), user=Depends(require_role("guru", "admin"))):
    if not name.strip():
        raise HTTPException(400, "Nama tidak boleh kosong")
    await db.packages.update_one({"id": pid}, {"$set": {"name": name.strip()}})
    p = await db.packages.find_one({"id": pid}, {"_id": 0}); return p

@api.patch("/packages/{pid}/status")
async def set_status(pid: str, status: str = Form(...), user=Depends(require_role("admin", "guru"))):
    if status not in ("aktif", "nonaktif"):
        raise HTTPException(400, "Status invalid")
    await db.packages.update_one({"id": pid}, {"$set": {"status": status}})
    return {"ok": True}

@api.delete("/packages/{pid}")
async def del_package(pid: str, user=Depends(require_role("admin", "guru"))):
    await db.packages.delete_one({"id": pid})
    await db.questions.delete_many({"package_id": pid})
    await db.exam_sessions.delete_many({"package_id": pid})
    return {"ok": True}

@api.post("/packages/{pid}/duplicate")
async def duplicate_package(pid: str, kelas: str = Form(...), user=Depends(require_role("guru", "admin"))):
    p = await db.packages.find_one({"id": pid}, {"_id": 0})
    if not p: raise HTTPException(404, "Paket tidak ditemukan")
    new_id = str(uuid.uuid4())
    new_p = {**p, "id": new_id, "kelas": kelas, "name": f"{p['name']} (Salinan {kelas})",
             "status": "nonaktif", "token": gen_token_6(), "token_rotated_at": now_iso(),
             "created_at": now_iso(), "created_by": user["id"]}
    await db.packages.insert_one(new_p)
    # duplicate questions
    qs = await db.questions.find({"package_id": pid}, {"_id": 0}).to_list(1000)
    for q in qs:
        q["id"] = str(uuid.uuid4()); q["package_id"] = new_id
        await db.questions.insert_one(q)
    new_p.pop("_id", None); return new_p

@api.post("/packages/{pid}/transfer")
async def transfer_package(pid: str, target_guru_id: str = Form(...), user=Depends(require_role("guru", "admin"))):
    target = await db.users.find_one({"id": target_guru_id, "role": "guru"}, {"_id": 0, "password_hash": 0})
    if not target: raise HTTPException(404, "Guru tujuan tidak ditemukan")
    p = await db.packages.find_one({"id": pid}, {"_id": 0})
    if not p: raise HTTPException(404, "Paket tidak ditemukan")
    await db.packages.update_one({"id": pid}, {"$set": {
        "created_by": target["id"], "created_by_name": target["name"], "transferred_at": now_iso(),
    }})
    return {"ok": True, "target": target["name"]}

@api.get("/guru/list")
async def guru_list(user=Depends(require_role("guru", "admin"))):
    gs = await db.users.find({"role": "guru"}, {"_id": 0, "password_hash": 0}).to_list(500)
    return [{"id": g["id"], "name": g["name"], "username": g["username"]} for g in gs]

@api.get("/packages/{pid}/token")
async def get_token(pid: str, user=Depends(get_current_user)):
    p = await db.packages.find_one({"id": pid}, {"_id": 0})
    if not p: raise HTTPException(404, "Not found")
    # rotate every 60 min
    rotated = datetime.fromisoformat(p.get("token_rotated_at", now_iso()))
    if datetime.now(timezone.utc) - rotated > timedelta(minutes=60):
        new_tok = gen_token_6()
        await db.packages.update_one({"id": pid}, {"$set": {"token": new_tok, "token_rotated_at": now_iso()}})
        return {"token": new_tok, "rotated_at": now_iso()}
    return {"token": p["token"], "rotated_at": p["token_rotated_at"]}

# ---------- Questions ----------
@api.get("/packages/{pid}/questions")
async def list_questions(pid: str, user=Depends(get_current_user)):
    qs = await db.questions.find({"package_id": pid}, {"_id": 0}).sort("nomor", 1).to_list(1000)
    # For siswa, remove kunci
    if user["role"] == "siswa":
        for q in qs: q.pop("kunci", None)
    return qs

@api.post("/packages/{pid}/questions")
async def add_question(pid: str, body: QuestionIn, user=Depends(require_role("guru", "admin"))):
    doc = body.model_dump()
    doc["id"] = str(uuid.uuid4()); doc["package_id"] = pid
    await db.questions.insert_one(doc); doc.pop("_id", None); return doc

@api.put("/questions/{qid}")
async def edit_question(qid: str, body: QuestionIn, user=Depends(require_role("guru", "admin"))):
    await db.questions.update_one({"id": qid}, {"$set": body.model_dump()})
    q = await db.questions.find_one({"id": qid}, {"_id": 0}); return q

@api.delete("/questions/{qid}")
async def del_question(qid: str, user=Depends(require_role("guru", "admin"))):
    await db.questions.delete_one({"id": qid}); return {"ok": True}

@api.post("/packages/{pid}/questions/import")
async def import_questions(pid: str, file: UploadFile = File(...), user=Depends(require_role("guru", "admin"))):
    content = await file.read()
    df = pd.read_excel(io.BytesIO(content))
    df.columns = [c.lower().strip() for c in df.columns]
    required = {"kelompok", "bentuk", "nomor", "teks"}
    if not required.issubset(set(df.columns)):
        raise HTTPException(400, f"Kolom wajib: {required}")
    n = 0
    for _, r in df.iterrows():
        doc = {
            "id": str(uuid.uuid4()),
            "package_id": pid,
            "kelompok": str(r.get("kelompok", "")).strip(),
            "bentuk": str(r.get("bentuk", "pg")).strip().lower(),
            "nomor": int(r.get("nomor", 0)),
            "teks": str(r.get("teks", "")),
            "pilihan_a": str(r.get("pilihan_a", "") or "") if pd.notna(r.get("pilihan_a")) else "",
            "pilihan_b": str(r.get("pilihan_b", "") or "") if pd.notna(r.get("pilihan_b")) else "",
            "pilihan_c": str(r.get("pilihan_c", "") or "") if pd.notna(r.get("pilihan_c")) else "",
            "pilihan_d": str(r.get("pilihan_d", "") or "") if pd.notna(r.get("pilihan_d")) else "",
            "kunci": str(r.get("kunci", "") or "") if pd.notna(r.get("kunci")) else "",
            "score": float(r.get("score", 1.0) or 1.0),
        }
        await db.questions.insert_one(doc); n += 1
    return {"imported": n}

@api.get("/packages/questions/template")
async def questions_template():
    df = pd.DataFrame([
        {"kelompok": "Literasi", "bentuk": "pg", "nomor": 1, "teks": "Contoh soal literasi pilihan ganda?",
         "pilihan_a": "Pilihan A", "pilihan_b": "Pilihan B", "pilihan_c": "Pilihan C", "pilihan_d": "Pilihan D", "kunci": "A", "score": 1},
        {"kelompok": "Numerasi", "bentuk": "isian", "nomor": 2, "teks": "5 + 3 = ?",
         "pilihan_a": "", "pilihan_b": "", "pilihan_c": "", "pilihan_d": "", "kunci": "8", "score": 1},
        {"kelompok": "Literasi", "bentuk": "uraian", "nomor": 3, "teks": "Jelaskan tema cerita di atas.",
         "pilihan_a": "", "pilihan_b": "", "pilihan_c": "", "pilihan_d": "", "kunci": "", "score": 5},
        {"kelompok": "Literasi", "bentuk": "benar_salah", "nomor": 4, "teks": "Ibu kota Indonesia adalah Jakarta. (Benar/Salah)",
         "pilihan_a": "", "pilihan_b": "", "pilihan_c": "", "pilihan_d": "", "kunci": "B", "score": 1},
        {"kelompok": "Numerasi", "bentuk": "checkbox", "nomor": 5, "teks": "Bilangan berikut yang merupakan bilangan genap adalah: (boleh lebih dari satu)",
         "pilihan_a": "2", "pilihan_b": "3", "pilihan_c": "4", "pilihan_d": "5", "kunci": "A,C", "score": 2},
    ])
    buf = io.BytesIO(); df.to_excel(buf, index=False); buf.seek(0)
    return StreamingResponse(buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=template_soal.xlsx"})

# ---------- Exam Sessions (Siswa) ----------
@api.post("/exam/{pid}/start")
async def start_exam(pid: str, token: str = Form(...), user=Depends(require_role("siswa"))):
    p = await db.packages.find_one({"id": pid}, {"_id": 0})
    if not p or p["status"] != "aktif": raise HTTPException(400, "Paket tidak aktif")
    if p.get("kelas") and p["kelas"] != user.get("kelas"):
        raise HTTPException(403, "Paket bukan untuk kelas Anda")
    if str(token).strip() != str(p["token"]):
        raise HTTPException(400, "Token salah")
    existing = await db.exam_sessions.find_one({"package_id": pid, "user_id": user["id"]}, {"_id": 0})
    if existing:
        if existing.get("submitted"):
            raise HTTPException(400, "Anda sudah menyelesaikan asesmen ini")
        return existing
    sess = {
        "id": str(uuid.uuid4()),
        "package_id": pid,
        "user_id": user["id"],
        "user_name": user["name"],
        "kelas": user.get("kelas"),
        "started_at": now_iso(),
        "duration_min": p["durasi_menit"],
        "answers": {},  # question_id -> {jawaban, ragu}
        "violations": [],
        "submitted": False,
        "last_activity": now_iso(),
    }
    await db.exam_sessions.insert_one(sess); sess.pop("_id", None); return sess

@api.get("/exam/session/{sid}")
async def get_session(sid: str, user=Depends(get_current_user)):
    s = await db.exam_sessions.find_one({"id": sid}, {"_id": 0})
    if not s: raise HTTPException(404, "Sesi tidak ditemukan")
    if user["role"] == "siswa" and s["user_id"] != user["id"]:
        raise HTTPException(403, "Bukan sesi Anda")
    return s

@api.post("/exam/session/{sid}/save")
async def save_answers(sid: str, body: dict, user=Depends(require_role("siswa"))):
    s = await db.exam_sessions.find_one({"id": sid})
    if not s or s["user_id"] != user["id"]: raise HTTPException(403, "Bukan sesi Anda")
    if s.get("submitted"): raise HTTPException(400, "Sudah dikirim")
    if s.get("paused"): raise HTTPException(423, "Ujian dihentikan sementara oleh pengawas")
    answers = body.get("answers", {})
    await db.exam_sessions.update_one({"id": sid}, {"$set": {"answers": answers, "last_activity": now_iso()}})
    return {"ok": True, "saved_at": now_iso()}

@api.post("/exam/session/{sid}/violation")
async def report_violation(sid: str, body: ViolationIn, user=Depends(require_role("siswa"))):
    s = await db.exam_sessions.find_one({"id": sid})
    if not s or s["user_id"] != user["id"]: raise HTTPException(403, "Bukan sesi Anda")
    v = {"kind": body.kind, "detail": body.detail, "at": now_iso()}
    await db.exam_sessions.update_one({"id": sid}, {"$push": {"violations": v}})
    return {"ok": True}

def _auto_grade(questions: List[dict], answers: dict):
    total_lit = total_num = 0.0
    got_lit = got_num = 0.0
    pending_manual = 0
    per = {}
    for q in questions:
        ans = answers.get(q["id"], {}).get("jawaban", "").strip()
        score = float(q.get("score", 1.0))
        kelompok = q.get("kelompok", "Literasi")
        if kelompok.lower().startswith("l"):
            total_lit += score
        else:
            total_num += score
        earned = 0.0
        manual = False
        if q["bentuk"] == "pg":
            if ans and ans.upper() == str(q.get("kunci", "")).upper():
                earned = score
        elif q["bentuk"] == "benar_salah":
            if ans and ans.upper().strip() == str(q.get("kunci", "")).upper().strip():
                earned = score
        elif q["bentuk"] == "checkbox":
            def _norm(s):
                return sorted([x.strip().upper() for x in str(s or "").replace(";", ",").split(",") if x.strip()])
            if ans and _norm(ans) == _norm(q.get("kunci", "")):
                earned = score
        elif q["bentuk"] == "isian":
            if ans and ans.lower().strip() == str(q.get("kunci", "")).lower().strip():
                earned = score
            elif ans:
                # partial: mark manual
                manual = True; pending_manual += 1
        else:  # uraian
            if ans: manual = True; pending_manual += 1
        if manual:
            per[q["id"]] = {"earned": 0, "manual": True, "score": score, "kelompok": kelompok}
        else:
            per[q["id"]] = {"earned": earned, "manual": False, "score": score, "kelompok": kelompok}
            if kelompok.lower().startswith("l"): got_lit += earned
            else: got_num += earned
    return {"got_lit": got_lit, "total_lit": total_lit, "got_num": got_num, "total_num": total_num,
            "per_question": per, "pending_manual": pending_manual}

@api.post("/exam/session/{sid}/submit")
async def submit_exam(sid: str, user=Depends(require_role("siswa"))):
    s = await db.exam_sessions.find_one({"id": sid}, {"_id": 0})
    if not s or s["user_id"] != user["id"]: raise HTTPException(403, "Bukan sesi Anda")
    if s.get("submitted"): return s
    qs = await db.questions.find({"package_id": s["package_id"]}, {"_id": 0}).to_list(1000)
    grade = _auto_grade(qs, s.get("answers", {}))
    nilai_lit = (grade["got_lit"] / grade["total_lit"] * 100) if grade["total_lit"] else 0
    nilai_num = (grade["got_num"] / grade["total_num"] * 100) if grade["total_num"] else 0
    p = await db.packages.find_one({"id": s["package_id"]}, {"_id": 0})
    pl = p.get("persen_literasi", 50) / 100; pn = p.get("persen_numerasi", 50) / 100
    nilai_akhir = nilai_lit * pl + nilai_num * pn
    upd = {
        "submitted": True, "submitted_at": now_iso(),
        "grade": grade, "nilai_literasi": nilai_lit, "nilai_numerasi": nilai_num,
        "nilai_akhir": nilai_akhir,
    }
    await db.exam_sessions.update_one({"id": sid}, {"$set": upd})
    return {**s, **upd}

# ---------- Pengawas ----------
@api.get("/pengawas/activity")
async def pengawas_activity(package_id: str, user=Depends(require_role("pengawas", "admin", "guru"))):
    if user["role"] == "pengawas":
        await db.users.update_one({"id": user["id"]}, {"$set": {"watching_package_id": package_id, "watching_at": now_iso()}})
    sessions = await db.exam_sessions.find({"package_id": package_id}, {"_id": 0, "answers": 0}).to_list(500)
    qs_total = await db.questions.count_documents({"package_id": package_id})
    for s in sessions:
        answered = 0
        full = await db.exam_sessions.find_one({"id": s["id"]}, {"answers": 1, "_id": 0})
        if full:
            for _, v in (full.get("answers") or {}).items():
                if isinstance(v, dict) and v.get("jawaban"):
                    answered += 1
        s["answered_count"] = answered
        s["total_questions"] = qs_total
    return sessions

@api.post("/pengawas/clear-violations")
async def clear_viol(package_id: str = Form(...), user=Depends(require_role("pengawas", "admin"))):
    await db.exam_sessions.update_many({"package_id": package_id}, {"$set": {"violations": []}})
    return {"ok": True}

@api.post("/pengawas/session/{sid}/pause")
async def pause_session(sid: str, user=Depends(require_role("pengawas", "admin", "guru"))):
    r = await db.exam_sessions.update_one({"id": sid}, {"$set": {"paused": True, "paused_at": now_iso()}})
    if r.matched_count == 0: raise HTTPException(404, "Sesi tidak ditemukan")
    return {"ok": True}

@api.post("/pengawas/session/{sid}/resume")
async def resume_session(sid: str, user=Depends(require_role("pengawas", "admin", "guru"))):
    r = await db.exam_sessions.update_one({"id": sid}, {"$set": {"paused": False, "resumed_at": now_iso()}})
    if r.matched_count == 0: raise HTTPException(404, "Sesi tidak ditemukan")
    return {"ok": True}

@api.delete("/pengawas/session/{sid}")
async def delete_session(sid: str, user=Depends(require_role("pengawas", "admin", "guru"))):
    r = await db.exam_sessions.delete_one({"id": sid})
    if r.deleted_count == 0: raise HTTPException(404, "Sesi tidak ditemukan")
    return {"ok": True}

# ---------- Guru: sessions/answers ----------
@api.get("/guru/violations")
async def guru_violations(user=Depends(require_role("guru", "admin"))):
    pkgs = await db.packages.find({"created_by": user["id"]} if user["role"] == "guru" else {}, {"_id": 0}).to_list(500)
    pids = [p["id"] for p in pkgs]
    sessions = await db.exam_sessions.find({"package_id": {"$in": pids}}, {"_id": 0}).to_list(1000)
    rows = []
    for s in sessions:
        pkg = next((p for p in pkgs if p["id"] == s["package_id"]), {})
        for v in (s.get("violations") or []):
            rows.append({
                "user_name": s.get("user_name"), "kelas": s.get("kelas"),
                "package_name": pkg.get("name"), "package_id": s.get("package_id"),
                "kind": v.get("kind"), "detail": v.get("detail"), "at": v.get("at"),
            })
    rows.sort(key=lambda x: x.get("at", ""), reverse=True)
    return rows

@api.get("/guru/analytics")
async def guru_analytics(package_id: str, user=Depends(require_role("guru", "admin"))):
    qs = await db.questions.find({"package_id": package_id}, {"_id": 0}).sort("nomor", 1).to_list(1000)
    sessions = await db.exam_sessions.find({"package_id": package_id, "submitted": True}, {"_id": 0}).to_list(500)
    total = len(sessions) or 1
    result = []
    for q in qs:
        dist = {"A": 0, "B": 0, "C": 0, "D": 0, "kosong": 0, "lain": 0}
        correct = 0; answered = 0
        for s in sessions:
            ans = ((s.get("answers") or {}).get(q["id"]) or {}).get("jawaban", "").strip()
            if not ans:
                dist["kosong"] += 1; continue
            answered += 1
            if q["bentuk"] == "pg":
                u = ans.upper()
                if u in dist: dist[u] += 1
                else: dist["lain"] += 1
                if u == str(q.get("kunci", "")).upper(): correct += 1
            else:
                if ans.lower().strip() == str(q.get("kunci", "")).lower().strip(): correct += 1
        pct_correct = (correct / total * 100) if total else 0
        # Difficulty labeling
        if pct_correct >= 80: level = "Mudah"
        elif pct_correct >= 40: level = "Sedang"
        else: level = "Sulit"
        result.append({
            "id": q["id"], "nomor": q["nomor"], "kelompok": q["kelompok"], "bentuk": q["bentuk"],
            "teks": q["teks"][:120], "kunci": q.get("kunci"),
            "total_peserta": total, "answered": answered, "correct": correct,
            "pct_correct": pct_correct, "distribusi": dist, "level": level,
        })
    return result

@api.get("/siswa/my-sessions")
async def siswa_my_sessions(user=Depends(require_role("siswa"))):
    sessions = await db.exam_sessions.find({"user_id": user["id"]}, {"_id": 0}).to_list(200)
    # attach package name & mata_pelajaran
    pids = list({s["package_id"] for s in sessions})
    pkgs = await db.packages.find({"id": {"$in": pids}}, {"_id": 0}).to_list(500)
    pmap = {p["id"]: p for p in pkgs}
    for s in sessions:
        p = pmap.get(s["package_id"], {})
        s["package_name"] = p.get("name")
        s["mata_pelajaran"] = p.get("mata_pelajaran")
    return sessions

@api.get("/pengawas/stats")
async def pengawas_stats(package_id: str, user=Depends(require_role("pengawas", "admin", "guru"))):
    p = await db.packages.find_one({"id": package_id}, {"_id": 0})
    if not p: raise HTTPException(404, "Not found")
    kelas = p.get("kelas")
    total_kelas = await db.users.count_documents({"role": "siswa", "kelas": kelas}) if kelas else 0
    sessions = await db.exam_sessions.find({"package_id": package_id}, {"_id": 0}).to_list(500)
    mengerjakan = sum(1 for s in sessions if not s.get("submitted"))
    selesai = sum(1 for s in sessions if s.get("submitted"))
    total_kecurangan = sum(len(s.get("violations") or []) for s in sessions)
    return {"total_kelas": total_kelas, "mengerjakan": mengerjakan, "selesai": selesai,
            "total_kecurangan": total_kecurangan, "belum_mulai": max(0, total_kelas - len(sessions))}

@api.get("/pengawas/violations")
async def pengawas_violations(package_id: str, user=Depends(require_role("pengawas", "admin", "guru"))):
    sessions = await db.exam_sessions.find({"package_id": package_id}, {"_id": 0}).to_list(500)
    rows = []
    for s in sessions:
        for v in (s.get("violations") or []):
            rows.append({"user_name": s.get("user_name"), "kelas": s.get("kelas"),
                        "kind": v.get("kind"), "detail": v.get("detail"), "at": v.get("at")})
    rows.sort(key=lambda x: x.get("at", ""), reverse=True)
    return rows

@api.get("/guru/sessions")
async def guru_sessions(package_id: str, user=Depends(require_role("guru", "admin"))):
    sessions = await db.exam_sessions.find({"package_id": package_id}, {"_id": 0}).to_list(500)
    return sessions

@api.post("/guru/manual-grade")
async def manual_grade(body: dict, user=Depends(require_role("guru", "admin"))):
    sid = body["session_id"]; qid = body["question_id"]; earned = float(body["earned"])
    s = await db.exam_sessions.find_one({"id": sid}, {"_id": 0})
    if not s: raise HTTPException(404, "Sesi tidak ditemukan")
    q = await db.questions.find_one({"id": qid}, {"_id": 0})
    max_score = float(q.get("score", 1.0)) if q else 1.0
    earned = max(0.0, min(earned, max_score))
    grade = s.get("grade") or {"per_question": {}, "got_lit": 0, "got_num": 0, "total_lit": 0, "total_num": 0}
    per = grade.get("per_question", {})
    old = per.get(qid, {"earned": 0, "kelompok": "Literasi", "score": 0, "manual": True})
    kelompok = old.get("kelompok", "Literasi")
    delta = earned - float(old.get("earned", 0))
    per[qid] = {**old, "earned": earned, "manual": False}
    if kelompok.lower().startswith("l"):
        grade["got_lit"] = grade.get("got_lit", 0) + delta
    else:
        grade["got_num"] = grade.get("got_num", 0) + delta
    grade["per_question"] = per
    nilai_lit = (grade["got_lit"] / grade["total_lit"] * 100) if grade.get("total_lit") else 0
    nilai_num = (grade["got_num"] / grade["total_num"] * 100) if grade.get("total_num") else 0
    p = await db.packages.find_one({"id": s["package_id"]}, {"_id": 0}) or {}
    pl = p.get("persen_literasi", 50) / 100; pn = p.get("persen_numerasi", 50) / 100
    nilai_akhir = nilai_lit * pl + nilai_num * pn
    await db.exam_sessions.update_one({"id": sid}, {"$set": {
        "grade": grade, "nilai_literasi": nilai_lit, "nilai_numerasi": nilai_num, "nilai_akhir": nilai_akhir,
    }})
    return {"ok": True}

# ---------- AI Grading (Claude via Emergent LLM key) ----------
async def _ai_grade_one(question: dict, jawaban_siswa: str) -> dict:
    """Ask Claude to grade a single isian/uraian answer. Returns dict {suggested, feedback, max}."""
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    import os as _os, json as _json, re as _re
    key = _os.environ.get("EMERGENT_LLM_KEY")
    if not key:
        raise HTTPException(500, "EMERGENT_LLM_KEY tidak diset di server")
    max_score = float(question.get("score", 1.0) or 1.0)
    bentuk = question.get("bentuk", "isian")
    system = (
        "Anda adalah asisten koreksi ujian sekolah Indonesia. "
        "Anda menilai jawaban siswa (Bahasa Indonesia) secara objektif dan adil. "
        "Untuk soal Isian Singkat, nilai penuh hanya jika jawaban benar (bisa toleransi ejaan/kapitalisasi). "
        "Untuk soal Uraian, nilai proporsional berdasarkan kelengkapan, relevansi, dan kebenaran isi. "
        "SELALU balas HANYA dalam JSON valid dengan struktur: "
        '{"score": <angka 0..MAX>, "feedback": "<penjelasan singkat 1-2 kalimat>"}. '
        "Tanpa markdown, tanpa penjelasan tambahan di luar JSON."
    )
    prompt = (
        f"Bentuk soal: {'Uraian (esai)' if bentuk == 'uraian' else 'Isian Singkat'}\n"
        f"Skor maksimum (MAX): {max_score}\n"
        f"Pertanyaan: {question.get('teks', '')}\n"
        f"Kunci jawaban / pedoman guru: {question.get('kunci') or '(tidak ada)'}\n"
        f"Jawaban siswa: {jawaban_siswa or '(kosong)'}\n\n"
        "Berikan JSON: {\"score\": angka, \"feedback\": \"...\"}"
    )
    chat = LlmChat(api_key=key, session_id=f"grade-{question.get('id','')}"[:64], system_message=system).with_model("anthropic", "claude-sonnet-5")
    resp = await chat.send_message(UserMessage(text=prompt))
    text = str(resp).strip()
    # extract JSON
    m = _re.search(r"\{.*\}", text, _re.DOTALL)
    try:
        data = _json.loads(m.group(0) if m else text)
        sc = float(data.get("score", 0))
        sc = max(0.0, min(sc, max_score))
        return {"suggested": round(sc, 2), "feedback": str(data.get("feedback", ""))[:400], "max": max_score, "raw": text[:400]}
    except Exception:
        return {"suggested": 0.0, "feedback": f"(AI parse error) {text[:200]}", "max": max_score, "raw": text[:400]}

@api.post("/guru/ai-grade-session/{sid}")
async def ai_grade_session(sid: str, apply: bool = False, user=Depends(require_role("guru", "admin"))):
    s = await db.exam_sessions.find_one({"id": sid}, {"_id": 0})
    if not s: raise HTTPException(404, "Sesi tidak ditemukan")
    qs = await db.questions.find({"package_id": s["package_id"]}, {"_id": 0}).to_list(1000)
    qmap = {q["id"]: q for q in qs}
    suggestions = {}
    for qid, q in qmap.items():
        if q["bentuk"] not in ("isian", "uraian"): continue
        jaw = (s.get("answers") or {}).get(qid, {}).get("jawaban", "")
        try:
            res = await _ai_grade_one(q, jaw)
            suggestions[qid] = res
        except Exception as e:
            suggestions[qid] = {"suggested": 0.0, "feedback": f"AI error: {e}", "max": float(q.get("score", 1.0)), "error": True}
    # persist suggestions on session for later inspection
    await db.exam_sessions.update_one({"id": sid}, {"$set": {"ai_suggestions": suggestions, "ai_graded_at": now_iso()}})
    applied = 0
    if apply:
        # Apply each suggestion via internal call
        for qid, res in suggestions.items():
            if res.get("error"): continue
            await manual_grade({"session_id": sid, "question_id": qid, "earned": float(res["suggested"])}, user)  # type: ignore
            applied += 1
    return {"ok": True, "count": len(suggestions), "applied": applied, "suggestions": suggestions}

@api.post("/guru/ai-grade-one")
async def ai_grade_one_endpoint(body: dict, user=Depends(require_role("guru", "admin"))):
    sid = body["session_id"]; qid = body["question_id"]
    s = await db.exam_sessions.find_one({"id": sid}, {"_id": 0})
    if not s: raise HTTPException(404, "Sesi tidak ditemukan")
    q = await db.questions.find_one({"id": qid}, {"_id": 0})
    if not q: raise HTTPException(404, "Soal tidak ditemukan")
    if q["bentuk"] not in ("isian", "uraian"):
        raise HTTPException(400, "Bentuk soal ini tidak butuh koreksi AI (auto-graded)")
    jaw = (s.get("answers") or {}).get(qid, {}).get("jawaban", "")
    res = await _ai_grade_one(q, jaw)
    # store into ai_suggestions map
    ai = s.get("ai_suggestions") or {}
    ai[qid] = res
    await db.exam_sessions.update_one({"id": sid}, {"$set": {"ai_suggestions": ai}})
    return res

@api.get("/guru/answers-excel")
async def answers_excel(package_id: str, user=Depends(require_role("guru", "admin"))):
    sessions = await db.exam_sessions.find({"package_id": package_id}, {"_id": 0}).to_list(500)
    qs = await db.questions.find({"package_id": package_id}, {"_id": 0}).sort("nomor", 1).to_list(1000)
    rows = []
    for s in sessions:
        row = {"Nama": s.get("user_name"), "Kelas": s.get("kelas"),
               "Nilai Literasi": round(s.get("nilai_literasi", 0), 2),
               "Nilai Numerasi": round(s.get("nilai_numerasi", 0), 2),
               "Nilai Akhir": round(s.get("nilai_akhir", 0), 2)}
        for q in qs:
            row[f"No{q['nomor']}"] = (s.get("answers") or {}).get(q["id"], {}).get("jawaban", "")
        rows.append(row)
    df = pd.DataFrame(rows)
    buf = io.BytesIO(); df.to_excel(buf, index=False); buf.seek(0)
    return StreamingResponse(buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=jawaban_siswa.xlsx"})

# ---------- PDF reports ----------
def _draw_kop(c: canvas.Canvas, settings: dict, y_start: float, page_width: float = None):
    if page_width is None:
        width, _ = A4
    else:
        width = page_width
    cx = width / 2
    # Logo on the left side, vertically aligned with KOP text block
    logo_url = settings.get("logo_url")
    if logo_url:
        try:
            from reportlab.lib.utils import ImageReader
            if logo_url.startswith("data:"):
                import base64 as _b64
                _, encoded = logo_url.split(",", 1)
                img_data = io.BytesIO(_b64.b64decode(encoded))
            else:
                import urllib.request, ssl
                ctx = ssl.create_default_context()
                req = urllib.request.Request(logo_url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=6, context=ctx) as resp:
                    img_data = io.BytesIO(resp.read())
            img = ImageReader(img_data)
            c.drawImage(img, 2*cm, y_start - 52, width=2*cm, height=2.1*cm,
                        preserveAspectRatio=True, mask="auto")
        except Exception as _e:
            logger.warning(f"Logo fetch failed: {_e}")
    c.setFont("Helvetica-Bold", 11)
    c.drawCentredString(cx, y_start, settings.get("kop_line1") or "PEMERINTAH KABUPATEN")
    c.drawCentredString(cx, y_start - 14, settings.get("kop_line2") or "DINAS PENDIDIKAN")
    c.setFont("Helvetica-Bold", 13)
    c.drawCentredString(cx, y_start - 30, settings.get("school_name") or "NAMA SEKOLAH")
    c.setFont("Helvetica", 9)
    c.drawCentredString(cx, y_start - 44, settings.get("school_address") or "Alamat Sekolah")
    contact_line = ""
    if settings.get("email"): contact_line += f"Email: {settings['email']}"
    if settings.get("website"):
        if contact_line: contact_line += "  |  "
        contact_line += f"Website: {settings['website']}"
    if contact_line:
        c.setFont("Helvetica-Oblique", 8)
        c.drawCentredString(cx, y_start - 56, contact_line)
        line_y = y_start - 63
    else:
        line_y = y_start - 52
    c.setStrokeColor(colors.black); c.setLineWidth(1.5)
    c.line(2*cm, line_y, width - 2*cm, line_y)
    c.setLineWidth(0.5); c.line(2*cm, line_y - 3, width - 2*cm, line_y - 3)

@api.get("/reports/nilai/{package_id}")
async def report_nilai(package_id: str, user=Depends(require_role("guru", "admin"))):
    settings = await db.settings.find_one({"id": "global"}, {"_id": 0}) or {}
    p = await db.packages.find_one({"id": package_id}, {"_id": 0})
    if not p: raise HTTPException(404, "Not found")
    sessions = await db.exam_sessions.find({"package_id": package_id, "submitted": True}, {"_id": 0}).to_list(500)
    # Get guru full user record for NIP
    guru = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0}) or {}

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    _draw_kop(c, settings, height - 2*cm)
    y = height - 5*cm
    c.setFont("Helvetica-Bold", 12)
    c.drawCentredString(width/2, y, "LAPORAN HASIL ASESMEN LITERASI DAN NUMERASI")
    y -= 18
    c.setFont("Helvetica", 10)
    c.drawString(2*cm, y, f"Mata Pelajaran : {p.get('mata_pelajaran','-')}"); y -= 14
    c.drawString(2*cm, y, f"Kelas          : {p.get('kelas','-')}"); y -= 8

    # Main scores table
    NAVY = colors.HexColor("#0A2540"); LIGHT = colors.HexColor("#F1F5F9"); AMBER = colors.HexColor("#FEF3C7")
    header = ["No", "Nama Siswa", "Nilai Literasi", "Nilai Numerasi", "Nilai Akhir"]
    rows = [header]
    nilais = []; nilais_lit = []; nilais_num = []
    for i, s in enumerate(sessions, 1):
        nl = s.get("nilai_literasi", 0); nn = s.get("nilai_numerasi", 0); na = s.get("nilai_akhir", 0)
        rows.append([str(i), (s.get("user_name") or "-")[:40], f"{nl:.2f}", f"{nn:.2f}", f"{na:.2f}"])
        nilais.append(na); nilais_lit.append(nl); nilais_num.append(nn)
    if len(rows) == 1:
        rows.append(["-", "Belum ada peserta yang menyelesaikan", "-", "-", "-"])

    t = Table(rows, colWidths=[1.2*cm, 7*cm, 3*cm, 3*cm, 2.8*cm])
    t.setStyle(TableStyle([
        ("GRID", (0,0), (-1,-1), 0.8, NAVY),
        ("BACKGROUND", (0,0), (-1,0), NAVY),
        ("TEXTCOLOR", (0,0), (-1,0), colors.white),
        ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
        ("ALIGN", (0,0), (0,-1), "CENTER"),
        ("ALIGN", (2,0), (-1,-1), "CENTER"),
        ("VALIGN", (0,0), (-1,-1), "MIDDLE"),
        ("FONTSIZE", (0,0), (-1,-1), 9),
        ("BOTTOMPADDING", (0,0), (-1,-1), 5),
        ("TOPPADDING", (0,0), (-1,-1), 5),
        ("ROWBACKGROUNDS", (0,1), (-1,-1), [colors.white, LIGHT]),
    ]))
    tw, th = t.wrap(width - 4*cm, y - 5*cm)
    t.drawOn(c, 2*cm, y - th)
    y = y - th - 10

    # Summary table (colored) — Tertinggi / Terendah / Rata-rata
    if nilais:
        summary = [
            ["Keterangan", "Nilai Literasi", "Nilai Numerasi", "Nilai Akhir"],
            ["Nilai Tertinggi", f"{max(nilais_lit):.2f}", f"{max(nilais_num):.2f}", f"{max(nilais):.2f}"],
            ["Nilai Terendah",  f"{min(nilais_lit):.2f}", f"{min(nilais_num):.2f}", f"{min(nilais):.2f}"],
            ["Rata-rata",       f"{sum(nilais_lit)/len(nilais_lit):.2f}", f"{sum(nilais_num)/len(nilais_num):.2f}", f"{sum(nilais)/len(nilais):.2f}"],
        ]
        st = Table(summary, colWidths=[4.2*cm, 3*cm, 3*cm, 2.8*cm])
        st.setStyle(TableStyle([
            ("GRID", (0,0), (-1,-1), 0.8, NAVY),
            ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#8B1538")),
            ("TEXTCOLOR", (0,0), (-1,0), colors.white),
            ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
            ("BACKGROUND", (0,1), (0,-1), LIGHT),
            ("FONTNAME", (0,1), (0,-1), "Helvetica-Bold"),
            ("BACKGROUND", (-1,1), (-1,-1), AMBER),
            ("ALIGN", (1,0), (-1,-1), "CENTER"),
            ("VALIGN", (0,0), (-1,-1), "MIDDLE"),
            ("FONTSIZE", (0,0), (-1,-1), 9),
            ("BOTTOMPADDING", (0,0), (-1,-1), 5),
            ("TOPPADDING", (0,0), (-1,-1), 5),
        ]))
        sw, sh = st.wrap(width - 4*cm, y)
        st.drawOn(c, 2*cm, y - sh)
        y = y - sh - 30

    # Signature block: LEFT (Kepala Sekolah) & RIGHT (Guru)
    tanggal = datetime.now(timezone.utc).strftime("%d %B %Y")
    kota = settings.get("school_city") or "Purbalingga"
    sig_top = max(y, 5.5*cm)
    left_x = 2.5*cm
    right_x = width - 2.5*cm

    c.setFont("Helvetica", 10)
    c.drawString(left_x, sig_top, "Mengetahui,")
    c.drawString(left_x, sig_top - 14, "Kepala Sekolah")
    c.drawRightString(right_x, sig_top, f"{kota}, {tanggal}")
    c.drawRightString(right_x, sig_top - 14, "Guru Mata Pelajaran")

    # space for signature (~1.6cm) then name (bold, underlined) + NIP
    name_y = sig_top - 14 - 1.6*cm
    c.setFont("Helvetica-Bold", 10)
    ks_name = settings.get("principal_name") or "(______________)"
    guru_name = user.get("name") or "(______________)"
    c.drawString(left_x, name_y, ks_name)
    # underline for name
    ks_w = c.stringWidth(ks_name, "Helvetica-Bold", 10)
    c.setLineWidth(0.5); c.line(left_x, name_y - 2, left_x + ks_w, name_y - 2)
    c.drawRightString(right_x, name_y, guru_name)
    gr_w = c.stringWidth(guru_name, "Helvetica-Bold", 10)
    c.line(right_x - gr_w, name_y - 2, right_x, name_y - 2)

    c.setFont("Helvetica", 9)
    if settings.get("principal_nip"):
        c.drawString(left_x, name_y - 14, f"NIP. {settings['principal_nip']}")
    if guru.get("nip"):
        c.drawRightString(right_x, name_y - 14, f"NIP. {guru['nip']}")

    # footer
    c.setFont("Helvetica", 6); c.setFillColor(colors.HexColor("#8B1538"))
    c.drawCentredString(width/2, 0.8*cm, "Tim Kurikulum (App by: eka sbn Artmedia)")
    c.save(); buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=laporan_nilai_{p['name']}.pdf"})

@api.get("/reports/answers/{package_id}")
async def report_answers_pdf(package_id: str, user=Depends(require_role("guru", "admin"))):
    settings = await db.settings.find_one({"id": "global"}, {"_id": 0}) or {}
    p = await db.packages.find_one({"id": package_id}, {"_id": 0})
    sessions = await db.exam_sessions.find({"package_id": package_id, "submitted": True}, {"_id": 0}).to_list(500)
    qs = await db.questions.find({"package_id": package_id}, {"_id": 0}).sort("nomor", 1).to_list(1000)
    buf = io.BytesIO(); c = canvas.Canvas(buf, pagesize=A4); width, height = A4
    _draw_kop(c, settings, height - 2*cm)
    y = height - 5*cm
    c.setFont("Helvetica-Bold", 12)
    c.drawCentredString(width/2, y, "REKAP JAWABAN SISWA")
    y -= 16
    c.setFont("Helvetica", 10)
    c.drawCentredString(width/2, y, f"{p['name']} - {p['mata_pelajaran']} - Kelas {p['kelas']}")
    y -= 20
    for s in sessions:
        if y < 5*cm: c.showPage(); y = height - 3*cm
        c.setFont("Helvetica-Bold", 10)
        c.drawString(2*cm, y, f"{s.get('user_name','')} ({s.get('kelas','')})"); y -= 12
        c.setFont("Helvetica", 8)
        for q in qs:
            if y < 3*cm: c.showPage(); y = height - 3*cm
            a = (s.get("answers") or {}).get(q["id"], {}).get("jawaban", "")
            c.drawString(2.4*cm, y, f"{q['nomor']}. [{q['bentuk']}] Jawaban: {a[:80]}"); y -= 11
        y -= 6
    tanggal = datetime.now(timezone.utc).strftime("%d %B %Y")
    c.setFont("Helvetica", 9); c.setFillColor(colors.black)
    c.drawRightString(width - 2*cm, 2*cm, f"Disahkan: {tanggal} - {user['name']}")
    c.setFont("Helvetica", 6); c.setFillColor(colors.HexColor("#8B1538"))
    c.drawCentredString(width/2, 0.8*cm, "Tim Kurikulum (App by: eka sbn Artmedia)")
    c.save(); buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=rekap_jawaban.pdf"})

@api.get("/reports/siswa/{session_id}")
async def report_siswa(session_id: str, user=Depends(get_current_user)):
    s = await db.exam_sessions.find_one({"id": session_id}, {"_id": 0})
    if not s: raise HTTPException(404, "Not found")
    if user["role"] == "siswa" and s["user_id"] != user["id"]: raise HTTPException(403, "Forbidden")
    p = await db.packages.find_one({"id": s["package_id"]}, {"_id": 0}) or {}
    settings = await db.settings.find_one({"id": "global"}, {"_id": 0}) or {}
    buf = io.BytesIO(); c = canvas.Canvas(buf, pagesize=A4); width, height = A4
    _draw_kop(c, settings, height - 2*cm)
    y = height - 5.5*cm
    c.setFont("Helvetica-Bold", 13)
    c.drawCentredString(width/2, y, "LAPORAN HASIL ASESMEN SISWA")
    y -= 30
    c.setFont("Helvetica", 10)
    c.drawString(2*cm, y, f"Nama Siswa : {s.get('user_name','')}"); y -= 14
    c.drawString(2*cm, y, f"Kelas      : {s.get('kelas','')}"); y -= 20
    nl = s.get("nilai_literasi", 0); nn = s.get("nilai_numerasi", 0); na = s.get("nilai_akhir", 0)
    data = [
        ["No", "Mata Pelajaran", "Nilai Literasi", "Nilai Numerasi", "Nilai Akhir"],
        ["1", (p.get("mata_pelajaran") or "-")[:40], f"{nl:.2f}", f"{nn:.2f}", f"{na:.2f}"],
        ["", "Jumlah Nilai", "", "", f"{na:.2f}"],
        ["", "Rata-rata", "", "", f"{na:.2f}"],
    ]
    t = Table(data, colWidths=[1*cm, 7.5*cm, 3.2*cm, 3.2*cm, 2.6*cm])
    NAVY = colors.HexColor("#0A2540"); LIGHT = colors.HexColor("#F1F5F9"); AMBER = colors.HexColor("#FEF3C7")
    t.setStyle(TableStyle([
        ("GRID", (0,0), (-1,-1), 0.75, NAVY),
        ("BACKGROUND", (0,0), (-1,0), NAVY),
        ("TEXTCOLOR", (0,0), (-1,0), colors.white),
        ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
        ("FONTNAME", (0,-2), (-1,-1), "Helvetica-Bold"),
        ("BACKGROUND", (0,-2), (-1,-1), LIGHT),
        ("BACKGROUND", (-1,-2), (-1,-1), AMBER),
        ("ALIGN", (0,0), (0,-1), "CENTER"),
        ("ALIGN", (2,0), (-1,-1), "CENTER"),
        ("VALIGN", (0,0), (-1,-1), "MIDDLE"),
        ("FONTSIZE", (0,0), (-1,-1), 10),
        ("BOTTOMPADDING", (0,0), (-1,-1), 6),
        ("TOPPADDING", (0,0), (-1,-1), 6),
    ]))
    tw, th = t.wrap(width - 4*cm, y)
    t.drawOn(c, 2*cm, y - th)
    y = y - th - 24
    # Signature block: right-column, centered, close to table
    tanggal = datetime.now(timezone.utc).strftime("%d %B %Y")
    kota = settings.get("school_city") or "Purbalingga"
    right_cx = width * 0.75 - 0.5*cm
    sig_y = y - 4
    c.setFont("Helvetica", 10)
    c.drawCentredString(right_cx, sig_y, f"{kota}, {tanggal}")
    c.drawCentredString(right_cx, sig_y - 14, "Kepala Sekolah")
    # space for handwritten signature (~1.8 cm)
    c.setFont("Helvetica-Bold", 10)
    c.drawCentredString(right_cx, sig_y - 14 - 1.8*cm, settings.get("principal_name") or "(______________)")
    if settings.get("principal_nip"):
        c.setFont("Helvetica", 9)
        c.drawCentredString(right_cx, sig_y - 14 - 1.8*cm - 12, f"NIP. {settings['principal_nip']}")
    c.setFont("Helvetica", 6); c.setFillColor(colors.HexColor("#8B1538"))
    c.drawCentredString(width/2, 0.8*cm, "Tim Kurikulum (App by: eka sbn Artmedia)")
    c.save(); buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=hasil_siswa.pdf"})

@api.get("/reports/siswa-lengkap")
async def report_siswa_lengkap(user=Depends(require_role("siswa"))):
    sessions = await db.exam_sessions.find({"user_id": user["id"], "submitted": True}, {"_id": 0}).sort("submitted_at", 1).to_list(200)
    if not sessions:
        raise HTTPException(400, "Belum ada asesmen yang selesai")
    pids = list({s["package_id"] for s in sessions})
    pkgs = await db.packages.find({"id": {"$in": pids}}, {"_id": 0}).to_list(500)
    pmap = {p["id"]: p for p in pkgs}
    settings = await db.settings.find_one({"id": "global"}, {"_id": 0}) or {}
    buf = io.BytesIO(); c = canvas.Canvas(buf, pagesize=A4); width, height = A4
    _draw_kop(c, settings, height - 2*cm)
    y = height - 5.5*cm
    c.setFont("Helvetica-Bold", 13)
    c.drawCentredString(width/2, y, "LAPORAN HASIL ASESMEN SISWA")
    y -= 30
    c.setFont("Helvetica", 10)
    c.drawString(2*cm, y, f"Nama Siswa : {user['name']}"); y -= 14
    c.drawString(2*cm, y, f"Kelas      : {user.get('kelas','-')}"); y -= 20
    header = ["No", "Mata Pelajaran", "Nilai Literasi", "Nilai Numerasi", "Nilai Akhir"]
    rows = [header]
    total_akhir = 0.0
    for i, s in enumerate(sessions, 1):
        p = pmap.get(s["package_id"], {})
        nl = s.get("nilai_literasi", 0); nn = s.get("nilai_numerasi", 0); na = s.get("nilai_akhir", 0)
        rows.append([str(i), (p.get("mata_pelajaran") or "-")[:40], f"{nl:.2f}", f"{nn:.2f}", f"{na:.2f}"])
        total_akhir += na
    n = max(1, len(sessions)); rata = total_akhir / n
    rows.append(["", "Jumlah Nilai", "", "", f"{total_akhir:.2f}"])
    rows.append(["", "Rata-rata", "", "", f"{rata:.2f}"])
    t = Table(rows, colWidths=[1*cm, 7.5*cm, 3.2*cm, 3.2*cm, 2.6*cm])
    NAVY = colors.HexColor("#0A2540"); LIGHT = colors.HexColor("#F1F5F9"); AMBER = colors.HexColor("#FEF3C7")
    t.setStyle(TableStyle([
        ("GRID", (0,0), (-1,-1), 0.75, NAVY),
        ("BACKGROUND", (0,0), (-1,0), NAVY),
        ("TEXTCOLOR", (0,0), (-1,0), colors.white),
        ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
        ("FONTNAME", (0,-2), (-1,-1), "Helvetica-Bold"),
        ("BACKGROUND", (0,-2), (-1,-1), LIGHT),
        ("BACKGROUND", (-1,-2), (-1,-1), AMBER),
        ("ALIGN", (0,0), (0,-1), "CENTER"),
        ("ALIGN", (2,0), (-1,-1), "CENTER"),
        ("VALIGN", (0,0), (-1,-1), "MIDDLE"),
        ("FONTSIZE", (0,0), (-1,-1), 10),
        ("BOTTOMPADDING", (0,0), (-1,-1), 6),
        ("TOPPADDING", (0,0), (-1,-1), 6),
    ]))
    tw, th = t.wrap(width - 4*cm, y - 5*cm)
    t.drawOn(c, 2*cm, y - th)
    y = y - th - 24
    # Signature block: right column, centered, close to table
    tanggal = datetime.now(timezone.utc).strftime("%d %B %Y")
    kota = settings.get("school_city") or "Purbalingga"
    right_cx = width * 0.75 - 0.5*cm
    sig_y = y - 4
    c.setFont("Helvetica", 10)
    c.drawCentredString(right_cx, sig_y, f"{kota}, {tanggal}")
    c.drawCentredString(right_cx, sig_y - 14, "Kepala Sekolah")
    c.setFont("Helvetica-Bold", 10)
    c.drawCentredString(right_cx, sig_y - 14 - 1.8*cm, settings.get("principal_name") or "(______________)")
    if settings.get("principal_nip"):
        c.setFont("Helvetica", 9)
        c.drawCentredString(right_cx, sig_y - 14 - 1.8*cm - 12, f"NIP. {settings['principal_nip']}")
    c.setFont("Helvetica", 6); c.setFillColor(colors.HexColor("#8B1538"))
    c.drawCentredString(width/2, 0.8*cm, "Tim Kurikulum (App by: eka sbn Artmedia)")
    c.save(); buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=laporan_lengkap_siswa.pdf"})

# ---------- Admin Laporan Hasil (per kelas grade) ----------
def _kelas_stats(sessions):
    """Aggregate min/max/avg for lit/num/akhir."""
    if not sessions:
        return {"lit": {"max": 0, "min": 0, "avg": 0}, "num": {"max": 0, "min": 0, "avg": 0}, "akhir": {"max": 0, "min": 0, "avg": 0}, "count": 0}
    lit = [s.get("nilai_literasi", 0) for s in sessions]
    num = [s.get("nilai_numerasi", 0) for s in sessions]
    akh = [s.get("nilai_akhir", 0) for s in sessions]
    n = len(sessions)
    return {
        "lit":   {"max": max(lit), "min": min(lit), "avg": sum(lit)/n},
        "num":   {"max": max(num), "min": min(num), "avg": sum(num)/n},
        "akhir": {"max": max(akh), "min": min(akh), "avg": sum(akh)/n},
        "count": n,
    }

@api.get("/admin/laporan-hasil")
async def admin_laporan_hasil(kelas_prefix: str, package_ids: Optional[str] = None, user=Depends(require_role("admin"))):
    # kelas_prefix e.g. "7" → matches kelas starting with "7" (7A, 7B, ...)
    query = {"kelas": {"$regex": f"^{kelas_prefix}"}}
    if package_ids:
        ids = [x.strip() for x in package_ids.split(",") if x.strip()]
        if ids: query["id"] = {"$in": ids}
    pkgs = await db.packages.find(query, {"_id": 0}).to_list(500)
    rows = []
    all_lit, all_num, all_akh = [], [], []
    for p in pkgs:
        sess = await db.exam_sessions.find({"package_id": p["id"], "submitted": True}, {"_id": 0}).to_list(500)
        if not sess:
            continue
        stats = _kelas_stats(sess)
        rows.append({
            "package_id": p["id"], "name": p["name"], "mata_pelajaran": p["mata_pelajaran"],
            "kelas": p["kelas"], "stats": stats,
        })
        for s in sess:
            all_lit.append(s.get("nilai_literasi", 0))
            all_num.append(s.get("nilai_numerasi", 0))
            all_akh.append(s.get("nilai_akhir", 0))
    def _agg(a):
        return {"max": max(a) if a else 0, "min": min(a) if a else 0, "avg": (sum(a)/len(a)) if a else 0}
    return {
        "kelas_prefix": kelas_prefix,
        "packages": rows,
        "overall": {"lit": _agg(all_lit), "num": _agg(all_num), "akhir": _agg(all_akh), "count": len(all_lit)},
    }

@api.get("/reports/admin-laporan/{kelas_prefix}")
async def admin_laporan_pdf(kelas_prefix: str, package_ids: Optional[str] = None, user=Depends(require_role("admin"))):
    settings = await db.settings.find_one({"id": "global"}, {"_id": 0}) or {}
    query = {"kelas": {"$regex": f"^{kelas_prefix}"}}
    if package_ids:
        ids = [x.strip() for x in package_ids.split(",") if x.strip()]
        if ids: query["id"] = {"$in": ids}
    pkgs = await db.packages.find(query, {"_id": 0}).to_list(500)
    rows_data = []
    all_lit, all_num, all_akh = [], [], []
    for p in pkgs:
        sess = await db.exam_sessions.find({"package_id": p["id"], "submitted": True}, {"_id": 0}).to_list(500)
        if not sess: continue
        stats = _kelas_stats(sess)
        rows_data.append({"name": p["name"], "mata_pelajaran": p["mata_pelajaran"], "kelas": p["kelas"], "stats": stats})
        for s in sess:
            all_lit.append(s.get("nilai_literasi", 0)); all_num.append(s.get("nilai_numerasi", 0)); all_akh.append(s.get("nilai_akhir", 0))

    from reportlab.lib.pagesizes import A4, landscape
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=landscape(A4))
    width, height = landscape(A4)
    _draw_kop(c, settings, height - 2*cm, page_width=width)
    y = height - 5*cm
    c.setFont("Helvetica-Bold", 13)
    c.drawCentredString(width/2, y, f"LAPORAN HASIL ASESMEN — KELAS {kelas_prefix}")
    y -= 22

    NAVY = colors.HexColor("#0A2540"); LIGHT = colors.HexColor("#F1F5F9"); AMBER = colors.HexColor("#FEF3C7")
    ACCENT = colors.HexColor("#8B1538")
    # Two-row header
    header_row1 = ["No", "Nama Paket", "Mata Pelajaran", "Kelas", "Literasi", "", "", "Numerasi", "", "", "Nilai Akhir", "", ""]
    header_row2 = ["", "", "", "", "Tertinggi", "Terendah", "Rata-rata", "Tertinggi", "Terendah", "Rata-rata", "Tertinggi", "Terendah", "Rata-rata"]
    rows = [header_row1, header_row2]
    for i, r in enumerate(rows_data, 1):
        st = r["stats"]
        rows.append([
            str(i), r["name"][:32], r["mata_pelajaran"][:20], r["kelas"],
            f"{st['lit']['max']:.1f}", f"{st['lit']['min']:.1f}", f"{st['lit']['avg']:.2f}",
            f"{st['num']['max']:.1f}", f"{st['num']['min']:.1f}", f"{st['num']['avg']:.2f}",
            f"{st['akhir']['max']:.1f}", f"{st['akhir']['min']:.1f}", f"{st['akhir']['avg']:.2f}",
        ])
    if len(rows) == 2:
        rows.append(["-", "Belum ada paket yang diujikan", "-", "-", "-", "-", "-", "-", "-", "-", "-", "-", "-"])

    col_w = [0.9*cm, 4.5*cm, 3.2*cm, 1.5*cm,
             1.5*cm, 1.5*cm, 1.6*cm,
             1.5*cm, 1.5*cm, 1.6*cm,
             1.5*cm, 1.5*cm, 1.6*cm]
    t = Table(rows, colWidths=col_w, repeatRows=2)
    t.setStyle(TableStyle([
        ("GRID", (0,0), (-1,-1), 0.7, NAVY),
        ("BACKGROUND", (0,0), (-1,1), NAVY),
        ("TEXTCOLOR", (0,0), (-1,1), colors.white),
        ("FONTNAME", (0,0), (-1,1), "Helvetica-Bold"),
        # Merged spans for header row 1
        ("SPAN", (0,0), (0,1)),   # No
        ("SPAN", (1,0), (1,1)),   # Nama Paket
        ("SPAN", (2,0), (2,1)),   # Mapel
        ("SPAN", (3,0), (3,1)),   # Kelas
        ("SPAN", (4,0), (6,0)),   # Literasi
        ("SPAN", (7,0), (9,0)),   # Numerasi
        ("SPAN", (10,0), (12,0)), # Nilai Akhir
        ("BACKGROUND", (4,0), (6,1), colors.HexColor("#1E3A8A")),
        ("BACKGROUND", (7,0), (9,1), colors.HexColor("#065F46")),
        ("BACKGROUND", (10,0), (12,1), ACCENT),
        ("ALIGN", (0,0), (-1,-1), "CENTER"),
        ("VALIGN", (0,0), (-1,-1), "MIDDLE"),
        ("FONTSIZE", (0,0), (-1,-1), 7.5),
        ("BOTTOMPADDING", (0,0), (-1,-1), 4),
        ("TOPPADDING", (0,0), (-1,-1), 4),
        ("ROWBACKGROUNDS", (0,2), (-1,-1), [colors.white, LIGHT]),
        ("ALIGN", (1,2), (2,-1), "LEFT"),
        ("BACKGROUND", (10,2), (12,-1), AMBER),
    ]))
    tw, th = t.wrap(width - 2*cm, y)
    t.drawOn(c, 1*cm, y - th)
    y = y - th - 16

    # Analysis row: rata-rata perolehan
    def _agg(a):
        return {"max": max(a) if a else 0, "min": min(a) if a else 0, "avg": (sum(a)/len(a)) if a else 0}
    lit_a, num_a, akh_a = _agg(all_lit), _agg(all_num), _agg(all_akh)
    c.setFont("Helvetica-Bold", 10); c.setFillColor(NAVY)
    c.drawString(1*cm, y, f"Analisis Rata-rata (semua peserta Kelas {kelas_prefix}, n={len(all_lit)}):")
    y -= 14
    c.setFont("Helvetica", 9); c.setFillColor(colors.black)
    c.drawString(1*cm, y, f"Literasi — Tertinggi: {lit_a['max']:.2f}   Terendah: {lit_a['min']:.2f}   Rata-rata: {lit_a['avg']:.2f}"); y -= 12
    c.drawString(1*cm, y, f"Numerasi — Tertinggi: {num_a['max']:.2f}   Terendah: {num_a['min']:.2f}   Rata-rata: {num_a['avg']:.2f}"); y -= 12
    c.drawString(1*cm, y, f"Nilai Akhir — Tertinggi: {akh_a['max']:.2f}   Terendah: {akh_a['min']:.2f}   Rata-rata: {akh_a['avg']:.2f}"); y -= 20

    # Signature (right side): Kota, Tanggal, Kepala Sekolah, NIP
    tanggal = datetime.now(timezone.utc).strftime("%d %B %Y")
    kota = settings.get("school_city") or "Purbalingga"
    right_x = width - 2*cm
    sig_top = max(y, 4*cm)
    c.setFont("Helvetica", 10)
    c.drawRightString(right_x, sig_top, f"{kota}, {tanggal}")
    c.drawRightString(right_x, sig_top - 14, "Kepala Sekolah")
    name_y = sig_top - 14 - 1.6*cm
    ks_name = settings.get("principal_name") or "(______________)"
    c.setFont("Helvetica-Bold", 10)
    c.drawRightString(right_x, name_y, ks_name)
    ks_w = c.stringWidth(ks_name, "Helvetica-Bold", 10)
    c.setLineWidth(0.5); c.line(right_x - ks_w, name_y - 2, right_x, name_y - 2)
    if settings.get("principal_nip"):
        c.setFont("Helvetica", 9)
        c.drawRightString(right_x, name_y - 14, f"NIP. {settings['principal_nip']}")

    c.setFont("Helvetica", 6); c.setFillColor(ACCENT)
    c.drawCentredString(width/2, 0.7*cm, "Tim Kurikulum (App by: eka sbn Artmedia)")
    c.save(); buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=laporan_kelas_{kelas_prefix}.pdf"})

# ---------- Include Router ----------
app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------- Startup Seeding ----------
@app.on_event("startup")
async def seed():
    await db.users.create_index("username", unique=True)
    admin_username = os.environ["ADMIN_USERNAME"].lower()
    admin_pw = os.environ["ADMIN_PASSWORD"]
    existing = await db.users.find_one({"username": admin_username})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "username": admin_username,
            "password_hash": hash_password(admin_pw),
            "name": os.environ.get("ADMIN_NAME", "Administrator"),
            "role": "admin",
            "created_at": now_iso(),
        })
        logger.info(f"Seeded admin: {admin_username}")
    # Seed defaults
    defaults = [
        ("guru1", "guru123", "Budi Santoso, S.Pd.", "guru", None, "198501012010011003"),
        ("pengawas1", "pengawas123", "Siti Aminah, S.Pd.", "pengawas", None, None),
        ("siswa1", "siswa123", "Andi Wijaya", "siswa", "7A", None),
        ("siswa2", "siswa123", "Rina Kartika", "siswa", "7A", None),
        ("siswa3", "siswa123", "Doni Prasetyo", "siswa", "7A", None),
    ]
    for uname, pw, name, role, kelas, nip in defaults:
        if not await db.users.find_one({"username": uname}):
            await db.users.insert_one({
                "id": str(uuid.uuid4()), "username": uname, "password_hash": hash_password(pw),
                "name": name, "role": role, "kelas": kelas, "nip": nip, "created_at": now_iso(),
            })
    # Seed settings
    if not await db.settings.find_one({"id": "global"}):
        await db.settings.insert_one({
            "id": "global",
            "app_name": "Asesmen Garuda",
            "school_name": "SD NEGERI 1 PURBALINGGA",
            "school_address": "Jl. Jend. Sudirman No. 1, Purbalingga, Jawa Tengah",
            "school_city": "Purbalingga",
            "principal_name": "Dr. Hj. Sri Wahyuni, M.Pd.",
            "principal_nip": "196801011990032001",
            "kop_line1": "PEMERINTAH KABUPATEN PURBALINGGA",
            "kop_line2": "DINAS PENDIDIKAN DAN KEBUDAYAAN",
            "kop_line3": "",
            "primary_color": "#0A2540",
            "accent_color": "#8B1538",
            "font_family": "IBM Plex Sans",
            "updated_at": now_iso(),
        })

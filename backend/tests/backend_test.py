"""Full backend test for Asesmen Garuda - covers auth, packages, exams, pengawas, guru, reports."""
import os
import io
import time
import pytest
import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") if os.environ.get("REACT_APP_BACKEND_URL") else "https://garuda-test.preview.emergentagent.com"
# BASE from frontend .env; backend routes prefixed with /api
API = f"{BASE}/api"

CREDS = {
    "admin": ("sekolahpurbalingga@gmail.com", "admin123"),
    "guru": ("guru1", "guru123"),
    "pengawas": ("pengawas1", "pengawas123"),
    "siswa": ("siswa1", "siswa123"),
    "siswa2": ("siswa2", "siswa123"),
}

state = {}  # shared state across tests


def _login(role):
    u, p = CREDS[role]
    r = requests.post(f"{API}/auth/login", json={"username": u, "password": p}, timeout=30)
    assert r.status_code == 200, f"Login {role} failed: {r.status_code} {r.text}"
    return r.json()["token"]


def H(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


# -------- Auth --------
def test_01_login_all_roles():
    for role in ["admin", "guru", "pengawas", "siswa"]:
        state[f"tok_{role}"] = _login(role)
        assert state[f"tok_{role}"]


def test_02_auth_me():
    r = requests.get(f"{API}/auth/me", headers=H(state["tok_guru"]))
    assert r.status_code == 200
    assert r.json()["role"] == "guru"


def test_03_login_wrong_password():
    r = requests.post(f"{API}/auth/login", json={"username": "siswa1", "password": "wrong"})
    assert r.status_code == 401


# -------- Admin user create no _id --------
def test_04_admin_create_user_no_id_field():
    tok = state["tok_admin"]
    uname = f"testu_{int(time.time())}"
    r = requests.post(f"{API}/admin/users", headers=H(tok),
                      json={"username": uname, "password": "pw123", "name": "TEST User", "role": "guru"})
    assert r.status_code == 200, r.text
    data = r.json()
    assert "_id" not in data
    assert data["username"] == uname
    state["temp_user_id"] = data["id"]
    # cleanup
    d = requests.delete(f"{API}/admin/users/{data['id']}", headers=H(tok))
    assert d.status_code == 200


# -------- Package create without name --------
def test_05_create_package_no_name():
    tok = state["tok_guru"]
    payload = {
        "mata_pelajaran": "Bahasa Indonesia",
        "kelas": "6A",
        "durasi_menit": 5,
        "persen_literasi": 60,
        "persen_numerasi": 40,
    }
    r = requests.post(f"{API}/packages", headers=H(tok), json=payload)
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["name"] == "Bahasa Indonesia - Kelas 6A"
    assert p["token"] and len(p["token"]) == 6
    state["pid"] = p["id"]


# -------- Add questions --------
def test_06_add_questions():
    tok = state["tok_guru"]; pid = state["pid"]
    qs = [
        {"kelompok": "Literasi", "bentuk": "pg", "nomor": 1, "teks": "Soal PG",
         "pilihan_a": "A", "pilihan_b": "B", "pilihan_c": "C", "pilihan_d": "D",
         "kunci": "A", "score": 1.0},
        {"kelompok": "Numerasi", "bentuk": "isian", "nomor": 2, "teks": "5+3=?",
         "kunci": "8", "score": 1.0},
        {"kelompok": "Literasi", "bentuk": "uraian", "nomor": 3, "teks": "Jelaskan!",
         "kunci": "", "score": 5.0},
    ]
    ids = []
    for q in qs:
        r = requests.post(f"{API}/packages/{pid}/questions", headers=H(tok), json=q)
        assert r.status_code == 200, r.text
        ids.append(r.json()["id"])
    state["qids"] = ids
    # verify
    r = requests.get(f"{API}/packages/{pid}/questions", headers=H(tok))
    assert r.status_code == 200 and len(r.json()) == 3


# -------- Activate --------
def test_07_activate_package():
    tok = state["tok_guru"]; pid = state["pid"]
    r = requests.patch(f"{API}/packages/{pid}/status", headers={"Authorization": f"Bearer {tok}"},
                       data={"status": "aktif"})
    assert r.status_code == 200, r.text


def test_08_get_token():
    tok = state["tok_guru"]; pid = state["pid"]
    r = requests.get(f"{API}/packages/{pid}/token", headers=H(tok))
    assert r.status_code == 200
    t = r.json()["token"]
    assert len(t) == 6 and t.isdigit()
    state["exam_token"] = t


# -------- Siswa flow --------
def test_09_siswa_list_packages():
    tok = state["tok_siswa"]
    r = requests.get(f"{API}/packages", headers=H(tok))
    assert r.status_code == 200
    pkgs = r.json()
    assert any(p["id"] == state["pid"] for p in pkgs), "Aktif package not listed for siswa"


def test_10_start_wrong_token():
    tok = state["tok_siswa"]; pid = state["pid"]
    r = requests.post(f"{API}/exam/{pid}/start", headers={"Authorization": f"Bearer {tok}"},
                      data={"token": "000000"})
    assert r.status_code == 400


def test_11_start_correct_token():
    tok = state["tok_siswa"]; pid = state["pid"]
    r = requests.post(f"{API}/exam/{pid}/start", headers={"Authorization": f"Bearer {tok}"},
                      data={"token": state["exam_token"]})
    assert r.status_code == 200, r.text
    s = r.json()
    state["sid"] = s["id"]
    assert s["package_id"] == pid


def test_12_save_answers():
    tok = state["tok_siswa"]; sid = state["sid"]; qids = state["qids"]
    answers = {
        qids[0]: {"jawaban": "A", "ragu": False},
        qids[1]: {"jawaban": "8", "ragu": False},
        qids[2]: {"jawaban": "Tema cerita adalah persahabatan.", "ragu": False},
    }
    r = requests.post(f"{API}/exam/session/{sid}/save", headers=H(tok), json={"answers": answers})
    assert r.status_code == 200


def test_13_violation():
    tok = state["tok_siswa"]; sid = state["sid"]
    r = requests.post(f"{API}/exam/session/{sid}/violation", headers=H(tok),
                      json={"session_id": sid, "kind": "tab_switch", "detail": "test"})
    assert r.status_code == 200


def test_14_pengawas_activity():
    tok = state["tok_pengawas"]; pid = state["pid"]
    r = requests.get(f"{API}/pengawas/activity?package_id={pid}", headers=H(tok))
    assert r.status_code == 200
    sessions = r.json()
    assert len(sessions) >= 1
    s = next(x for x in sessions if x["id"] == state["sid"])
    assert s["answered_count"] == 3
    assert len(s.get("violations", [])) >= 1


def test_15_pengawas_clear_violations():
    tok = state["tok_pengawas"]; pid = state["pid"]
    r = requests.post(f"{API}/pengawas/clear-violations", headers={"Authorization": f"Bearer {tok}"},
                      data={"package_id": pid})
    assert r.status_code == 200
    # verify cleared
    r2 = requests.get(f"{API}/pengawas/activity?package_id={pid}", headers=H(tok))
    s = next(x for x in r2.json() if x["id"] == state["sid"])
    assert len(s.get("violations", [])) == 0


def test_16_pengawas_get_token():
    tok = state["tok_pengawas"]; pid = state["pid"]
    r = requests.get(f"{API}/packages/{pid}/token", headers=H(tok))
    assert r.status_code == 200
    assert "token" in r.json()


def test_17_submit_exam():
    tok = state["tok_siswa"]; sid = state["sid"]
    r = requests.post(f"{API}/exam/session/{sid}/submit", headers=H(tok))
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["submitted"] is True
    # PG A -> full (score 1); isian '8' -> full (1); uraian pending manual -> 0
    # total_lit = 1 (PG) + 5 (uraian) = 6; got_lit=1; nilai_lit = 1/6*100 = 16.67
    # total_num = 1; got_num=1; nilai_num=100
    # nilai_akhir = 16.67*0.6 + 100*0.4 = 10 + 40 = 50
    assert s["nilai_numerasi"] == pytest.approx(100.0, 0.1)
    assert s["nilai_literasi"] == pytest.approx(100/6, 0.1)
    assert s["nilai_akhir"] == pytest.approx(50.0, 1.0)
    assert s["grade"]["pending_manual"] == 1


def test_18_guru_sessions():
    tok = state["tok_guru"]; pid = state["pid"]
    r = requests.get(f"{API}/guru/sessions?package_id={pid}", headers=H(tok))
    assert r.status_code == 200
    assert len(r.json()) >= 1


def test_19_manual_grade():
    tok = state["tok_guru"]; sid = state["sid"]; qid_uraian = state["qids"][2]
    r = requests.post(f"{API}/guru/manual-grade", headers=H(tok),
                      json={"session_id": sid, "question_id": qid_uraian, "earned": 3})
    assert r.status_code == 200
    # Verify recomputed
    s = requests.get(f"{API}/exam/session/{sid}", headers=H(tok)).json()
    # got_lit now: 1 (pg) + 3 (uraian manual) = 4; total_lit=6 => 66.67
    # nilai_akhir = 66.67*0.6 + 100*0.4 = 40 + 40 = 80
    assert s["nilai_literasi"] == pytest.approx(400/6, 0.1)
    assert s["nilai_akhir"] == pytest.approx(80.0, 1.0)


def test_20_answers_excel():
    tok = state["tok_guru"]; pid = state["pid"]
    r = requests.get(f"{API}/guru/answers-excel?package_id={pid}", headers=H(tok))
    assert r.status_code == 200
    assert "spreadsheet" in r.headers.get("content-type", "")
    assert len(r.content) > 100


def test_21_report_nilai_pdf():
    tok = state["tok_guru"]; pid = state["pid"]
    r = requests.get(f"{API}/reports/nilai/{pid}", headers=H(tok))
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    assert r.content[:4] == b"%PDF"


def test_22_report_answers_pdf():
    tok = state["tok_guru"]; pid = state["pid"]
    r = requests.get(f"{API}/reports/answers/{pid}", headers=H(tok))
    assert r.status_code == 200
    assert r.content[:4] == b"%PDF"


def test_23_report_siswa_pdf():
    tok = state["tok_guru"]; sid = state["sid"]
    r = requests.get(f"{API}/reports/siswa/{sid}", headers=H(tok))
    assert r.status_code == 200
    assert r.content[:4] == b"%PDF"


def test_24_questions_template():
    r = requests.get(f"{API}/packages/questions/template")
    assert r.status_code == 200
    assert "spreadsheet" in r.headers.get("content-type", "")


def test_25_duplicate_package():
    tok = state["tok_guru"]; pid = state["pid"]
    r = requests.post(f"{API}/packages/{pid}/duplicate", headers={"Authorization": f"Bearer {tok}"},
                     data={"kelas": "6B"})
    assert r.status_code == 200, r.text
    dup = r.json()
    assert dup["kelas"] == "6B"
    assert dup["id"] != pid
    assert dup["token"] and len(dup["token"]) == 6
    # verify duplicated questions
    qr = requests.get(f"{API}/packages/{dup['id']}/questions", headers=H(tok))
    assert qr.status_code == 200 and len(qr.json()) == 3
    state["dup_pid"] = dup["id"]


def test_26_delete_package():
    tok = state["tok_guru"]
    r = requests.delete(f"{API}/packages/{state['dup_pid']}", headers=H(tok))
    assert r.status_code == 200
    # Also cleanup main pid
    r2 = requests.delete(f"{API}/packages/{state['pid']}", headers=H(tok))
    assert r2.status_code == 200


def test_27_siswa_cannot_access_other_session():
    tok2 = _login("siswa2")
    # After package deletion, session should be gone too
    r = requests.get(f"{API}/exam/session/{state['sid']}", headers=H(tok2))
    assert r.status_code in (403, 404)

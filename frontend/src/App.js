import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { SettingsProvider } from "@/context/SettingsContext";
import Login from "@/pages/Login";
import AdminPanel from "@/pages/admin/AdminPanel";
import GuruPanel from "@/pages/guru/GuruPanel";
import PengawasPanel from "@/pages/pengawas/PengawasPanel";
import SiswaPanel from "@/pages/siswa/SiswaPanel";
import SiswaExam from "@/pages/siswa/SiswaExam";

function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-slate-500">Memuat...</div>;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (roles && !roles.includes(user.role)) {
    const home = { admin: "/admin", guru: "/guru", pengawas: "/pengawas", siswa: "/siswa" }[user.role] || "/login";
    return <Navigate to={home} replace />;
  }
  return children;
}

function Root() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-slate-500">Memuat...</div>;
  if (!user) return <Navigate to="/login" replace />;
  const home = { admin: "/admin", guru: "/guru", pengawas: "/pengawas", siswa: "/siswa" }[user.role] || "/login";
  return <Navigate to={home} replace />;
}

export default function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <SettingsProvider>
          <AuthProvider>
            <Toaster position="top-right" richColors />
            <Routes>
              <Route path="/" element={<Root />} />
              <Route path="/login" element={<Login />} />
              <Route path="/admin" element={<Protected roles={["admin"]}><AdminPanel /></Protected>} />
              <Route path="/guru" element={<Protected roles={["guru", "admin"]}><GuruPanel /></Protected>} />
              <Route path="/pengawas" element={<Protected roles={["pengawas", "admin"]}><PengawasPanel /></Protected>} />
              <Route path="/siswa" element={<Protected roles={["siswa"]}><SiswaPanel /></Protected>} />
              <Route path="/siswa/exam/:sid" element={<Protected roles={["siswa"]}><SiswaExam /></Protected>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AuthProvider>
        </SettingsProvider>
      </BrowserRouter>
    </div>
  );
}

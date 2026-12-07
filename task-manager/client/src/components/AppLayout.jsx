import { useState } from "react";
import { NavLink, Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ROLE_LABELS } from "../utils/api";
import {
  IconDashboard,
  IconFolder,
  IconTasks,
  IconEmployees,
  IconUsers,
  IconLogout,
  IconMenu,
} from "./Icons";

const PAGE_TITLES = {
  "/dashboard": "Tableau de bord",
  "/projects": "Gestion des Projets",
  "/tasks": "Gestion des Tâches",
  "/employees": "Gestion des Employés",
  "/users": "Gestion des Utilisateurs",
};

const AppLayout = ({ children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  if (!user) {
    return (
      <>
        <nav className="navbar">
          <div className="nav-container">
            <Link to="/login" className="nav-brand">
              <span className="brand-badge">PM</span>
              <span>TaskFlow Pro</span>
            </Link>
            <div className="nav-actions">
              <Link to="/login" className="btn-primary-sm">
                Connexion
              </Link>
            </div>
          </div>
        </nav>
        {children}
      </>
    );
  }

  const initials = (user.name || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const currentTitle =
    PAGE_TITLES[location.pathname] ||
    (location.pathname.startsWith("/projects/") ? "Détail du Projet" : "Espace de travail");

  const todayLabel = new Date().toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <Link to="/dashboard" className="nav-brand" onClick={() => setSidebarOpen(false)}>
            <span className="brand-badge">PM</span>
            <div>
              <div className="brand-name">TaskFlow Pro</div>
              <div className="brand-sub">Gestion & Suivi</div>
            </div>
          </Link>
        </div>

        <div className="sidebar-section-label">Navigation</div>
        <nav className="sidebar-nav">
          <NavLink
            to="/dashboard"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
          >
            <IconDashboard />
            <span>Tableau de bord</span>
          </NavLink>
          <NavLink
            to="/projects"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
          >
            <IconFolder />
            <span>Projets</span>
          </NavLink>
          <NavLink
            to="/tasks"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
          >
            <IconTasks />
            <span>Tâches</span>
          </NavLink>

          {user.role === "admin" && (
            <>
              <div className="sidebar-section-label" style={{ marginTop: "14px" }}>
                Administration
              </div>
              <NavLink
                to="/employees"
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
              >
                <IconEmployees />
                <span>Employés</span>
              </NavLink>
              <NavLink
                to="/users"
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
              >
                <IconUsers />
                <span>Utilisateurs</span>
              </NavLink>
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user-card">
            <div className="avatar-circle">{initials}</div>
            <div className="sidebar-user-info">
              <div className="sidebar-user-name">{user.name}</div>
              <span className={`role-pill role-${user.role}`}>
                {ROLE_LABELS[user.role] || user.role}
              </span>
            </div>
          </div>
          <button onClick={handleLogout} className="btn-logout-full">
            <IconLogout size={16} />
            <span>Déconnexion</span>
          </button>
        </div>
      </aside>

      <div className="app-main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Ouvrir le menu"
            >
              <IconMenu />
            </button>
            <div>
              <h1 className="topbar-title">{currentTitle}</h1>
              <span className="topbar-date">{todayLabel}</span>
            </div>
          </div>
          <div className="topbar-right">
            <span className={`role-pill role-${user.role}`}>
              {ROLE_LABELS[user.role] || user.role}
            </span>
          </div>
        </header>

        <main className="app-content">{children}</main>
      </div>
    </div>
  );
};

export default AppLayout;

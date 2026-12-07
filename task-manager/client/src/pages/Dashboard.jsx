import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiRequest, ROLE_LABELS, formatDateFr, isOverdueClient } from "../utils/api";
import { IconFolder, IconTasks, IconClock } from "../components/Icons";

const AnimatedNumber = ({ value }) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame;
    const duration = 420;
    const start = performance.now();
    const target = Number(value) || 0;

    const tick = (now) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{display}</>;
};

const InteractiveDonutChart = ({ segments, total }) => {
  const [hovered, setHovered] = useState(null);
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  const activeSeg = segments.find((s) => s.label === hovered);

  return (
    <div className="donut-wrapper">
      <svg viewBox="0 0 160 160" className="donut-svg">
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="transparent"
          stroke="var(--bg-surface)"
          strokeWidth="18"
        />
        {total > 0 &&
          segments.map((seg) => {
            if (seg.value === 0) return null;
            const fraction = seg.value / total;
            const dashArray = `${fraction * circumference} ${circumference}`;
            const dashOffset = -cumulative * circumference;
            cumulative += fraction;
            const isActive = hovered === seg.label;
            return (
              <circle
                key={seg.label}
                cx="80"
                cy="80"
                r={radius}
                fill="transparent"
                stroke={seg.color}
                strokeWidth={isActive ? "22" : "18"}
                strokeDasharray={dashArray}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 80 80)"
                style={{ cursor: "pointer", transition: "stroke-width 0.2s ease" }}
                onMouseEnter={() => setHovered(seg.label)}
                onMouseLeave={() => setHovered(null)}
              />
            );
          })}
        <text x="80" y="75" textAnchor="middle" className="donut-number">
          {activeSeg ? activeSeg.value : total}
        </text>
        <text x="80" y="95" textAnchor="middle" className="donut-sub">
          {activeSeg
            ? `${Math.round((activeSeg.value / (total || 1)) * 100)}%`
            : "tâches"}
        </text>
      </svg>
      <div className="chart-legend">
        {segments.map((seg) => (
          <div
            key={seg.label}
            className={`legend-item ${hovered === seg.label ? "legend-active" : ""}`}
            onMouseEnter={() => setHovered(seg.label)}
            onMouseLeave={() => setHovered(null)}
          >
            <span className="legend-dot" style={{ background: seg.color }} />
            <span>{seg.label}</span>
            <strong>{seg.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
};

const Dashboard = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [stats, setStats] = useState(null);
  const [recentTasks, setRecentTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStats = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const data = await apiRequest("/dashboard/stats");
      setStats(data.stats);
      setRecentTasks(data.recentTasks || []);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const handleQuickStatus = async (taskId, newStatus) => {
    try {
      await apiRequest(`/tasks/${taskId}`, {
        method: "PUT",
        body: JSON.stringify({ statut: newStatus }),
      });
      showToast(`Statut mis à jour : ${newStatus}`);
      await loadStats(true);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="skeleton-hero" />
        <div className="kpi-grid">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="skeleton-card" />
          ))}
        </div>
      </div>
    );
  }

  const taskSegments = stats
    ? [
        { label: "Terminées", value: stats.completedTasks, color: "#15803d" },
        { label: "En cours", value: stats.inProgressTasks, color: "#1d4ed8" },
        { label: "Non commencées", value: stats.notStartedTasks, color: "#71717a" },
      ]
    : [];

  const priorityMax = stats
    ? Math.max(
        1,
        stats.tasksByPriority.Haute,
        stats.tasksByPriority.Moyenne,
        stats.tasksByPriority.Faible
      )
    : 1;

  return (
    <div className="page-container">
      <div className="welcome-card">
        <div>
          <span className="hero-eyebrow">Espace {ROLE_LABELS[user?.role] || user?.role}</span>
          <h2>Bienvenue, {user?.name}</h2>
          <p>
            Pilotez vos projets, suivez vos échéances et analysez l'avancement en temps réel.
          </p>
        </div>
        <div className="welcome-actions">
          <Link to="/projects" className="btn-secondary">
            <IconFolder size={16} />
            <span>Projets</span>
          </Link>
          <Link to="/tasks" className="btn-primary-sm">
            <IconTasks size={16} />
            <span>Tâches</span>
          </Link>
        </div>
      </div>

      {error && <div className="alert-error">⚠️ {error}</div>}

      {stats && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-index">01</span>
              <span className="kpi-label">Nombre de projets</span>
              <span className="kpi-value">
                <AnimatedNumber value={stats.totalProjects} />
              </span>
              <span className="kpi-sub">{stats.inProgressProjects} en cours</span>
            </div>

            <div className="kpi-card">
              <span className="kpi-index">02</span>
              <span className="kpi-label">Nombre de tâches</span>
              <span className="kpi-value">
                <AnimatedNumber value={stats.totalTasks} />
              </span>
              <span className="kpi-sub">Toutes priorités confondues</span>
            </div>

            <div className="kpi-card kpi-success">
              <span className="kpi-index">03</span>
              <span className="kpi-label">Tâches terminées</span>
              <span className="kpi-value">
                <AnimatedNumber value={stats.completedTasks} />
              </span>
              <span className="kpi-sub">
                {stats.totalTasks > 0
                  ? `${Math.round((stats.completedTasks / stats.totalTasks) * 100)}% achevées`
                  : "0%"}
              </span>
            </div>

            <div className="kpi-card kpi-indigo">
              <span className="kpi-index">04</span>
              <span className="kpi-label">Tâches en cours</span>
              <span className="kpi-value">
                <AnimatedNumber value={stats.inProgressTasks} />
              </span>
              <span className="kpi-sub">Actuellement en traitement</span>
            </div>

            <div className="kpi-card">
              <span className="kpi-index">05</span>
              <span className="kpi-label">Non commencées</span>
              <span className="kpi-value">
                <AnimatedNumber value={stats.notStartedTasks} />
              </span>
              <span className="kpi-sub">En attente de démarrage</span>
            </div>

            <div className={`kpi-card ${stats.overdueTasks > 0 ? "kpi-danger" : ""}`}>
              <span className="kpi-index">06</span>
              <span className="kpi-label">Tâches en retard</span>
              <span className="kpi-value">
                <AnimatedNumber value={stats.overdueTasks} />
              </span>
              <span className="kpi-sub">
                {stats.overdueTasks > 0 ? "Action requise" : "Tout est à jour"}
              </span>
            </div>

            <div className="kpi-card kpi-success">
              <span className="kpi-index">07</span>
              <span className="kpi-label">Projets terminés</span>
              <span className="kpi-value">
                <AnimatedNumber value={stats.completedProjects} />
              </span>
              <span className="kpi-sub">Sur {stats.totalProjects} projet(s)</span>
            </div>
          </div>

          <div className="charts-grid">
            <div className="panel-card">
              <h3>Répartition des tâches par statut</h3>
              <InteractiveDonutChart segments={taskSegments} total={stats.totalTasks} />
            </div>

            <div className="panel-card">
              <h3>Distribution par priorité</h3>
              <div className="bar-chart">
                {[
                  { label: "Haute", value: stats.tasksByPriority.Haute, color: "#dc2626" },
                  { label: "Moyenne", value: stats.tasksByPriority.Moyenne, color: "#b45309" },
                  { label: "Faible", value: stats.tasksByPriority.Faible, color: "#15803d" },
                ].map((item) => (
                  <div key={item.label} className="bar-row">
                    <div className="bar-header">
                      <span>{item.label}</span>
                      <strong>
                        {item.value} (
                        {stats.totalTasks > 0
                          ? Math.round((item.value / stats.totalTasks) * 100)
                          : 0}
                        %)
                      </strong>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{
                          width: `${(item.value / priorityMax) * 100}%`,
                          background: item.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel-card panel-wide">
              <div className="panel-header">
                <h3>Avancement global des projets</h3>
                <Link to="/projects" className="text-link">
                  Voir tous les projets →
                </Link>
              </div>
              {stats.projectsProgress.length === 0 ? (
                <p className="empty-text">Aucun projet à afficher.</p>
              ) : (
                <div className="progress-list">
                  {stats.projectsProgress.map((proj) => (
                    <div key={proj._id} className="progress-item">
                      <div className="progress-meta">
                        <Link to={`/projects/${proj._id}`} className="project-link">
                          <span className="code-tag">{proj.identifiant}</span> {proj.nom}
                        </Link>
                        <div className="progress-right">
                          <span
                            className={`status-badge status-${proj.statut.replace(/\s+/g, "-")}`}
                          >
                            {proj.statut}
                          </span>
                          <span className="progress-pct">
                            {proj.completedTasks}/{proj.totalTasks} ({proj.percentage}%)
                          </span>
                        </div>
                      </div>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{
                            width: `${proj.percentage}%`,
                            background:
                              proj.statut === "Terminé"
                                ? "#15803d"
                                : "var(--primary)",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-header">
              <h3>Suivi rapide des tâches récentes</h3>
              <Link to="/tasks" className="text-link">
                Ouvrir le tableau complet →
              </Link>
            </div>
            {recentTasks.length === 0 ? (
              <p className="empty-text">Aucune tâche disponible.</p>
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Titre</th>
                      <th>Projet</th>
                      <th>Employé</th>
                      <th>Priorité</th>
                      <th>Statut (interactif)</th>
                      <th>Date limite</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTasks.map((t) => {
                      const overdue = isOverdueClient(t);
                      return (
                        <tr key={t._id}>
                          <td>
                            <span className="code-tag">{t.identifiant}</span>
                          </td>
                          <td>
                            <strong>{t.titre}</strong>
                          </td>
                          <td>
                            {t.projet ? (
                              <Link to={`/projects/${t.projet._id}`} className="project-link">
                                {t.projet.nom}
                              </Link>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td>{t.employe?.nom || <span className="muted">Non assignée</span>}</td>
                          <td>
                            <span className={`priority-badge priority-${t.priorite}`}>
                              {t.priorite}
                            </span>
                          </td>
                          <td>
                            {user?.role === "chef_projet" ||
                            (user?.role === "employe" &&
                              t.employe &&
                              String(t.employe._id) === String(user.employeeId)) ? (
                              <select
                                className="inline-select"
                                value={t.statut}
                                onChange={(e) => handleQuickStatus(t._id, e.target.value)}
                              >
                                <option value="Non commencée">Non commencée</option>
                                <option value="En cours">En cours</option>
                                <option value="Terminée">Terminée</option>
                              </select>
                            ) : (
                              <span
                                className={`status-badge status-${t.statut.replace(/\s+/g, "-")}`}
                              >
                                {t.statut}
                              </span>
                            )}
                          </td>
                          <td className={overdue ? "text-danger" : ""}>
                            <span className="inline-date">
                              <IconClock size={13} />
                              {formatDateFr(t.dateLimite)}
                            </span>
                            {overdue && <span className="overdue-pill">En retard</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default Dashboard;

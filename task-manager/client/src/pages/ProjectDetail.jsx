import { useState, useEffect, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { IconPlus } from "../components/Icons";
import { apiRequest, formatDateFr, toInputDate, isOverdueClient } from "../utils/api";

const ProjectDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const canManage = user?.role === "chef_projet";

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [taskForm, setTaskForm] = useState({
    titre: "",
    description: "",
    statut: "Non commencée",
    priorite: "Moyenne",
    dateLimite: "",
    employe: "",
  });
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadDetail = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiRequest(`/projects/${id}`);
      setProject(data.project);
      setTasks(data.tasks || []);
      setError("");
      if (canManage) {
        const empData = await apiRequest("/employees");
        setEmployees(empData.employees || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id, canManage]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleStatusChange = async (taskId, newStatus) => {
    try {
      await apiRequest(`/tasks/${taskId}`, {
        method: "PUT",
        body: JSON.stringify({ statut: newStatus }),
      });
      showToast("Statut mis à jour et avancement du projet recalculé");
      await loadDetail();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    setFormError("");
    try {
      setSaving(true);
      await apiRequest("/tasks", {
        method: "POST",
        body: JSON.stringify({
          ...taskForm,
          projet: id,
          employe: taskForm.employe || null,
        }),
      });
      setModalOpen(false);
      setTaskForm({
        titre: "",
        description: "",
        statut: "Non commencée",
        priorite: "Moyenne",
        dateLimite: "",
        employe: "",
      });
      showToast("Tâche ajoutée au projet");
      await loadDetail();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="skeleton-hero" />
        <div className="skeleton-card" style={{ height: "240px" }} />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="page-container">
        <div className="alert-error">⚠️ {error || "Projet introuvable"}</div>
        <Link to="/projects" className="btn-secondary">
          ← Retour aux projets
        </Link>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="breadcrumb">
        <Link to="/projects">← Retour aux projets</Link>
      </div>

      <div className="panel-card">
        <div className="project-detail-header">
          <div>
            <div className="project-card-top" style={{ justifyContent: "flex-start", gap: "10px" }}>
              <span className="code-tag">{project.identifiant}</span>
              <span className={`status-badge status-${project.statut.replace(/\s+/g, "-")}`}>
                {project.statut}
              </span>
            </div>
            <h2 style={{ marginTop: "8px" }}>{project.nom}</h2>
            <p className="page-subtitle" style={{ marginTop: "6px" }}>
              {project.description || "Aucune description"}
            </p>
          </div>
          {canManage && (
            <button onClick={() => setModalOpen(true)} className="btn-primary-sm">
              <IconPlus />
              <span>Ajouter une tâche</span>
            </button>
          )}
        </div>

        <div className="detail-meta-grid">
          <div>
            <span className="meta-label">Date de début</span>
            <strong>{formatDateFr(project.dateDebut)}</strong>
          </div>
          <div>
            <span className="meta-label">Date de fin</span>
            <strong>{formatDateFr(project.dateFin)}</strong>
          </div>
          <div>
            <span className="meta-label">Chef de projet</span>
            <strong>{project.chefDeProjet?.name || "—"}</strong>
          </div>
          <div>
            <span className="meta-label">Avancement</span>
            <strong>
              {project.completedTasks}/{project.totalTasks} tâches ({project.progress}%)
            </strong>
          </div>
        </div>

        <div className="bar-track" style={{ marginTop: "16px" }}>
          <div
            className="bar-fill"
            style={{
              width: `${project.progress}%`,
              background:
                project.statut === "Terminé"
                  ? "#15803d"
                  : "var(--primary)",
            }}
          />
        </div>
      </div>

      <div className="panel-card">
        <h3>Tâches du projet ({tasks.length})</h3>
        {tasks.length === 0 ? (
          <p className="empty-text" style={{ marginTop: "12px" }}>
            Aucune tâche associée à ce projet pour le moment.
          </p>
        ) : (
          <div className="table-responsive" style={{ marginTop: "16px" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Titre</th>
                  <th>Employé assigné</th>
                  <th>Priorité</th>
                  <th>Statut</th>
                  <th>Date limite</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => {
                  const isMine =
                    user?.role === "employe" &&
                    t.employe &&
                    String(t.employe._id) === String(user.employeeId);
                  const canEditStatus = canManage || isMine;
                  const overdue = isOverdueClient(t);

                  return (
                    <tr key={t._id}>
                      <td>
                        <span className="code-tag">{t.identifiant}</span>
                      </td>
                      <td>
                        <strong>{t.titre}</strong>
                        {isMine && <span className="my-task-pill">Ma tâche</span>}
                        {t.description && <div className="muted-sm">{t.description}</div>}
                      </td>
                      <td>{t.employe?.nom || <span className="muted">Non assignée</span>}</td>
                      <td>
                        <span className={`priority-badge priority-${t.priorite}`}>
                          {t.priorite}
                        </span>
                      </td>
                      <td>
                        {canEditStatus ? (
                          <select
                            className="inline-select"
                            value={t.statut}
                            onChange={(e) => handleStatusChange(t._id, e.target.value)}
                          >
                            <option value="Non commencée">Non commencée</option>
                            <option value="En cours">En cours</option>
                            <option value="Terminée">Terminée</option>
                          </select>
                        ) : (
                          <span className={`status-badge status-${t.statut.replace(/\s+/g, "-")}`}>
                            {t.statut}
                          </span>
                        )}
                      </td>
                      <td className={overdue ? "text-danger" : ""}>
                        {formatDateFr(t.dateLimite)} {overdue ? "(En retard)" : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Nouvelle tâche — {project.nom}</h3>
              <button className="modal-close" onClick={() => setModalOpen(false)}>
                ✕
              </button>
            </div>
            {formError && <div className="alert-error">⚠️ {formError}</div>}

            <form onSubmit={handleCreateTask} className="auth-form">
              <div className="form-group">
                <label>Titre *</label>
                <input
                  type="text"
                  value={taskForm.titre}
                  onChange={(e) => setTaskForm({ ...taskForm, titre: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  rows="2"
                  value={taskForm.description}
                  onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Priorité</label>
                  <select
                    value={taskForm.priorite}
                    onChange={(e) => setTaskForm({ ...taskForm, priorite: e.target.value })}
                  >
                    <option value="Faible">Faible</option>
                    <option value="Moyenne">Moyenne</option>
                    <option value="Haute">Haute</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Statut</label>
                  <select
                    value={taskForm.statut}
                    onChange={(e) => setTaskForm({ ...taskForm, statut: e.target.value })}
                  >
                    <option value="Non commencée">Non commencée</option>
                    <option value="En cours">En cours</option>
                    <option value="Terminée">Terminée</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>
                    Date limite * ({formatDateFr(project.dateDebut)} - {formatDateFr(project.dateFin)})
                  </label>
                  <input
                    type="date"
                    min={toInputDate(project.dateDebut)}
                    max={toInputDate(project.dateFin)}
                    value={taskForm.dateLimite}
                    onChange={(e) => setTaskForm({ ...taskForm, dateLimite: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Employé assigné (facultatif)</label>
                  <select
                    value={taskForm.employe}
                    onChange={(e) => setTaskForm({ ...taskForm, employe: e.target.value })}
                  >
                    <option value="">-- Non assignée --</option>
                    {employees.map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {emp.nom} ({emp.poste})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Annuler
                </button>
                <button type="submit" className="btn-primary-sm" disabled={saving}>
                  {saving ? "Création..." : "Créer la tâche"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectDetail;

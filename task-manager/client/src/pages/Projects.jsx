import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";
import { IconPlus, IconClock } from "../components/Icons";
import { apiRequest, formatDateFr, toInputDate } from "../utils/api";

const EMPTY_FORM = {
  nom: "",
  description: "",
  dateDebut: "",
  dateFin: "",
  chefDeProjet: "",
};

const Projects = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canManage = user?.role === "chef_projet";

  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiRequest("/projects");
      setProjects(data.projects || []);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, chefDeProjet: user?.id || "" });
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (project) => {
    setEditingId(project._id);
    setForm({
      nom: project.nom,
      description: project.description || "",
      dateDebut: toInputDate(project.dateDebut),
      dateFin: toInputDate(project.dateFin),
      chefDeProjet: project.chefDeProjet?._id || "",
    });
    setFormError("");
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    try {
      setSaving(true);
      if (editingId) {
        await apiRequest(`/projects/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(form),
        });
        showToast("Projet mis à jour avec succès");
      } else {
        await apiRequest("/projects", {
          method: "POST",
          body: JSON.stringify(form),
        });
        showToast("Nouveau projet créé");
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!confirmTarget) return;
    try {
      setDeleting(true);
      await apiRequest(`/projects/${confirmTarget._id}`, { method: "DELETE" });
      showToast(`Projet "${confirmTarget.nom}" supprimé`);
      setConfirmTarget(null);
      await loadData();
    } catch (err) {
      showToast(err.message, "error");
      setConfirmTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = projects.filter((p) => {
    const matchesSearch =
      !search.trim() ||
      p.nom.toLowerCase().includes(search.trim().toLowerCase()) ||
      (p.identifiant || "").toLowerCase().includes(search.trim().toLowerCase());
    const matchesStatus = !statusFilter || p.statut === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h2>Portefeuille des Projets</h2>
          <p className="page-subtitle">
            {user?.role === "employe"
              ? "Projets auxquels vous participez"
              : user?.role === "chef_projet"
              ? "Créez, modifiez et suivez l'état automatique de vos projets"
              : "Consultation globale et supervision de tous les projets"}
          </p>
        </div>
        {canManage && (
          <button onClick={openCreateModal} className="btn-primary-sm">
            <IconPlus />
            <span>Nouveau projet</span>
          </button>
        )}
      </div>

      <div className="filters-bar">
        <input
          type="text"
          className="search-input"
          placeholder="Rechercher un projet par nom ou code..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="filter-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">Tous les statuts</option>
          <option value="Non commencé">Non commencé</option>
          <option value="En cours">En cours</option>
          <option value="Terminé">Terminé</option>
        </select>
      </div>

      {loading ? (
        <div className="cards-grid">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton-card" style={{ height: "220px" }} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel-card empty-state">
          <p>Aucun projet trouvé.</p>
        </div>
      ) : (
        <div className="cards-grid">
          {filtered.map((project) => (
            <div key={project._id} className="project-card modern-card-hover">
              <div className="project-card-top">
                <span className="code-tag">{project.identifiant}</span>
                <span
                  className={`status-badge status-${project.statut.replace(/\s+/g, "-")}`}
                >
                  {project.statut}
                </span>
              </div>

              <h3 className="project-title">
                <Link to={`/projects/${project._id}`}>{project.nom}</Link>
              </h3>
              <p className="project-desc">
                {project.description || "Aucune description renseignée."}
              </p>

              <div className="project-meta">
                <div className="inline-date">
                  <IconClock size={14} />
                  <span>
                    {formatDateFr(project.dateDebut)} → {formatDateFr(project.dateFin)}
                  </span>
                </div>
                <div>
                  <span className="meta-label">Chef de projet :</span>{" "}
                  {project.chefDeProjet?.name || "—"}
                </div>
              </div>

              <div className="project-progress">
                <div className="bar-header">
                  <span>
                    Tâches : {project.completedTasks}/{project.totalTasks}
                  </span>
                  <strong>{project.progress}%</strong>
                </div>
                <div className="bar-track">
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

              <div className="card-actions">
                <Link to={`/projects/${project._id}`} className="btn-secondary-xs">
                  Ouvrir
                </Link>
                {canManage && (
                  <>
                    <button
                      onClick={() => openEditModal(project)}
                      className="btn-secondary-xs"
                    >
                      Modifier
                    </button>
                    <button
                      onClick={() => setConfirmTarget(project)}
                      className="btn-danger-xs"
                    >
                      Supprimer
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingId ? "Modifier le projet" : "Créer un nouveau projet"}</h3>
              <button className="modal-close" onClick={() => setModalOpen(false)}>
                ✕
              </button>
            </div>

            {formError && <div className="alert-error">⚠️ {formError}</div>}

            <form onSubmit={handleSubmit} className="auth-form">
              <div className="form-group">
                <label>Nom du projet *</label>
                <input
                  type="text"
                  value={form.nom}
                  onChange={(e) => setForm({ ...form, nom: e.target.value })}
                  placeholder="Ex : Refonte Portail Client"
                  required
                />
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea
                  rows="3"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Objectifs et périmètre du projet..."
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Date de début *</label>
                  <input
                    type="date"
                    value={form.dateDebut}
                    onChange={(e) => setForm({ ...form, dateDebut: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Date de fin *</label>
                  <input
                    type="date"
                    min={form.dateDebut || undefined}
                    value={form.dateFin}
                    onChange={(e) => setForm({ ...form, dateFin: e.target.value })}
                    required
                  />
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
                  {saving ? "Enregistrement..." : editingId ? "Enregistrer" : "Créer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title="Supprimer le projet"
        message={`Voulez-vous vraiment supprimer le projet "${confirmTarget?.nom}" ? (Impossible s'il contient encore des tâches.)`}
        confirmText="Supprimer"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
};

export default Projects;

import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";
import { IconKanban, IconList, IconPlus, IconClock } from "../components/Icons";
import { apiRequest, formatDateFr, toInputDate, isOverdueClient } from "../utils/api";

const EMPTY_TASK = {
  titre: "",
  description: "",
  statut: "Non commencée",
  priorite: "Moyenne",
  dateLimite: "",
  projet: "",
  employe: "",
};

const KANBAN_COLUMNS = [
  { key: "Non commencée", label: "Non commencée", accent: "col-slate" },
  { key: "En cours", label: "En cours", accent: "col-indigo" },
  { key: "Terminée", label: "Terminée", accent: "col-emerald" },
];

const Tasks = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canManage = user?.role === "chef_projet";
  const canViewEmployees = user?.role === "chef_projet" || user?.role === "admin";

  const isMyTask = (task) =>
    user?.role === "employe" &&
    task?.employe &&
    String(task.employe._id || task.employe) === String(user.employeeId);

  const canEditTaskStatus = (task) => canManage || isMyTask(task);

  const [viewMode, setViewMode] = useState("kanban");
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  const [filters, setFilters] = useState({
    search: "",
    projet: "",
    employe: "",
    statut: "",
    priorite: "",
    dateLimite: "",
    dateMode: "lte",
    overdue: false,
    sortBy: "dateLimite",
    sortOrder: "asc",
  });
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [detailTask, setDetailTask] = useState(null);

  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_TASK);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadMetadata = useCallback(async () => {
    try {
      const projData = await apiRequest("/projects");
      setProjects(projData.projects || []);
      if (canViewEmployees) {
        const empData = await apiRequest("/employees");
        setEmployees(empData.employees || []);
      }
    } catch (err) {
      console.error(err);
    }
  }, [canViewEmployees]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(filters.search.trim()), 220);
    return () => clearTimeout(t);
  }, [filters.search]);

  const loadTasks = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const params = new URLSearchParams();
        if (debouncedSearch) params.set("search", debouncedSearch);
        if (filters.projet) params.set("projet", filters.projet);
        if (filters.employe) params.set("employe", filters.employe);
        if (filters.statut) params.set("statut", filters.statut);
        if (filters.priorite) params.set("priorite", filters.priorite);
        if (filters.dateLimite) {
          params.set("dateLimite", filters.dateLimite);
          params.set("dateMode", filters.dateMode);
        }
        if (filters.overdue) params.set("overdue", "true");
        params.set("sortBy", filters.sortBy);
        params.set("sortOrder", filters.sortOrder);

        const data = await apiRequest(`/tasks?${params.toString()}`);
        setTasks(data.tasks || []);
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        setLoading(false);
      }
    },
    [
      debouncedSearch,
      filters.projet,
      filters.employe,
      filters.statut,
      filters.priorite,
      filters.dateLimite,
      filters.dateMode,
      filters.overdue,
      filters.sortBy,
      filters.sortOrder,
      showToast,
    ]
  );

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const openCreateModal = (defaultStatus = "Non commencée") => {
    setEditingId(null);
    setForm({
      ...EMPTY_TASK,
      statut: defaultStatus,
      projet: projects[0]?._id || "",
    });
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (task) => {
    setEditingId(task._id);
    setForm({
      titre: task.titre,
      description: task.description || "",
      statut: task.statut,
      priorite: task.priorite,
      dateLimite: toInputDate(task.dateLimite),
      projet: task.projet?._id || "",
      employe: task.employe?._id || "",
    });
    setFormError("");
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    try {
      setSaving(true);
      const payload = { ...form, employe: form.employe || null };
      if (editingId) {
        await apiRequest(`/tasks/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        showToast("Tâche mise à jour avec succès");
      } else {
        await apiRequest("/tasks", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        showToast("Nouvelle tâche créée");
      }
      setModalOpen(false);
      await loadTasks(true);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleInlineUpdate = async (taskId, patch, successMsg = "Tâche mise à jour") => {
    try {
      await apiRequest(`/tasks/${taskId}`, {
        method: "PUT",
        body: JSON.stringify(patch),
      });
      showToast(successMsg);
      await loadTasks(true);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const confirmDelete = async () => {
    if (!confirmTarget) return;
    try {
      setDeleting(true);
      await apiRequest(`/tasks/${confirmTarget._id}`, { method: "DELETE" });
      showToast(`Tâche "${confirmTarget.titre}" supprimée`);
      setConfirmTarget(null);
      await loadTasks(true);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleDropOnColumn = async (targetStatus) => {
    setDragOverCol(null);
    if (!draggedTaskId) return;
    const task = tasks.find((t) => t._id === draggedTaskId);
    setDraggedTaskId(null);
    if (!task || !canEditTaskStatus(task) || task.statut === targetStatus) return;

    // Optimistic update for snappy feel
    setTasks((prev) =>
      prev.map((t) => (t._id === task._id ? { ...t, statut: targetStatus } : t))
    );
    try {
      await apiRequest(`/tasks/${task._id}`, {
        method: "PUT",
        body: JSON.stringify({ statut: targetStatus }),
      });
      showToast(`"${task.titre}" déplacée vers ${targetStatus}`);
      await loadTasks(true);
    } catch (err) {
      showToast(err.message, "error");
      await loadTasks(true);
    }
  };

  const resetFilters = () => {
    setFilters({
      search: "",
      projet: "",
      employe: "",
      statut: "",
      priorite: "",
      dateLimite: "",
      dateMode: "lte",
      overdue: false,
      sortBy: "dateLimite",
      sortOrder: "asc",
    });
  };

  const selectedProject = projects.find((p) => p._id === form.projet);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h2>Espace des Tâches</h2>
          <p className="page-subtitle">
            {user?.role === "employe"
              ? "Consultez les tâches de vos projets et mettez à jour le statut de vos propres tâches"
              : "Organisez, filtrez, triez et glissez-déposez vos tâches en temps réel"}
          </p>
        </div>

        <div className="header-toolbar">
          <div className="view-toggle">
            <button
              type="button"
              className={`toggle-btn ${viewMode === "kanban" ? "active" : ""}`}
              onClick={() => setViewMode("kanban")}
            >
              <IconKanban />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              className={`toggle-btn ${viewMode === "table" ? "active" : ""}`}
              onClick={() => setViewMode("table")}
            >
              <IconList />
              <span>Tableau</span>
            </button>
          </div>

          {canManage && (
            <button
              onClick={() => openCreateModal("Non commencée")}
              className="btn-primary-sm"
              disabled={projects.length === 0}
            >
              <IconPlus />
              <span>Nouvelle tâche</span>
            </button>
          )}
        </div>
      </div>

      <div className="panel-card filters-panel">
        <div className="filters-grid">
          <input
            type="text"
            className="search-input"
            placeholder="Rechercher une tâche par titre..."
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
          />

          <select
            className="filter-select"
            value={filters.projet}
            onChange={(e) => setFilters({ ...filters, projet: e.target.value })}
          >
            <option value="">Tous les projets</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.nom}
              </option>
            ))}
          </select>

          {canViewEmployees ? (
            <select
              className="filter-select"
              value={filters.employe}
              onChange={(e) => setFilters({ ...filters, employe: e.target.value })}
            >
              <option value="">Tous les employés</option>
              <option value="unassigned">Non assignée</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.nom}
                </option>
              ))}
            </select>
          ) : (
            <select
              className="filter-select"
              value={filters.employe}
              onChange={(e) => setFilters({ ...filters, employe: e.target.value })}
            >
              <option value="">Toutes les tâches du projet</option>
              <option value="mine">Mes tâches uniquement</option>
            </select>
          )}

          <select
            className="filter-select"
            value={filters.statut}
            onChange={(e) => setFilters({ ...filters, statut: e.target.value })}
          >
            <option value="">Tous les statuts</option>
            <option value="Non commencée">Non commencée</option>
            <option value="En cours">En cours</option>
            <option value="Terminée">Terminée</option>
          </select>

          <select
            className="filter-select"
            value={filters.priorite}
            onChange={(e) => setFilters({ ...filters, priorite: e.target.value })}
          >
            <option value="">Toutes les priorités</option>
            <option value="Haute">Haute</option>
            <option value="Moyenne">Moyenne</option>
            <option value="Faible">Faible</option>
          </select>

          <div className="date-filter-group">
            <select
              className="filter-select"
              value={filters.dateMode}
              onChange={(e) => setFilters({ ...filters, dateMode: e.target.value })}
              aria-label="Mode de filtre date limite"
            >
              <option value="lte">Échéance ≤</option>
              <option value="exact">Échéance =</option>
            </select>
            <input
              type="date"
              className="filter-select"
              title="Filtrer par date limite"
              value={filters.dateLimite}
              onChange={(e) => setFilters({ ...filters, dateLimite: e.target.value })}
            />
          </div>

          <select
            className="filter-select"
            value={`${filters.sortBy}:${filters.sortOrder}`}
            onChange={(e) => {
              const [sortBy, sortOrder] = e.target.value.split(":");
              setFilters({ ...filters, sortBy, sortOrder });
            }}
          >
            <option value="dateLimite:asc">Trier : Date limite ↑</option>
            <option value="dateLimite:desc">Trier : Date limite ↓</option>
            <option value="priorite:desc">Trier : Priorité (Haute → Faible)</option>
            <option value="priorite:asc">Trier : Priorité (Faible → Haute)</option>
            <option value="statut:asc">Trier : Statut</option>
            <option value="titre:asc">Trier : Titre (A → Z)</option>
          </select>

          <label className="checkbox-filter">
            <input
              type="checkbox"
              checked={filters.overdue}
              onChange={(e) => setFilters({ ...filters, overdue: e.target.checked })}
            />
            En retard
          </label>

          <button type="button" className="btn-secondary-xs" onClick={resetFilters}>
            Réinitialiser
          </button>
        </div>
      </div>

      {loading ? (
        <div className="kanban-grid">
          {KANBAN_COLUMNS.map((c) => (
            <div key={c.key} className="skeleton-card" style={{ height: "280px" }} />
          ))}
        </div>
      ) : viewMode === "kanban" ? (
        <div className="kanban-grid">
          {KANBAN_COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.statut === col.key);
            return (
              <div
                key={col.key}
                className={`kanban-column ${col.accent} ${dragOverCol === col.key ? "drag-over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.key);
                }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={() => handleDropOnColumn(col.key)}
              >
                <div className="kanban-col-header">
                  <div className="kanban-col-title">
                    <span className="col-dot" />
                    <h3>{col.label}</h3>
                    <span className="col-count">{colTasks.length}</span>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      className="btn-icon-xs"
                      onClick={() => openCreateModal(col.key)}
                      title={`Ajouter dans ${col.label}`}
                    >
                      +
                    </button>
                  )}
                </div>

                <div className="kanban-cards">
                  {colTasks.length === 0 ? (
                    <div className="kanban-empty">Déposez une tâche ici</div>
                  ) : (
                    colTasks.map((task) => {
                      const overdue = isOverdueClient(task);
                      const editable = canEditTaskStatus(task);
                      const mine = isMyTask(task);
                      return (
                        <div
                          key={task._id}
                          draggable={editable}
                          onDragStart={() => editable && setDraggedTaskId(task._id)}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverCol(null);
                          }}
                          style={!editable && user?.role === "employe" ? { cursor: "default" } : undefined}
                          className={`kanban-card ${draggedTaskId === task._id ? "dragging" : ""}`}
                        >
                          <div className="kanban-card-top">
                            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                              <span className="code-tag">{task.identifiant}</span>
                              {mine && <span className="my-task-pill" style={{ marginLeft: 0 }}>Ma tâche</span>}
                            </div>
                            <span className={`priority-badge priority-${task.priorite}`}>
                              {task.priorite}
                            </span>
                          </div>

                          <h4 className="kanban-card-title">
                            <button
                              type="button"
                              className="task-title-btn"
                              onClick={() => setDetailTask(task)}
                            >
                              {task.titre}
                            </button>
                          </h4>
                          {task.description && (
                            <p className="kanban-card-desc">{task.description}</p>
                          )}

                          <div className="kanban-card-meta">
                            {task.projet && (
                              <Link to={`/projects/${task.projet._id}`} className="project-chip">
                                {task.projet.nom}
                              </Link>
                            )}
                            <span className={`inline-date ${overdue ? "text-danger" : ""}`}>
                              <IconClock size={13} />
                              {formatDateFr(task.dateLimite)}
                              {overdue ? " • Retard" : ""}
                            </span>
                          </div>

                          <div className="kanban-card-footer">
                            <span className="assignee-pill">
                              {task.employe?.nom || "Non assignée"}
                            </span>
                            <div className="row-actions">
                              {editable ? (
                                <select
                                  className="inline-select-xs"
                                  value={task.statut}
                                  onChange={(e) =>
                                    handleInlineUpdate(task._id, { statut: e.target.value })
                                  }
                                >
                                  <option value="Non commencée">Non commencée</option>
                                  <option value="En cours">En cours</option>
                                  <option value="Terminée">Terminée</option>
                                </select>
                              ) : (
                                <span
                                  className={`status-badge status-${task.statut.replace(/\s+/g, "-")}`}
                                >
                                  {task.statut}
                                </span>
                              )}
                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(task)}
                                    className="btn-secondary-xs"
                                  >
                                    Éditer
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmTarget(task)}
                                    className="btn-danger-xs"
                                  >
                                    ✕
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="panel-card">
          {tasks.length === 0 ? (
            <p className="empty-text">Aucune tâche ne correspond aux critères sélectionnés.</p>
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
                    <th>Statut</th>
                    <th>Date limite</th>
                    {canManage && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => {
                    const overdue = isOverdueClient(task);
                    const editable = canEditTaskStatus(task);
                    const mine = isMyTask(task);
                    return (
                      <tr key={task._id}>
                        <td>
                          <span className="code-tag">{task.identifiant}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="task-title-btn"
                            onClick={() => setDetailTask(task)}
                          >
                            <strong>{task.titre}</strong>
                          </button>
                          {mine && <span className="my-task-pill">Ma tâche</span>}
                          {task.description && (
                            <div className="muted-sm">{task.description}</div>
                          )}
                        </td>
                        <td>
                          {task.projet ? (
                            <Link to={`/projects/${task.projet._id}`} className="project-link">
                              {task.projet.nom}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>
                          {canManage ? (
                            <select
                              className="inline-select"
                              value={task.employe?._id || ""}
                              onChange={(e) =>
                                handleInlineUpdate(task._id, {
                                  employe: e.target.value || null,
                                })
                              }
                            >
                              <option value="">Non assignée</option>
                              {employees.map((emp) => (
                                <option key={emp._id} value={emp._id}>
                                  {emp.nom}
                                </option>
                              ))}
                            </select>
                          ) : (
                            task.employe?.nom || <span className="muted">Non assignée</span>
                          )}
                        </td>
                        <td>
                          {canManage ? (
                            <select
                              className="inline-select"
                              value={task.priorite}
                              onChange={(e) =>
                                handleInlineUpdate(task._id, { priorite: e.target.value })
                              }
                            >
                              <option value="Faible">Faible</option>
                              <option value="Moyenne">Moyenne</option>
                              <option value="Haute">Haute</option>
                            </select>
                          ) : (
                            <span className={`priority-badge priority-${task.priorite}`}>
                              {task.priorite}
                            </span>
                          )}
                        </td>
                        <td>
                          {editable ? (
                            <select
                              className="inline-select"
                              value={task.statut}
                              onChange={(e) =>
                                handleInlineUpdate(task._id, { statut: e.target.value })
                              }
                            >
                              <option value="Non commencée">Non commencée</option>
                              <option value="En cours">En cours</option>
                              <option value="Terminée">Terminée</option>
                            </select>
                          ) : (
                            <span
                              className={`status-badge status-${task.statut.replace(/\s+/g, "-")}`}
                            >
                              {task.statut}
                            </span>
                          )}
                        </td>
                        <td className={overdue ? "text-danger" : ""}>
                          {formatDateFr(task.dateLimite)}
                          {overdue && <div className="overdue-pill">En retard</div>}
                        </td>
                        {canManage && (
                          <td>
                            <div className="row-actions">
                              <button
                                onClick={() => openEditModal(task)}
                                className="btn-secondary-xs"
                              >
                                Modifier
                              </button>
                              <button
                                onClick={() => setConfirmTarget(task)}
                                className="btn-danger-xs"
                              >
                                Supprimer
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingId ? "Modifier la tâche" : "Créer une nouvelle tâche"}</h3>
              <button className="modal-close" onClick={() => setModalOpen(false)}>
                ✕
              </button>
            </div>

            {formError && <div className="alert-error">⚠️ {formError}</div>}

            <form onSubmit={handleSubmit} className="auth-form">
              <div className="form-group">
                <label>Titre de la tâche *</label>
                <input
                  type="text"
                  value={form.titre}
                  onChange={(e) => setForm({ ...form, titre: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea
                  rows="2"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Projet associé *</label>
                  <select
                    value={form.projet}
                    onChange={(e) => setForm({ ...form, projet: e.target.value })}
                    required
                  >
                    <option value="">-- Choisir un projet --</option>
                    {projects.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.nom}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Employé assigné (facultatif)</label>
                  <select
                    value={form.employe}
                    onChange={(e) => setForm({ ...form, employe: e.target.value })}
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

              <div className="form-row">
                <div className="form-group">
                  <label>Priorité</label>
                  <select
                    value={form.priorite}
                    onChange={(e) => setForm({ ...form, priorite: e.target.value })}
                  >
                    <option value="Faible">Faible</option>
                    <option value="Moyenne">Moyenne</option>
                    <option value="Haute">Haute</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Statut</label>
                  <select
                    value={form.statut}
                    onChange={(e) => setForm({ ...form, statut: e.target.value })}
                  >
                    <option value="Non commencée">Non commencée</option>
                    <option value="En cours">En cours</option>
                    <option value="Terminée">Terminée</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>
                  Date limite *{" "}
                  {selectedProject && (
                    <span className="muted-sm">
                      (Entre {formatDateFr(selectedProject.dateDebut)} et{" "}
                      {formatDateFr(selectedProject.dateFin)})
                    </span>
                  )}
                </label>
                <input
                  type="date"
                  min={selectedProject ? toInputDate(selectedProject.dateDebut) : undefined}
                  max={selectedProject ? toInputDate(selectedProject.dateFin) : undefined}
                  value={form.dateLimite}
                  onChange={(e) => setForm({ ...form, dateLimite: e.target.value })}
                  required
                />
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
        title="Supprimer la tâche"
        message={`Êtes-vous sûr de vouloir supprimer la tâche "${confirmTarget?.titre}" ?`}
        confirmText="Supprimer"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmTarget(null)}
      />

      {detailTask && (
        <div className="modal-backdrop" onClick={() => setDetailTask(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <span className="code-tag">{detailTask.identifiant}</span>
                <h3>{detailTask.titre}</h3>
              </div>
              <button className="modal-close" onClick={() => setDetailTask(null)}>
                ✕
              </button>
            </div>

            <div className="task-detail-body">
              <div className="task-detail-badges">
                <span
                  className={`status-badge status-${detailTask.statut.replace(/\s+/g, "-")}`}
                >
                  {detailTask.statut}
                </span>
                <span className={`priority-badge priority-${detailTask.priorite}`}>
                  Priorité : {detailTask.priorite}
                </span>
                {isOverdueClient(detailTask) && (
                  <span className="overdue-pill">En retard</span>
                )}
              </div>

              <div className="task-detail-section">
                <span className="meta-label">Description</span>
                <p>{detailTask.description || "Aucune description renseignée."}</p>
              </div>

              <div className="detail-meta-grid">
                <div>
                  <span className="meta-label">Projet associé</span>
                  <strong>{detailTask.projet?.nom || "—"}</strong>
                </div>
                <div>
                  <span className="meta-label">Date limite</span>
                  <strong className={isOverdueClient(detailTask) ? "text-danger" : ""}>
                    {formatDateFr(detailTask.dateLimite)}
                  </strong>
                </div>
                <div>
                  <span className="meta-label">Employé assigné</span>
                  <strong>{detailTask.employe?.nom || "Non assignée"}</strong>
                  {detailTask.employe?.poste && (
                    <span className="muted-sm">{detailTask.employe.poste}</span>
                  )}
                </div>
                <div>
                  <span className="meta-label">Période du projet</span>
                  <strong>
                    {detailTask.projet
                      ? `${formatDateFr(detailTask.projet.dateDebut)} → ${formatDateFr(detailTask.projet.dateFin)}`
                      : "—"}
                  </strong>
                </div>
              </div>
            </div>

            <div className="modal-actions" style={{ marginTop: "20px" }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setDetailTask(null)}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Tasks;

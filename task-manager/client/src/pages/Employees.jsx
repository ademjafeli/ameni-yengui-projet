import { useState, useEffect, useCallback } from "react";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";
import { IconPlus } from "../components/Icons";
import { apiRequest } from "../utils/api";

const EMPTY_EMP = {
  nom: "",
  email: "",
  poste: "Développeur",
  departement: "Informatique",
  telephone: "",
  password: "",
};

const Employees = () => {
  const { showToast } = useToast();
  const [employees, setEmployees] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_EMP);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadEmployees = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiRequest("/employees");
      setEmployees(data.employees || []);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_EMP);
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (emp) => {
    setEditingId(emp._id);
    setForm({
      nom: emp.nom,
      email: emp.email,
      poste: emp.poste || "",
      departement: emp.departement || "",
      telephone: emp.telephone || "",
      password: "",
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
        await apiRequest(`/employees/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(form),
        });
        showToast("Employé mis à jour");
      } else {
        await apiRequest("/employees", {
          method: "POST",
          body: JSON.stringify(form),
        });
        showToast("Employé ajouté avec succès");
      }
      setModalOpen(false);
      await loadEmployees();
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
      await apiRequest(`/employees/${confirmTarget._id}`, { method: "DELETE" });
      showToast(`Employé "${confirmTarget.nom}" supprimé`);
      setConfirmTarget(null);
      await loadEmployees();
    } catch (err) {
      showToast(err.message, "error");
      setConfirmTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = employees.filter(
    (emp) =>
      !search.trim() ||
      emp.nom.toLowerCase().includes(search.trim().toLowerCase()) ||
      emp.email.toLowerCase().includes(search.trim().toLowerCase()) ||
      (emp.poste || "").toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h2>Équipe & Employés</h2>
          <p className="page-subtitle">
            Administration de l'équipe (un employé avec des tâches en cours ne peut pas être supprimé)
          </p>
        </div>
        <button onClick={openCreateModal} className="btn-primary-sm">
          <IconPlus />
          <span>Nouvel employé</span>
        </button>
      </div>

      <div className="filters-bar">
        <input
          type="text"
          className="search-input"
          placeholder="Rechercher un employé par nom, email ou poste..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="panel-card">
        {loading ? (
          <div className="skeleton-card" style={{ height: "220px" }} />
        ) : filtered.length === 0 ? (
          <p className="empty-text">Aucun employé trouvé.</p>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Nom</th>
                  <th>Email</th>
                  <th>Poste</th>
                  <th>Département</th>
                  <th>Charge (En cours / Total)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((emp) => (
                  <tr key={emp._id}>
                    <td>
                      <span className="code-tag">{emp.identifiant}</span>
                    </td>
                    <td>
                      <strong>{emp.nom}</strong>
                      {emp.telephone && <div className="muted-sm">{emp.telephone}</div>}
                    </td>
                    <td>{emp.email}</td>
                    <td>{emp.poste || "—"}</td>
                    <td>{emp.departement || "—"}</td>
                    <td>
                      <span className={emp.inProgressTasks > 0 ? "badge-warn" : "badge-neutral"}>
                        {emp.inProgressTasks} en cours
                      </span>{" "}
                      / {emp.totalTasks} total
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          onClick={() => openEditModal(emp)}
                          className="btn-secondary-xs"
                        >
                          Modifier
                        </button>
                        <button
                          onClick={() => setConfirmTarget(emp)}
                          className="btn-danger-xs"
                        >
                          Supprimer
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingId ? "Modifier l'employé" : "Ajouter un employé"}</h3>
              <button className="modal-close" onClick={() => setModalOpen(false)}>
                ✕
              </button>
            </div>

            {formError && <div className="alert-error">⚠️ {formError}</div>}

            <form onSubmit={handleSubmit} className="auth-form">
              <div className="form-group">
                <label>Nom complet *</label>
                <input
                  type="text"
                  value={form.nom}
                  onChange={(e) => setForm({ ...form, nom: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label>Email professionnel *</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Poste</label>
                  <input
                    type="text"
                    value={form.poste}
                    onChange={(e) => setForm({ ...form, poste: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Département</label>
                  <input
                    type="text"
                    value={form.departement}
                    onChange={(e) => setForm({ ...form, departement: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Téléphone</label>
                <input
                  type="text"
                  value={form.telephone}
                  onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                  placeholder="+216 ..."
                />
              </div>

              {!editingId && (
                <div className="form-group">
                  <label>Mot de passe compte Employé (facultatif, min 8 car.)</label>
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Laisser vide si aucun accès requis"
                  />
                </div>
              )}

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
        title="Supprimer l'employé"
        message={`Voulez-vous vraiment supprimer l'employé "${confirmTarget?.nom}" ?`}
        confirmText="Supprimer"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
};

export default Employees;

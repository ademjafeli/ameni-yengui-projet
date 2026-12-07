import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";
import { IconPlus } from "../components/Icons";
import { apiRequest, ROLE_LABELS, formatDateFr } from "../utils/api";

const EMPTY_USER = {
  name: "",
  email: "",
  role: "employe",
  password: "",
};

const Users = () => {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_USER);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiRequest("/users");
      setUsers(data.users || []);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_USER);
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (u) => {
    setEditingId(u._id);
    setForm({
      name: u.name,
      email: u.email,
      role: u.role || "employe",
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
        const payload = { name: form.name, email: form.email, role: form.role };
        if (form.password) payload.password = form.password;
        await apiRequest(`/users/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        showToast("Utilisateur mis à jour");
      } else {
        await apiRequest("/users", {
          method: "POST",
          body: JSON.stringify(form),
        });
        showToast("Utilisateur créé avec succès");
      }
      setModalOpen(false);
      await loadUsers();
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
      await apiRequest(`/users/${confirmTarget._id}`, { method: "DELETE" });
      showToast(`Compte "${confirmTarget.name}" supprimé`);
      setConfirmTarget(null);
      await loadUsers();
    } catch (err) {
      showToast(err.message, "error");
      setConfirmTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = users.filter(
    (u) =>
      !search.trim() ||
      u.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      u.email.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h2>Utilisateurs et Rôles</h2>
          <p className="page-subtitle">
            Gérez les comptes d'accès et attribuez les rôles (Administrateur, Chef de projet, Employé)
          </p>
        </div>
        <button onClick={openCreateModal} className="btn-primary-sm">
          <IconPlus />
          <span>Nouvel utilisateur</span>
        </button>
      </div>

      <div className="filters-bar">
        <input
          type="text"
          className="search-input"
          placeholder="Rechercher un utilisateur par nom ou email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="panel-card">
        {loading ? (
          <div className="skeleton-card" style={{ height: "220px" }} />
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nom</th>
                  <th>Email</th>
                  <th>Rôle</th>
                  <th>Date de création</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u._id}>
                    <td>
                      <strong>{u.name}</strong>
                      {u._id === currentUser?.id && (
                        <span className="muted-sm"> (Vous)</span>
                      )}
                    </td>
                    <td>{u.email}</td>
                    <td>
                      <span className={`role-pill role-${u.role || "employe"}`}>
                        {ROLE_LABELS[u.role] || u.role || "Employé"}
                      </span>
                    </td>
                    <td>{formatDateFr(u.createdAt)}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          onClick={() => openEditModal(u)}
                          className="btn-secondary-xs"
                        >
                          Modifier
                        </button>
                        {u._id !== currentUser?.id && (
                          <button
                            onClick={() => setConfirmTarget(u)}
                            className="btn-danger-xs"
                          >
                            Supprimer
                          </button>
                        )}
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
              <h3>{editingId ? "Modifier l'utilisateur" : "Créer un utilisateur"}</h3>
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
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label>Email *</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label>Rôle *</label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  <option value="employe">Employé</option>
                  <option value="chef_projet">Chef de projet</option>
                  <option value="admin">Administrateur</option>
                </select>
              </div>

              <div className="form-group">
                <label>
                  {editingId
                    ? "Nouveau mot de passe (laisser vide pour ne pas changer)"
                    : "Mot de passe * (min. 8 caractères)"}
                </label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required={!editingId}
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
        title="Supprimer l'utilisateur"
        message={`Voulez-vous vraiment supprimer le compte de "${confirmTarget?.name}" ?`}
        confirmText="Supprimer"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
};

export default Users;

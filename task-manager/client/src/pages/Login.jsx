import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const Login = () => {
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const { email, password } = formData;

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      return setError("Veuillez saisir votre email et votre mot de passe.");
    }

    try {
      setLoading(true);
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-split-wrapper">
      <section className="auth-showcase">
        <div className="showcase-top">
          <span className="brand-mark">TF</span>
          <span className="showcase-brand-text">TaskFlow Studio</span>
        </div>

        <div className="showcase-hero">
          <span className="showcase-tag">Plateforme Projets & Tâches</span>
          <h1>Pilotez vos projets avec clarté et précision.</h1>
          <p>
            Centralisez la planification des projets, l'affectation des tâches aux équipes
            et le suivi de l'avancement en temps réel dans un espace structuré.
          </p>
        </div>

        <div className="showcase-pillars">
          <div className="pillar-item">
            <span className="pillar-num">01</span>
            <div className="pillar-title">Administrateur</div>
            <div className="pillar-sub">Utilisateurs, rôles & employés</div>
          </div>
          <div className="pillar-item">
            <span className="pillar-num">02</span>
            <div className="pillar-title">Chef de projet</div>
            <div className="pillar-sub">Projets, tâches & priorités</div>
          </div>
          <div className="pillar-item">
            <span className="pillar-num">03</span>
            <div className="pillar-title">Employé</div>
            <div className="pillar-sub">Suivi & avancement des tâches</div>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-header">
            <h2>Connexion</h2>
            <p>Entrez vos identifiants pour accéder à votre espace de travail</p>
          </div>

          {error && <div className="alert-error">⚠️ {error}</div>}

          <form onSubmit={handleSubmit} className="auth-form">
            <div className="form-group">
              <label htmlFor="email">Adresse email</label>
              <input
                type="email"
                id="email"
                name="email"
                value={email}
                onChange={handleChange}
                placeholder="nom@entreprise.tn"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Mot de passe</label>
              <input
                type="password"
                id="password"
                name="password"
                value={password}
                onChange={handleChange}
                placeholder="Votre mot de passe"
                required
              />
            </div>

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? "Connexion en cours..." : "Se connecter →"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
};

export default Login;

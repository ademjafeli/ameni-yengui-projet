const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Employee = require("../models/Employee");
const Project = require("../models/Project");
const Task = require("../models/Task");
const { syncProjectStatus } = require("../utils/projectSync");

async function seedDemoData() {
  // Ensure existing admin@gmail.com has role "admin"
  await User.updateOne(
    { email: "admin@gmail.com" },
    { $set: { role: "admin" } }
  );

  // Create default demo accounts if they don't exist
  let adminUser = await User.findOne({ email: "admin@gmail.com" });
  if (!adminUser) {
    const hash = await bcrypt.hash("admin123456", 10);
    adminUser = await User.create({
      name: "Administrateur",
      email: "admin@gmail.com",
      password: hash,
      role: "admin",
    });
  }

  let chefUser = await User.findOne({ email: "chef@taskflow.tn" });
  if (!chefUser) {
    const hash = await bcrypt.hash("chef123456", 10);
    chefUser = await User.create({
      name: "Amine Ben Ali",
      email: "chef@taskflow.tn",
      password: hash,
      role: "chef_projet",
    });
  }

  let empUser1 = await User.findOne({ email: "employe@taskflow.tn" });
  if (!empUser1) {
    const hash = await bcrypt.hash("employe123456", 10);
    empUser1 = await User.create({
      name: "Sarra Trabelsi",
      email: "employe@taskflow.tn",
      password: hash,
      role: "employe",
    });
  }

  let empUser2 = await User.findOne({ email: "youssef@taskflow.tn" });
  if (!empUser2) {
    const hash = await bcrypt.hash("employe123456", 10);
    empUser2 = await User.create({
      name: "Youssef Gharbi",
      email: "youssef@taskflow.tn",
      password: hash,
      role: "employe",
    });
  }

  // Ensure Employee profiles exist
  let emp1 = await Employee.findOne({ email: "employe@taskflow.tn" });
  if (!emp1) {
    emp1 = await Employee.create({
      nom: "Sarra Trabelsi",
      email: "employe@taskflow.tn",
      poste: "Développeuse Full-Stack",
      departement: "Ingénierie",
      telephone: "+216 55 123 456",
      user: empUser1._id,
    });
  }

  let emp2 = await Employee.findOne({ email: "youssef@taskflow.tn" });
  if (!emp2) {
    emp2 = await Employee.create({
      nom: "Youssef Gharbi",
      email: "youssef@taskflow.tn",
      poste: "Ingénieur QA & DevOps",
      departement: "Qualité",
      telephone: "+216 22 987 654",
      user: empUser2._id,
    });
  }

  // Seed demo projects and tasks only if no projects exist yet
  const projectCount = await Project.countDocuments();
  if (projectCount === 0) {
    const now = new Date();
    const dayMs = 24 * 60 * 60 * 1000;

    const p1 = await Project.create({
      nom: "Plateforme E-Commerce B2B",
      description: "Refonte complète du portail de commandes fournisseurs et suivi logistique.",
      dateDebut: new Date(now.getTime() - 20 * dayMs),
      dateFin: new Date(now.getTime() + 25 * dayMs),
      chefDeProjet: chefUser._id,
    });

    const p2 = await Project.create({
      nom: "Application Mobile RH",
      description: "Application interne de gestion des congés et pointage des équipes.",
      dateDebut: new Date(now.getTime() - 30 * dayMs),
      dateFin: new Date(now.getTime() - 2 * dayMs),
      chefDeProjet: chefUser._id,
    });

    const p3 = await Project.create({
      nom: "Migration Cloud & Sécurité",
      description: "Audit de sécurité, conteneurisation Docker et déploiement CI/CD.",
      dateDebut: new Date(now.getTime() + 2 * dayMs),
      dateFin: new Date(now.getTime() + 45 * dayMs),
      chefDeProjet: chefUser._id,
    });

    await Task.create([
      {
        titre: "Concevoir le schéma MongoDB",
        description: "Modéliser les collections utilisateurs, projets et tâches.",
        statut: "Terminée",
        priorite: "Haute",
        dateLimite: new Date(now.getTime() - 5 * dayMs),
        projet: p1._id,
        employe: emp1._id,
      },
      {
        titre: "Développer l'API REST Authentification",
        description: "JWT, hashage bcrypt et gestion des rôles RBAC.",
        statut: "En cours",
        priorite: "Haute",
        dateLimite: new Date(now.getTime() + 5 * dayMs),
        projet: p1._id,
        employe: emp1._id,
      },
      {
        titre: "Intégrer les graphiques du tableau de bord",
        description: "Afficher les statistiques de progression en temps réel.",
        statut: "Non commencée",
        priorite: "Moyenne",
        dateLimite: new Date(now.getTime() - 2 * dayMs), // En retard!
        projet: p1._id,
        employe: emp2._id,
      },
      {
        titre: "Tests unitaires backend",
        description: "Couvrir les règles métier et validations de dates.",
        statut: "Terminée",
        priorite: "Haute",
        dateLimite: new Date(now.getTime() - 10 * dayMs),
        projet: p2._id,
        employe: emp2._id,
      },
      {
        titre: "Déploiement version bêta",
        description: "Livraison sur l'environnement de recette.",
        statut: "Terminée",
        priorite: "Faible",
        dateLimite: new Date(now.getTime() - 4 * dayMs),
        projet: p2._id,
        employe: emp1._id,
      },
      {
        titre: "Rédiger le plan de migration",
        description: "Inventaire des services et fenêtres de maintenance.",
        statut: "Non commencée",
        priorite: "Moyenne",
        dateLimite: new Date(now.getTime() + 15 * dayMs),
        projet: p3._id,
        employe: null,
      },
    ]);

    await syncProjectStatus(p1._id);
    await syncProjectStatus(p2._id);
    await syncProjectStatus(p3._id);
  }
}

module.exports = seedDemoData;

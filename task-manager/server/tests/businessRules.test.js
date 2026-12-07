const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  computeProjectStatus,
  validateProjectDates,
  validateTaskDeadline,
  isTaskOverdue,
  canDeleteProject,
  canDeleteEmployee,
  normalizeTaskStatus,
  buildDashboardStats,
} = require("../utils/businessRules");
const { authorizeRoles } = require("../middleware/auth");

describe("Règles métier — Calcul du statut du projet (computeProjectStatus)", () => {
  it("retourne 'Non commencé' quand le projet n'a aucune tâche", () => {
    assert.equal(computeProjectStatus([]), "Non commencé");
  });

  it("retourne 'Non commencé' si aucune tâche n'a commencé", () => {
    const tasks = [{ statut: "Non commencée" }, { statut: "Non commencée" }];
    assert.equal(computeProjectStatus(tasks), "Non commencé");
  });

  it("retourne 'En cours' si au moins une tâche est 'En cours'", () => {
    const tasks = [{ statut: "Non commencée" }, { statut: "En cours" }];
    assert.equal(computeProjectStatus(tasks), "En cours");
  });

  it("retourne 'En cours' si une tâche est terminée et une autre non commencée", () => {
    const tasks = [{ statut: "Terminée" }, { statut: "Non commencée" }];
    assert.equal(computeProjectStatus(tasks), "En cours");
  });

  it("retourne 'Terminé' lorsque toutes les tâches sont 'Terminée'", () => {
    const tasks = [{ statut: "Terminée" }, { statut: "Terminée" }];
    assert.equal(computeProjectStatus(tasks), "Terminé");
  });
});

describe("Règles métier — Validation des dates (projet et tâche)", () => {
  it("valide des dates de projet cohérentes", () => {
    assert.equal(validateProjectDates("2026-01-01", "2026-02-01").valid, true);
    assert.equal(validateProjectDates("2026-01-01", "2026-01-01").valid, true);
  });

  it("refuse une date de fin antérieure à la date de début", () => {
    const res = validateProjectDates("2026-03-10", "2026-03-01");
    assert.equal(res.valid, false);
  });

  it("accepte une date limite de tâche comprise dans les bornes du projet", () => {
    const project = { dateDebut: "2026-04-01", dateFin: "2026-04-30" };
    assert.equal(validateTaskDeadline("2026-04-01", project).valid, true);
    assert.equal(validateTaskDeadline("2026-04-15", project).valid, true);
    assert.equal(validateTaskDeadline("2026-04-30", project).valid, true);
  });

  it("refuse une date limite antérieure au début du projet ou postérieure à la fin", () => {
    const project = { dateDebut: "2026-04-01", dateFin: "2026-04-30" };
    assert.equal(validateTaskDeadline("2026-03-31", project).valid, false);
    assert.equal(validateTaskDeadline("2026-05-01", project).valid, false);
  });
});

describe("Règles métier — Suppression de projet et d'employé", () => {
  it("interdit la suppression d'un projet qui possède des tâches", () => {
    assert.equal(canDeleteProject(2).allowed, false);
    assert.equal(canDeleteProject(0).allowed, true);
  });

  it("interdit la suppression d'un employé ayant des tâches 'En cours'", () => {
    const tasks = [{ statut: "Terminée" }, { statut: "En cours" }];
    assert.equal(canDeleteEmployee(tasks).allowed, false);
  });

  it("autorise la suppression d'un employé sans tâche 'En cours'", () => {
    const tasks = [{ statut: "Terminée" }, { statut: "Non commencée" }];
    assert.equal(canDeleteEmployee(tasks).allowed, true);
    assert.equal(canDeleteEmployee([]).allowed, true);
  });
});

describe("Règles métier — Tâches terminées, retard et statistiques", () => {
  it("force le statut 'Terminée' lorsqu'une tâche est marquée complétée", () => {
    assert.equal(normalizeTaskStatus("En cours", true), "Terminée");
    assert.equal(normalizeTaskStatus("En cours", false), "En cours");
  });

  it("détecte correctement les tâches en retard", () => {
    const ref = new Date("2026-06-15T12:00:00Z");
    assert.equal(
      isTaskOverdue({ statut: "En cours", dateLimite: "2026-06-14" }, ref),
      true
    );
    assert.equal(
      isTaskOverdue({ statut: "Terminée", dateLimite: "2026-06-10" }, ref),
      false
    );
    assert.equal(
      isTaskOverdue({ statut: "Non commencée", dateLimite: "2026-06-15" }, ref),
      false
    );
  });

  it("calcule exactement toutes les métriques du tableau de bord", () => {
    const ref = new Date("2026-06-15T12:00:00Z");
    const projects = [
      { _id: "p1", identifiant: "PRJ-1", nom: "Alpha", statut: "En cours" },
      { _id: "p2", identifiant: "PRJ-2", nom: "Beta", statut: "Terminé" },
    ];
    const tasks = [
      { projet: "p1", statut: "Terminée", priorite: "Haute", dateLimite: "2026-06-10" },
      { projet: "p1", statut: "En cours", priorite: "Moyenne", dateLimite: "2026-06-12" },
      { projet: "p1", statut: "Non commencée", priorite: "Faible", dateLimite: "2026-06-20" },
      { projet: "p2", statut: "Terminée", priorite: "Haute", dateLimite: "2026-06-05" },
    ];

    const stats = buildDashboardStats(projects, tasks, ref);
    assert.equal(stats.totalProjects, 2);
    assert.equal(stats.completedProjects, 1);
    assert.equal(stats.totalTasks, 4);
    assert.equal(stats.completedTasks, 2);
    assert.equal(stats.inProgressTasks, 1);
    assert.equal(stats.notStartedTasks, 1);
    assert.equal(stats.overdueTasks, 1);
    assert.deepEqual(stats.tasksByPriority, { Faible: 1, Moyenne: 1, Haute: 2 });
    assert.equal(stats.projectsProgress[0].percentage, 33);
    assert.equal(stats.projectsProgress[1].percentage, 100);
  });
});

describe("Sécurité — Middleware d'autorisation par rôle (authorizeRoles)", () => {
  it("autorise un rôle présent dans la liste autorisée", () => {
    const middleware = authorizeRoles("admin", "chef_projet");
    let nextCalled = false;
    const req = { user: { id: "1", role: "chef_projet" } };
    const res = {
      status() {
        throw new Error("Should not fail");
      },
    };
    middleware(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
  });

  it("rejette avec 403 un rôle non autorisé", () => {
    const middleware = authorizeRoles("admin");
    let statusCode = null;
    let payload = null;
    const req = { user: { id: "2", role: "employe" } };
    const res = {
      status(code) {
        statusCode = code;
        return {
          json(data) {
            payload = data;
          },
        };
      },
    };
    middleware(req, res, () => {
      throw new Error("Should not call next");
    });
    assert.equal(statusCode, 403);
    assert.ok(payload.message);
  });
});

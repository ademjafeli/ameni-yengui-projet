const VALID_PROJECT_STATUSES = ["Non commencé", "En cours", "Terminé"];
const VALID_TASK_STATUSES = ["Non commencée", "En cours", "Terminée"];
const VALID_TASK_PRIORITIES = ["Faible", "Moyenne", "Haute"];
const VALID_ROLES = ["admin", "chef_projet", "employe"];

/**
 * Normalize a date value to UTC midnight (YYYY-MM-DD) for day-level comparisons.
 */
function toUtcDayTimestamp(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/**
 * Computes a project's global status from its associated tasks:
 * - "Non commencé" if there are no tasks or all tasks are "Non commencée"
 * - "Terminé" if there is at least one task and all tasks are "Terminée"
 * - "En cours" otherwise (at least one task is "En cours" or partially completed)
 */
function computeProjectStatus(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    return "Non commencé";
  }

  const allCompleted = tasks.every((t) => t.statut === "Terminée");
  if (allCompleted) {
    return "Terminé";
  }

  const allNotStarted = tasks.every((t) => t.statut === "Non commencée");
  if (allNotStarted) {
    return "Non commencé";
  }

  return "En cours";
}

/**
 * Validates that a project's start and end dates are valid and chronological.
 */
function validateProjectDates(dateDebut, dateFin) {
  const start = toUtcDayTimestamp(dateDebut);
  const end = toUtcDayTimestamp(dateFin);

  if (start === null || end === null) {
    return { valid: false, message: "Les dates de début et de fin doivent être valides." };
  }

  if (end < start) {
    return {
      valid: false,
      message: "La date de fin du projet doit être postérieure ou égale à la date de début.",
    };
  }

  return { valid: true };
}

/**
 * Validates that a task's deadline is coherent with its parent project's start and end dates.
 */
function validateTaskDeadline(dateLimite, project) {
  if (!project) {
    return { valid: false, message: "Projet associé introuvable." };
  }

  const deadline = toUtcDayTimestamp(dateLimite);
  const start = toUtcDayTimestamp(project.dateDebut);
  const end = toUtcDayTimestamp(project.dateFin);

  if (deadline === null) {
    return { valid: false, message: "La date limite de la tâche est invalide." };
  }

  if (start !== null && deadline < start) {
    return {
      valid: false,
      message: "La date limite de la tâche ne peut pas être antérieure à la date de début du projet.",
    };
  }

  if (end !== null && deadline > end) {
    return {
      valid: false,
      message: "La date limite de la tâche ne peut pas dépasser la date de fin du projet.",
    };
  }

  return { valid: true };
}

/**
 * Determines whether a task is overdue relative to a reference date.
 * Completed tasks ("Terminée") are never considered overdue.
 */
function isTaskOverdue(task, referenceDate = new Date()) {
  if (!task || task.statut === "Terminée") {
    return false;
  }

  const deadline = toUtcDayTimestamp(task.dateLimite);
  const ref = toUtcDayTimestamp(referenceDate);

  if (deadline === null || ref === null) {
    return false;
  }

  return deadline < ref;
}

/**
 * Checks whether a project can be deleted (blocked if it still has tasks).
 */
function canDeleteProject(taskCount) {
  if (taskCount > 0) {
    return {
      allowed: false,
      message: "Impossible de supprimer ce projet car il possède encore des tâches associées.",
    };
  }
  return { allowed: true };
}

/**
 * Checks whether an employee can be deleted (blocked if they still have "En cours" tasks).
 */
function canDeleteEmployee(tasks) {
  const hasInProgress = Array.isArray(tasks) && tasks.some((t) => t.statut === "En cours");
  if (hasInProgress) {
    return {
      allowed: false,
      message: "Impossible de supprimer cet employé car il possède encore des tâches en cours.",
    };
  }
  return { allowed: true };
}

/**
 * Normalizes task status consistency (e.g. if completed flag is sent, status must be "Terminée").
 */
function normalizeTaskStatus(statut, completed) {
  if (completed === true) {
    return "Terminée";
  }
  return statut || "Non commencée";
}

/**
 * Aggregates dashboard KPIs and chart data from projects and tasks.
 */
function buildDashboardStats(projects = [], tasks = [], referenceDate = new Date()) {
  const totalProjects = projects.length;
  const completedProjects = projects.filter((p) => p.statut === "Terminé").length;
  const inProgressProjects = projects.filter((p) => p.statut === "En cours").length;
  const notStartedProjects = projects.filter((p) => p.statut === "Non commencé").length;

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.statut === "Terminée").length;
  const inProgressTasks = tasks.filter((t) => t.statut === "En cours").length;
  const notStartedTasks = tasks.filter((t) => t.statut === "Non commencée").length;
  const overdueTasks = tasks.filter((t) => isTaskOverdue(t, referenceDate)).length;

  const tasksByPriority = {
    Faible: tasks.filter((t) => t.priorite === "Faible").length,
    Moyenne: tasks.filter((t) => t.priorite === "Moyenne").length,
    Haute: tasks.filter((t) => t.priorite === "Haute").length,
  };

  const projectsProgress = projects.map((project) => {
    const projectId = String(project._id);
    const projectTasks = tasks.filter((t) => {
      const tProjId = t.projet && t.projet._id ? String(t.projet._id) : String(t.projet);
      return tProjId === projectId;
    });
    const done = projectTasks.filter((t) => t.statut === "Terminée").length;
    const total = projectTasks.length;
    return {
      _id: project._id,
      identifiant: project.identifiant,
      nom: project.nom,
      statut: project.statut,
      totalTasks: total,
      completedTasks: done,
      percentage: total === 0 ? 0 : Math.round((done / total) * 100),
    };
  });

  return {
    totalProjects,
    completedProjects,
    inProgressProjects,
    notStartedProjects,
    totalTasks,
    completedTasks,
    inProgressTasks,
    notStartedTasks,
    overdueTasks,
    tasksByPriority,
    projectsProgress,
  };
}

module.exports = {
  VALID_PROJECT_STATUSES,
  VALID_TASK_STATUSES,
  VALID_TASK_PRIORITIES,
  VALID_ROLES,
  toUtcDayTimestamp,
  computeProjectStatus,
  validateProjectDates,
  validateTaskDeadline,
  isTaskOverdue,
  canDeleteProject,
  canDeleteEmployee,
  normalizeTaskStatus,
  buildDashboardStats,
};

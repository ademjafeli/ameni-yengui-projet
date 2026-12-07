const express = require("express");
const mongoose = require("mongoose");
const Task = require("../models/Task");
const Project = require("../models/Project");
const Employee = require("../models/Employee");
const authMiddleware = require("../middleware/auth");
const { authorizeRoles } = require("../middleware/auth");
const {
  VALID_TASK_STATUSES,
  VALID_TASK_PRIORITIES,
  validateTaskDeadline,
  normalizeTaskStatus,
  isTaskOverdue,
  toUtcDayTimestamp,
} = require("../utils/businessRules");
const { syncProjectStatus, findEmployeeForUser } = require("../utils/projectSync");

const router = express.Router();

router.use(authMiddleware);

const PRIORITY_WEIGHT = { Haute: 3, Moyenne: 2, Faible: 1 };
const STATUS_WEIGHT = { "Non commencée": 1, "En cours": 2, "Terminée": 3 };

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET /api/tasks - Search, filter, and sort tasks (role-scoped)
router.get("/", async (req, res) => {
  try {
    const {
      search,
      projet,
      employe,
      statut,
      priorite,
      dateLimite,
      dateMode = "lte",
      overdue,
      sortBy = "dateLimite",
      sortOrder = "asc",
    } = req.query;

    const filter = {};

    if (req.user.role === "chef_projet") {
      const myProjects = await Project.find({ chefDeProjet: req.user.id }).select("_id").lean();
      const myProjectIds = myProjects.map((p) => p._id);
      if (projet) {
        const ownsRequested = myProjectIds.some((id) => String(id) === String(projet));
        if (!ownsRequested) {
          return res.json({ tasks: [] });
        }
        filter.projet = projet;
      } else {
        filter.projet = { $in: myProjectIds };
      }
    } else if (req.user.role === "employe") {
      const emp = await findEmployeeForUser(req.user);
      if (!emp) {
        return res.json({ tasks: [] });
      }
      const myProjectIds = await Task.distinct("projet", { employe: emp._id });
      if (myProjectIds.length === 0) {
        return res.json({ tasks: [] });
      }
      if (projet) {
        const participates = myProjectIds.some((id) => String(id) === String(projet));
        if (!participates) {
          return res.json({ tasks: [] });
        }
        filter.projet = projet;
      } else {
        filter.projet = { $in: myProjectIds };
      }

      if (employe === "mine") {
        filter.employe = emp._id;
      } else if (employe === "unassigned") {
        filter.employe = null;
      } else if (employe && mongoose.Types.ObjectId.isValid(employe)) {
        filter.employe = employe;
      }
    } else {
      if (projet) filter.projet = projet;
    }

    if (search && search.trim()) {
      filter.titre = { $regex: escapeRegex(search.trim()), $options: "i" };
    }

    if (req.user.role !== "employe" && employe) {
      if (employe === "unassigned") {
        filter.employe = null;
      } else if (mongoose.Types.ObjectId.isValid(employe)) {
        filter.employe = employe;
      }
    }

    if (statut && VALID_TASK_STATUSES.includes(statut)) {
      filter.statut = statut;
    }

    if (priorite && VALID_TASK_PRIORITIES.includes(priorite)) {
      filter.priorite = priorite;
    }

    if (dateLimite) {
      const targetDay = toUtcDayTimestamp(dateLimite);
      if (targetDay !== null) {
        if (dateMode === "exact") {
          filter.dateLimite = {
            $gte: new Date(targetDay),
            $lte: new Date(targetDay + 24 * 60 * 60 * 1000 - 1),
          };
        } else {
          filter.dateLimite = {
            $lte: new Date(targetDay + 24 * 60 * 60 * 1000 - 1),
          };
        }
      }
    }

    let tasks = await Task.find(filter)
      .populate("projet", "identifiant nom dateDebut dateFin statut")
      .populate("employe", "identifiant nom email poste departement")
      .lean();

    if (overdue === "true") {
      tasks = tasks.filter((t) => isTaskOverdue(t));
    }

    const dir = sortOrder === "desc" ? -1 : 1;
    tasks.sort((a, b) => {
      if (sortBy === "priorite") {
        return ((PRIORITY_WEIGHT[a.priorite] || 0) - (PRIORITY_WEIGHT[b.priorite] || 0)) * dir;
      }
      if (sortBy === "statut") {
        return ((STATUS_WEIGHT[a.statut] || 0) - (STATUS_WEIGHT[b.statut] || 0)) * dir;
      }
      if (sortBy === "titre") {
        return a.titre.localeCompare(b.titre) * dir;
      }
      if (sortBy === "createdAt") {
        return (new Date(a.createdAt) - new Date(b.createdAt)) * dir;
      }
      return (new Date(a.dateLimite) - new Date(b.dateLimite)) * dir;
    });

    res.json({ tasks });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// GET /api/tasks/:id - Get single task
router.get("/:id", async (req, res) => {
  try {
    const task = await Task.findById(req.params.id)
      .populate("projet", "identifiant nom dateDebut dateFin statut chefDeProjet")
      .populate("employe", "identifiant nom email poste departement")
      .lean();

    if (!task) {
      return res.status(404).json({ message: "Tâche introuvable." });
    }

    if (
      req.user.role === "chef_projet" &&
      String(task.projet?.chefDeProjet) !== req.user.id
    ) {
      return res.status(403).json({ message: "Accès interdit à cette tâche." });
    }

    if (req.user.role === "employe") {
      const emp = await findEmployeeForUser(req.user);
      const participates =
        emp &&
        (await Task.exists({ projet: task.projet?._id || task.projet, employe: emp._id }));
      if (!participates) {
        return res.status(403).json({
          message: "Vous ne participez pas au projet de cette tâche.",
        });
      }
    }

    res.json({ task });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// POST /api/tasks - Create task (Chef de projet)
router.post("/", authorizeRoles("chef_projet"), async (req, res) => {
  try {
    const { titre, description, statut, priorite, dateLimite, projet, employe, completed } =
      req.body;

    if (!titre || !dateLimite || !projet) {
      return res.status(400).json({
        message: "Le titre, la date limite et le projet associé sont obligatoires.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(projet)) {
      return res.status(400).json({ message: "Identifiant de projet invalide." });
    }

    const targetProject = await Project.findById(projet);
    if (!targetProject) {
      return res.status(404).json({ message: "Projet associé introuvable." });
    }

    if (
      req.user.role === "chef_projet" &&
      String(targetProject.chefDeProjet) !== req.user.id
    ) {
      return res.status(403).json({
        message: "Vous ne pouvez créer des tâches que dans vos propres projets.",
      });
    }

    let validEmployeeId = null;
    if (employe) {
      if (!mongoose.Types.ObjectId.isValid(employe)) {
        return res.status(400).json({ message: "Identifiant d'employé invalide." });
      }
      const targetEmployee = await Employee.findById(employe);
      if (!targetEmployee) {
        return res.status(400).json({
          message: "Une tâche ne peut pas être affectée à un employé inexistant.",
        });
      }
      validEmployeeId = targetEmployee._id;
    }

    const deadlineCheck = validateTaskDeadline(dateLimite, targetProject);
    if (!deadlineCheck.valid) {
      return res.status(400).json({ message: deadlineCheck.message });
    }

    const nextStatus = normalizeTaskStatus(statut, completed);
    if (!VALID_TASK_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ message: "Statut de tâche invalide." });
    }

    const nextPriority = priorite || "Moyenne";
    if (!VALID_TASK_PRIORITIES.includes(nextPriority)) {
      return res.status(400).json({ message: "Priorité de tâche invalide." });
    }

    const task = await Task.create({
      titre: titre.trim(),
      description: description?.trim() || "",
      statut: nextStatus,
      priorite: nextPriority,
      dateLimite: new Date(dateLimite),
      projet: targetProject._id,
      employe: validEmployeeId,
    });

    await syncProjectStatus(targetProject._id);

    const populated = await Task.findById(task._id)
      .populate("projet", "identifiant nom dateDebut dateFin statut")
      .populate("employe", "identifiant nom email poste departement");

    res.status(201).json({ message: "Tâche créée avec succès.", task: populated });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// PUT /api/tasks/:id - Update task (Chef de projet: full edit; Employé: status only on own tasks)
router.put("/:id", authorizeRoles("chef_projet", "employe"), async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: "Tâche introuvable." });
    }

    const currentProject = await Project.findById(task.projet);

    if (req.user.role === "employe") {
      const emp = await findEmployeeForUser(req.user);
      if (!emp || !task.employe || String(task.employe) !== String(emp._id)) {
        return res.status(403).json({
          message: "Vous ne pouvez modifier que les tâches qui vous sont affectées.",
        });
      }

      const nextStatus = normalizeTaskStatus(req.body.statut, req.body.completed);
      if (!VALID_TASK_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ message: "Statut de tâche invalide." });
      }

      task.statut = nextStatus;
      await task.save();
      await syncProjectStatus(task.projet);

      const populated = await Task.findById(task._id)
        .populate("projet", "identifiant nom dateDebut dateFin statut")
        .populate("employe", "identifiant nom email poste departement");

      return res.json({ message: "Statut de la tâche mis à jour.", task: populated });
    }

    if (
      req.user.role === "chef_projet" &&
      currentProject &&
      String(currentProject.chefDeProjet) !== req.user.id
    ) {
      return res.status(403).json({
        message: "Vous ne pouvez modifier que les tâches de vos propres projets.",
      });
    }

    const { titre, description, statut, priorite, dateLimite, projet, employe, completed } =
      req.body;

    const oldProjectId = String(task.projet);
    let targetProject = currentProject;

    if (projet && String(projet) !== oldProjectId) {
      if (!mongoose.Types.ObjectId.isValid(projet)) {
        return res.status(400).json({ message: "Identifiant de projet invalide." });
      }
      targetProject = await Project.findById(projet);
      if (!targetProject) {
        return res.status(404).json({ message: "Projet cible introuvable." });
      }
      if (
        req.user.role === "chef_projet" &&
        String(targetProject.chefDeProjet) !== req.user.id
      ) {
        return res.status(403).json({
          message: "Vous ne pouvez pas déplacer une tâche vers un projet qui ne vous appartient pas.",
        });
      }
      task.projet = targetProject._id;
    }

    if (employe !== undefined) {
      if (employe === null || employe === "") {
        task.employe = null;
      } else {
        if (!mongoose.Types.ObjectId.isValid(employe)) {
          return res.status(400).json({ message: "Identifiant d'employé invalide." });
        }
        const targetEmployee = await Employee.findById(employe);
        if (!targetEmployee) {
          return res.status(400).json({
            message: "Une tâche ne peut pas être affectée à un employé inexistant.",
          });
        }
        task.employe = targetEmployee._id;
      }
    }

    const nextDeadline = dateLimite ? new Date(dateLimite) : task.dateLimite;
    const deadlineCheck = validateTaskDeadline(nextDeadline, targetProject);
    if (!deadlineCheck.valid) {
      return res.status(400).json({ message: deadlineCheck.message });
    }
    task.dateLimite = nextDeadline;

    if (titre !== undefined) task.titre = titre.trim();
    if (description !== undefined) task.description = description.trim();

    if (statut !== undefined || completed !== undefined) {
      const nextStatus = normalizeTaskStatus(statut || task.statut, completed);
      if (!VALID_TASK_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ message: "Statut de tâche invalide." });
      }
      task.statut = nextStatus;
    }

    if (priorite !== undefined) {
      if (!VALID_TASK_PRIORITIES.includes(priorite)) {
        return res.status(400).json({ message: "Priorité de tâche invalide." });
      }
      task.priorite = priorite;
    }

    await task.save();
    await syncProjectStatus(task.projet);
    if (oldProjectId !== String(task.projet)) {
      await syncProjectStatus(oldProjectId);
    }

    const populated = await Task.findById(task._id)
      .populate("projet", "identifiant nom dateDebut dateFin statut")
      .populate("employe", "identifiant nom email poste departement");

    res.json({ message: "Tâche mise à jour avec succès.", task: populated });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// DELETE /api/tasks/:id - Delete task (Chef de projet)
router.delete("/:id", authorizeRoles("chef_projet"), async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: "Tâche introuvable." });
    }

    const project = await Project.findById(task.projet);
    if (
      req.user.role === "chef_projet" &&
      project &&
      String(project.chefDeProjet) !== req.user.id
    ) {
      return res.status(403).json({
        message: "Vous ne pouvez supprimer que les tâches de vos propres projets.",
      });
    }

    const projectId = task.projet;
    await Task.findByIdAndDelete(task._id);
    await syncProjectStatus(projectId);

    res.json({ message: "Tâche supprimée avec succès." });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

module.exports = router;

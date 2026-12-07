const express = require("express");
const Project = require("../models/Project");
const Task = require("../models/Task");
const authMiddleware = require("../middleware/auth");
const { authorizeRoles } = require("../middleware/auth");
const {
  validateProjectDates,
  validateTaskDeadline,
  canDeleteProject,
  computeProjectStatus,
} = require("../utils/businessRules");
const { findEmployeeForUser } = require("../utils/projectSync");

const router = express.Router();

router.use(authMiddleware);

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET /api/projects - Role-scoped list of projects with task counts
router.get("/", async (req, res) => {
  try {
    let filter = {};

    if (req.user.role === "chef_projet") {
      filter.chefDeProjet = req.user.id;
    } else if (req.user.role === "employe") {
      const employee = await findEmployeeForUser(req.user);
      if (!employee) {
        return res.json({ projects: [] });
      }
      const projectIds = await Task.distinct("projet", { employe: employee._id });
      filter._id = { $in: projectIds };
    }

    const projects = await Project.find(filter)
      .populate("chefDeProjet", "name email role")
      .sort({ createdAt: -1 })
      .lean();

    const projectIds = projects.map((p) => p._id);
    const tasks = await Task.find({ projet: { $in: projectIds } })
      .select("projet statut")
      .lean();

    const grouped = {};
    for (const t of tasks) {
      const pid = String(t.projet);
      if (!grouped[pid]) grouped[pid] = [];
      grouped[pid].push(t);
    }

    const enriched = projects.map((project) => {
      const pTasks = grouped[String(project._id)] || [];
      const totalTasks = pTasks.length;
      const completedTasks = pTasks.filter((t) => t.statut === "Terminée").length;
      const computedStatus = computeProjectStatus(pTasks);
      return {
        ...project,
        statut: computedStatus,
        totalTasks,
        completedTasks,
        progress: totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100),
      };
    });

    res.json({ projects: enriched });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// GET /api/projects/:id - Get project details & tasks
router.get("/:id", async (req, res) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate("chefDeProjet", "name email role")
      .lean();

    if (!project) {
      return res.status(404).json({ message: "Projet introuvable." });
    }

    if (
      req.user.role === "chef_projet" &&
      String(project.chefDeProjet?._id || project.chefDeProjet) !== req.user.id
    ) {
      return res.status(403).json({ message: "Accès interdit à ce projet." });
    }

    const tasks = await Task.find({ projet: project._id })
      .populate("employe", "identifiant nom email poste departement")
      .sort({ dateLimite: 1 })
      .lean();

    if (req.user.role === "employe") {
      const employee = await findEmployeeForUser(req.user);
      const participates =
        employee &&
        tasks.some((t) => t.employe && String(t.employe._id) === String(employee._id));
      if (!participates) {
        return res.status(403).json({ message: "Vous ne participez pas à ce projet." });
      }
    }

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.statut === "Terminée").length;

    res.json({
      project: {
        ...project,
        statut: computeProjectStatus(tasks),
        totalTasks,
        completedTasks,
        progress: totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100),
      },
      tasks,
    });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// POST /api/projects - Create project (Chef de projet)
router.post("/", authorizeRoles("chef_projet"), async (req, res) => {
  try {
    const { nom, description, dateDebut, dateFin, chefDeProjet } = req.body;

    if (!nom || !dateDebut || !dateFin) {
      return res
        .status(400)
        .json({ message: "Le nom, la date de début et la date de fin sont obligatoires." });
    }

    const dateCheck = validateProjectDates(dateDebut, dateFin);
    if (!dateCheck.valid) {
      return res.status(400).json({ message: dateCheck.message });
    }

    const trimmedName = nom.trim();
    const existing = await Project.findOne({
      nom: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, "i") },
    });
    if (existing) {
      return res.status(409).json({ message: "Le nom d'un projet doit être unique." });
    }

    const ownerId = req.user.role === "admin" && chefDeProjet ? chefDeProjet : req.user.id;

    const project = await Project.create({
      nom: trimmedName,
      description: description?.trim() || "",
      dateDebut: new Date(dateDebut),
      dateFin: new Date(dateFin),
      statut: "Non commencé",
      chefDeProjet: ownerId,
    });

    const populated = await Project.findById(project._id).populate(
      "chefDeProjet",
      "name email role"
    );

    res.status(201).json({
      message: "Projet créé avec succès.",
      project: populated,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Le nom d'un projet doit être unique." });
    }
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// PUT /api/projects/:id - Update project (Chef de projet owner)
router.put("/:id", authorizeRoles("chef_projet"), async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: "Projet introuvable." });
    }

    if (
      req.user.role === "chef_projet" &&
      String(project.chefDeProjet) !== req.user.id
    ) {
      return res.status(403).json({ message: "Vous ne pouvez modifier que vos propres projets." });
    }

    const { nom, description, dateDebut, dateFin, chefDeProjet } = req.body;
    const nextStart = dateDebut ? new Date(dateDebut) : project.dateDebut;
    const nextEnd = dateFin ? new Date(dateFin) : project.dateFin;

    const dateCheck = validateProjectDates(nextStart, nextEnd);
    if (!dateCheck.valid) {
      return res.status(400).json({ message: dateCheck.message });
    }

    if (nom && nom.trim().toLowerCase() !== project.nom.toLowerCase()) {
      const trimmedName = nom.trim();
      const duplicate = await Project.findOne({
        _id: { $ne: project._id },
        nom: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, "i") },
      });
      if (duplicate) {
        return res.status(409).json({ message: "Le nom d'un projet doit être unique." });
      }
      project.nom = trimmedName;
    }

    const existingTasks = await Task.find({ projet: project._id }).select("dateLimite titre statut");
    for (const task of existingTasks) {
      const deadlineCheck = validateTaskDeadline(task.dateLimite, {
        dateDebut: nextStart,
        dateFin: nextEnd,
      });
      if (!deadlineCheck.valid) {
        return res.status(400).json({
          message: `Impossible de modifier les dates : la tâche "${task.titre}" a une date limite en dehors de la nouvelle période du projet.`,
        });
      }
    }

    if (description !== undefined) project.description = description.trim();
    project.dateDebut = nextStart;
    project.dateFin = nextEnd;
    if (req.user.role === "admin" && chefDeProjet) {
      project.chefDeProjet = chefDeProjet;
    }
    project.statut = computeProjectStatus(existingTasks);

    await project.save();

    const populated = await Project.findById(project._id).populate(
      "chefDeProjet",
      "name email role"
    );

    res.json({ message: "Projet mis à jour avec succès.", project: populated });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Le nom d'un projet doit être unique." });
    }
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// DELETE /api/projects/:id - Delete project only if it has NO associated tasks
router.delete("/:id", authorizeRoles("chef_projet"), async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: "Projet introuvable." });
    }

    if (
      req.user.role === "chef_projet" &&
      String(project.chefDeProjet) !== req.user.id
    ) {
      return res.status(403).json({ message: "Vous ne pouvez supprimer que vos propres projets." });
    }

    const taskCount = await Task.countDocuments({ projet: project._id });
    const check = canDeleteProject(taskCount);
    if (!check.allowed) {
      return res.status(400).json({ message: check.message });
    }

    await Project.findByIdAndDelete(project._id);
    res.json({ message: "Projet supprimé avec succès." });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

module.exports = router;

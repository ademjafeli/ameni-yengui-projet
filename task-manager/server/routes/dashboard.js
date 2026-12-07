const express = require("express");
const Project = require("../models/Project");
const Task = require("../models/Task");
const Employee = require("../models/Employee");
const authMiddleware = require("../middleware/auth");
const { buildDashboardStats, computeProjectStatus } = require("../utils/businessRules");
const { findEmployeeForUser } = require("../utils/projectSync");

const router = express.Router();

router.use(authMiddleware);

// GET /api/dashboard/stats
router.get("/stats", async (req, res) => {
  try {
    let projects = [];
    let tasks = [];

    if (req.user.role === "admin") {
      projects = await Project.find().lean();
      tasks = await Task.find()
        .populate("projet", "identifiant nom")
        .populate("employe", "identifiant nom")
        .lean();
    } else if (req.user.role === "chef_projet") {
      projects = await Project.find({ chefDeProjet: req.user.id }).lean();
      const projectIds = projects.map((p) => p._id);
      tasks = await Task.find({ projet: { $in: projectIds } })
        .populate("projet", "identifiant nom")
        .populate("employe", "identifiant nom")
        .lean();
    } else {
      const emp = await findEmployeeForUser(req.user);
      if (emp) {
        tasks = await Task.find({ employe: emp._id })
          .populate("projet", "identifiant nom")
          .populate("employe", "identifiant nom")
          .lean();
        const projectIds = [...new Set(tasks.map((t) => String(t.projet?._id || t.projet)))];
        projects = await Project.find({ _id: { $in: projectIds } }).lean();
      }
    }

    // Ensure project status matches current tasks accurately
    const allTasksForProjects =
      req.user.role === "employe"
        ? await Task.find({ projet: { $in: projects.map((p) => p._id) } }).lean()
        : tasks;

    const syncedProjects = projects.map((p) => {
      const pTasks = allTasksForProjects.filter(
        (t) => String(t.projet?._id || t.projet) === String(p._id)
      );
      return { ...p, statut: computeProjectStatus(pTasks) };
    });

    const stats = buildDashboardStats(syncedProjects, tasks);
    const totalEmployees =
      req.user.role === "admin" || req.user.role === "chef_projet"
        ? await Employee.countDocuments()
        : undefined;

    res.json({
      stats: {
        ...stats,
        totalEmployees,
      },
      recentTasks: tasks.slice(0, 6),
    });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

module.exports = router;

const express = require("express");
const bcrypt = require("bcryptjs");
const Employee = require("../models/Employee");
const Task = require("../models/Task");
const User = require("../models/User");
const authMiddleware = require("../middleware/auth");
const { authorizeRoles } = require("../middleware/auth");
const { canDeleteEmployee } = require("../utils/businessRules");

const router = express.Router();

router.use(authMiddleware);

// GET /api/employees - Admin & Chef de projet can view employees
router.get("/", authorizeRoles("admin", "chef_projet"), async (req, res) => {
  try {
    const employees = await Employee.find().sort({ createdAt: -1 }).lean();
    const tasks = await Task.find({ employe: { $ne: null } }).select("employe statut").lean();

    const statsByEmp = {};
    for (const t of tasks) {
      const empId = String(t.employe);
      if (!statsByEmp[empId]) {
        statsByEmp[empId] = { totalTasks: 0, inProgressTasks: 0, completedTasks: 0 };
      }
      statsByEmp[empId].totalTasks += 1;
      if (t.statut === "En cours") statsByEmp[empId].inProgressTasks += 1;
      if (t.statut === "Terminée") statsByEmp[empId].completedTasks += 1;
    }

    const enriched = employees.map((emp) => ({
      ...emp,
      ...(statsByEmp[String(emp._id)] || {
        totalTasks: 0,
        inProgressTasks: 0,
        completedTasks: 0,
      }),
    }));

    res.json({ employees: enriched });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// POST /api/employees - Admin only
router.post("/", authorizeRoles("admin"), async (req, res) => {
  try {
    const { nom, email, poste, departement, telephone, password } = req.body;

    if (!nom || !email) {
      return res.status(400).json({ message: "Le nom et l'email sont obligatoires." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingEmp = await Employee.findOne({ email: normalizedEmail });
    if (existingEmp) {
      return res.status(409).json({ message: "Un employé avec cet email existe déjà." });
    }

    let linkedUser = await User.findOne({ email: normalizedEmail });
    if (!linkedUser && password) {
      if (password.length < 8) {
        return res
          .status(400)
          .json({ message: "Le mot de passe du compte doit contenir au moins 8 caractères." });
      }
      const hashedPassword = await bcrypt.hash(password, 10);
      linkedUser = await User.create({
        name: nom.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role: "employe",
      });
    }

    const employee = await Employee.create({
      nom: nom.trim(),
      email: normalizedEmail,
      poste: poste?.trim() || "Développeur",
      departement: departement?.trim() || "Informatique",
      telephone: telephone?.trim() || "",
      user: linkedUser ? linkedUser._id : null,
    });

    res.status(201).json({ message: "Employé créé avec succès.", employee });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// PUT /api/employees/:id - Admin only
router.put("/:id", authorizeRoles("admin"), async (req, res) => {
  try {
    const { nom, email, poste, departement, telephone } = req.body;
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({ message: "Employé introuvable." });
    }

    if (email && email.trim().toLowerCase() !== employee.email) {
      const duplicate = await Employee.findOne({ email: email.trim().toLowerCase() });
      if (duplicate) {
        return res.status(409).json({ message: "Cet email est déjà attribué à un autre employé." });
      }
      employee.email = email.trim().toLowerCase();
    }

    if (nom) employee.nom = nom.trim();
    if (poste !== undefined) employee.poste = poste.trim();
    if (departement !== undefined) employee.departement = departement.trim();
    if (telephone !== undefined) employee.telephone = telephone.trim();

    await employee.save();

    if (employee.user) {
      const userConflict = await User.findOne({
        _id: { $ne: employee.user },
        email: employee.email,
      });
      if (!userConflict) {
        await User.findByIdAndUpdate(employee.user, {
          $set: { name: employee.nom, email: employee.email },
        });
      }
    }

    res.json({ message: "Employé mis à jour avec succès.", employee });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// DELETE /api/employees/:id - Admin only
// Business rule: cannot delete an employee if they still have "En cours" tasks
router.delete("/:id", authorizeRoles("admin"), async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ message: "Employé introuvable." });
    }

    const empTasks = await Task.find({ employe: employee._id }).select("statut");
    const check = canDeleteEmployee(empTasks);

    if (!check.allowed) {
      return res.status(400).json({ message: check.message });
    }

    // Unassign any remaining non-in-progress tasks before deletion
    await Task.updateMany({ employe: employee._id }, { $set: { employe: null } });
    await Employee.findByIdAndDelete(employee._id);

    res.json({ message: "Employé supprimé avec succès." });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

module.exports = router;

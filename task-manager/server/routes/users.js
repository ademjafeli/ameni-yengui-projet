const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Employee = require("../models/Employee");
const authMiddleware = require("../middleware/auth");
const { authorizeRoles } = require("../middleware/auth");
const { VALID_ROLES } = require("../utils/businessRules");
const { ensureEmployeeForUser } = require("../utils/projectSync");

const router = express.Router();

router.use(authMiddleware, authorizeRoles("admin"));

// GET /api/users - List all users
router.get("/", async (req, res) => {
  try {
    const users = await User.find().select("-password").sort({ createdAt: -1 });
    res.json({ users });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// POST /api/users - Create user
router.post("/", async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "Nom, email et mot de passe sont obligatoires." });
    }

    if (password.length < 8) {
      return res
        .status(400)
        .json({ message: "Le mot de passe doit contenir au moins 8 caractères." });
    }

    if (role && !VALID_ROLES.includes(role)) {
      return res.status(400).json({ message: "Rôle utilisateur invalide." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: "Cette adresse email est déjà utilisée." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const assignedRole = role || "employe";

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: assignedRole,
    });

    if (assignedRole === "employe") {
      await ensureEmployeeForUser(user);
    }

    const safeUser = user.toObject();
    delete safeUser.password;
    res.status(201).json({ message: "Utilisateur créé avec succès.", user: safeUser });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// PUT /api/users/:id - Update user & role
router.put("/:id", async (req, res) => {
  try {
    const { name, email, role, password } = req.body;
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ message: "Utilisateur introuvable." });
    }

    if (role && !VALID_ROLES.includes(role)) {
      return res.status(400).json({ message: "Rôle utilisateur invalide." });
    }

    if (email && email.trim().toLowerCase() !== user.email) {
      const duplicate = await User.findOne({ email: email.trim().toLowerCase() });
      if (duplicate) {
        return res.status(409).json({ message: "Cette adresse email est déjà utilisée." });
      }
      user.email = email.trim().toLowerCase();
    }

    if (name) user.name = name.trim();
    if (role) user.role = role;

    if (password) {
      if (password.length < 8) {
        return res
          .status(400)
          .json({ message: "Le mot de passe doit contenir au moins 8 caractères." });
      }
      user.password = await bcrypt.hash(password, 10);
    }

    await user.save();

    // Keep linked Employee profile synchronized if name or email changed
    await Employee.updateMany(
      { user: user._id },
      { $set: { nom: user.name, email: user.email } }
    );

    if (user.role === "employe") {
      await ensureEmployeeForUser(user);
    }

    const safeUser = user.toObject();
    delete safeUser.password;
    res.json({ message: "Utilisateur mis à jour.", user: safeUser });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// DELETE /api/users/:id - Delete user
router.delete("/:id", async (req, res) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ message: "Vous ne pouvez pas supprimer votre propre compte." });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: "Utilisateur introuvable." });
    }

    await Employee.updateMany({ user: user._id }, { $set: { user: null } });
    await User.findByIdAndDelete(req.params.id);

    res.json({ message: "Utilisateur supprimé avec succès." });
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

module.exports = router;

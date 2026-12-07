const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

require("dotenv").config({ path: path.join(__dirname, "../.env") });

const app = require("../index");
const User = require("../models/User");
const Employee = require("../models/Employee");
const Project = require("../models/Project");
const Task = require("../models/Task");

const TEST_MONGO_URI = "mongodb://127.0.0.1:27017/task-manager-test";

let server;
let baseUrl;
let adminToken;
let chef1Token;
let chef2Token;
let emp1Token;
let emp2Token;
let adminId;
let emp1Doc;
let emp2Doc;

async function api(endpoint, options = {}) {
  const res = await fetch(`${baseUrl}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe("Tests d'intégration API, Sécurité RBAC & Règles Métier", () => {
  before(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_key";
    await mongoose.connect(TEST_MONGO_URI);
    await mongoose.connection.db.dropDatabase();

    server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}/api`;

    const hash = await bcrypt.hash("password123", 10);
    const admin = await User.create({
      name: "Admin Test",
      email: "admin.test@tn.com",
      password: hash,
      role: "admin",
    });
    adminId = String(admin._id);

    await User.create({
      name: "Chef Un",
      email: "chef1@tn.com",
      password: hash,
      role: "chef_projet",
    });
    await User.create({
      name: "Chef Deux",
      email: "chef2@tn.com",
      password: hash,
      role: "chef_projet",
    });
    const emp1User = await User.create({
      name: "Employe Un",
      email: "emp1@tn.com",
      password: hash,
      role: "employe",
    });
    const emp2User = await User.create({
      name: "Employe Deux",
      email: "emp2@tn.com",
      password: hash,
      role: "employe",
    });

    emp1Doc = await Employee.create({
      nom: "Employe Un",
      email: "emp1@tn.com",
      poste: "Dev",
      user: emp1User._id,
    });
    emp2Doc = await Employee.create({
      nom: "Employe Deux",
      email: "emp2@tn.com",
      poste: "QA",
      user: emp2User._id,
    });

    adminToken = (
      await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "admin.test@tn.com", password: "password123" }),
      })
    ).data.token;
    chef1Token = (
      await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "chef1@tn.com", password: "password123" }),
      })
    ).data.token;
    chef2Token = (
      await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "chef2@tn.com", password: "password123" }),
      })
    ).data.token;
    emp1Token = (
      await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "emp1@tn.com", password: "password123" }),
      })
    ).data.token;
    emp2Token = (
      await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "emp2@tn.com", password: "password123" }),
      })
    ).data.token;
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.db.dropDatabase();
      await mongoose.disconnect();
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it("rejette les requêtes sans token ou avec token invalide (401) et supprime /register (404)", async () => {
    assert.equal((await api("/projects")).status, 401);
    assert.equal(
      (await api("/tasks", { headers: { Authorization: "Bearer invalid.token.here" } })).status,
      401
    );
    assert.equal(
      (
        await api("/auth/register", {
          method: "POST",
          body: JSON.stringify({ name: "X", email: "x@tn.com", password: "password123" }),
        })
      ).status,
      404
    );

    const me = await api("/auth/me", { headers: { Authorization: `Bearer ${emp1Token}` } });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.role, "employe");
    assert.equal(String(me.data.user.employeeId), String(emp1Doc._id));
  });

  it("applique la matrice RBAC : Admin gère utilisateurs/employés, consulte projets/stats sans modifier projets/tâches", async () => {
    // Admin cannot delete self
    assert.equal(
      (
        await api(`/users/${adminId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      ).status,
      400
    );

    // Admin creates & updates a user
    const createdUser = await api("/users", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: "Nouveau Membre",
        email: "nouveau@tn.com",
        password: "password123",
        role: "employe",
      }),
    });
    assert.equal(createdUser.status, 201);
    const newUserId = createdUser.data.user._id;

    // Chef & Employe cannot access /api/users
    assert.equal(
      (await api("/users", { headers: { Authorization: `Bearer ${chef1Token}` } })).status,
      403
    );
    assert.equal(
      (await api("/users", { headers: { Authorization: `Bearer ${emp1Token}` } })).status,
      403
    );

    // Admin cannot create project (only Chef de projet)
    assert.equal(
      (
        await api("/projects", {
          method: "POST",
          headers: { Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            nom: "Admin Project",
            dateDebut: "2026-01-01",
            dateFin: "2026-02-01",
          }),
        })
      ).status,
      403
    );

    // Cleanup created user
    assert.equal(
      (
        await api(`/users/${newUserId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      ).status,
      200
    );
  });

  it("gère le cycle de vie complet Projets + Tâches + Filtrage + Tri + Isolation entre Chefs et Employés", async () => {
    // Chef 1 creates Project A & Project B
    const pA = await api("/projects", {
      method: "POST",
      headers: { Authorization: `Bearer ${chef1Token}` },
      body: JSON.stringify({
        nom: "Projet Alpha",
        description: "Premier projet",
        dateDebut: "2026-01-01",
        dateFin: "2026-12-31",
      }),
    });
    assert.equal(pA.status, 201);
    const pAId = pA.data.project._id;

    const pB = await api("/projects", {
      method: "POST",
      headers: { Authorization: `Bearer ${chef1Token}` },
      body: JSON.stringify({
        nom: "Projet Beta",
        description: "Second projet",
        dateDebut: "2026-01-01",
        dateFin: "2026-12-31",
      }),
    });
    assert.equal(pB.status, 201);
    const pBId = pB.data.project._id;

    // Chef 2 cannot edit or delete Chef 1's project
    assert.equal(
      (
        await api(`/projects/${pAId}`, {
          method: "PUT",
          headers: { Authorization: `Bearer ${chef2Token}` },
          body: JSON.stringify({ nom: "Hack" }),
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/projects/${pAId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${chef2Token}` },
        })
      ).status,
      403
    );

    // Chef 1 creates 3 tasks in Project A (1 overdue, 1 unassigned, 1 assigned to emp1)
    const t1 = await api("/tasks", {
      method: "POST",
      headers: { Authorization: `Bearer ${chef1Token}` },
      body: JSON.stringify({
        titre: "API Auth",
        projet: pAId,
        employe: emp1Doc._id,
        priorite: "Haute",
        statut: "En cours",
        dateLimite: "2026-02-01", // overdue relative to 2026-12-07
      }),
    });
    assert.equal(t1.status, 201);
    const t1Id = t1.data.task._id;

    const t2 = await api("/tasks", {
      method: "POST",
      headers: { Authorization: `Bearer ${chef1Token}` },
      body: JSON.stringify({
        titre: "Maquette UI",
        projet: pAId,
        employe: null,
        priorite: "Faible",
        statut: "Non commencée",
        dateLimite: "2026-12-28",
      }),
    });
    assert.equal(t2.status, 201);
    const t2Id = t2.data.task._id;

    // Project A cannot shrink end date before t2.dateLimite (2026-12-28)
    const shrinkFail = await api(`/projects/${pAId}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${chef1Token}` },
      body: JSON.stringify({ dateFin: "2026-12-20" }),
    });
    assert.equal(shrinkFail.status, 400);

    // Move t2 from Project A to Project B -> Project A now only has t1 ("En cours"), Project B has t2 ("Non commencée")
    const moveRes = await api(`/tasks/${t2Id}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${chef1Token}` },
      body: JSON.stringify({ projet: pBId }),
    });
    assert.equal(moveRes.status, 200);

    // Mark t1 as Terminée via Employe 1 -> Project A becomes "Terminé"
    assert.equal(
      (
        await api(`/tasks/${t1Id}`, {
          method: "PUT",
          headers: { Authorization: `Bearer ${emp1Token}` },
          body: JSON.stringify({ statut: "Terminée" }),
        })
      ).status,
      200
    );

    const pADetail = await api(`/projects/${pAId}`, {
      headers: { Authorization: `Bearer ${chef1Token}` },
    });
    assert.equal(pADetail.data.project.statut, "Terminé");

    // Employe 2 (not participating in Project A) cannot view Project A or edit t1
    assert.equal(
      (await api(`/projects/${pAId}`, { headers: { Authorization: `Bearer ${emp2Token}` } })).status,
      403
    );
    assert.equal(
      (
        await api(`/tasks/${t1Id}`, {
          method: "PUT",
          headers: { Authorization: `Bearer ${emp2Token}` },
          body: JSON.stringify({ statut: "En cours" }),
        })
      ).status,
      403
    );

    // Employe 1 sees only Project A in /api/projects and sees all tasks in Project A (including teammate's task read-only)
    const emp1Projects = await api("/projects", {
      headers: { Authorization: `Bearer ${emp1Token}` },
    });
    assert.equal(emp1Projects.data.projects.length, 1);
    assert.equal(emp1Projects.data.projects[0]._id, pAId);

    // Add teammate task t3 assigned to Employe 2 inside Project A
    const t3 = await api("/tasks", {
      method: "POST",
      headers: { Authorization: `Bearer ${chef1Token}` },
      body: JSON.stringify({
        titre: "Revue Code Collègue",
        projet: pAId,
        employe: emp2Doc._id,
        priorite: "Moyenne",
        statut: "Terminée",
        dateLimite: "2026-12-10",
      }),
    });
    assert.equal(t3.status, 201);
    const t3Id = t3.data.task._id;

    // Employe 1 sees BOTH t1 and t3 (same project), can inspect t3, cannot modify t3 (403), and can filter employe=mine
    const emp1Tasks = await api("/tasks", { headers: { Authorization: `Bearer ${emp1Token}` } });
    assert.equal(emp1Tasks.data.tasks.length, 2);

    assert.equal(
      (await api(`/tasks/${t3Id}`, { headers: { Authorization: `Bearer ${emp1Token}` } })).status,
      200
    );
    assert.equal(
      (
        await api(`/tasks/${t3Id}`, {
          method: "PUT",
          headers: { Authorization: `Bearer ${emp1Token}` },
          body: JSON.stringify({ statut: "En cours" }),
        })
      ).status,
      403
    );

    const emp1MineOnly = await api("/tasks?employe=mine", {
      headers: { Authorization: `Bearer ${emp1Token}` },
    });
    assert.equal(emp1MineOnly.data.tasks.length, 1);
    assert.equal(emp1MineOnly.data.tasks[0]._id, t1Id);

    // Search & filter unassigned tasks + exact deadline filter + regex-safe search
    const unassignedSearch = await api(
      "/tasks?employe=unassigned&search=Maquette&dateLimite=2026-12-28&dateMode=exact",
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(unassignedSearch.status, 200);
    assert.equal(unassignedSearch.data.tasks.length, 1);
    assert.equal(unassignedSearch.data.tasks[0]._id, t2Id);

    const exactMiss = await api("/tasks?dateLimite=2026-12-27&dateMode=exact", {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(exactMiss.status, 200);
    assert.equal(exactMiss.data.tasks.length, 0);

    const regexSafe = await api("/tasks?search=(test)[", {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(regexSafe.status, 200);

    // Employee update syncs linked User name
    const empUpdate = await api(`/employees/${emp2Doc._id}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ nom: "Employe Deux Synced" }),
    });
    assert.equal(empUpdate.status, 200);
    const emp2Me = await api("/auth/me", { headers: { Authorization: `Bearer ${emp2Token}` } });
    assert.equal(emp2Me.data.user.name, "Employe Deux Synced");

    // Admin dashboard stats check
    const adminStats = await api("/dashboard/stats", {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminStats.status, 200);
    assert.equal(adminStats.data.stats.totalProjects, 2);
    assert.equal(adminStats.data.stats.completedProjects, 1);
    assert.equal(adminStats.data.stats.totalTasks, 3);
  });
});

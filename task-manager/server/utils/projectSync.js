const Project = require("../models/Project");
const Task = require("../models/Task");
const Employee = require("../models/Employee");
const { computeProjectStatus } = require("./businessRules");

/**
 * Recalculates and persists a project's global status based on its current tasks.
 */
async function syncProjectStatus(projectId) {
  if (!projectId) return null;
  const tasks = await Task.find({ projet: projectId }).select("statut");
  const nextStatus = computeProjectStatus(tasks);
  return Project.findByIdAndUpdate(
    projectId,
    { statut: nextStatus },
    { returnDocument: "after" }
  );
}

/**
 * Finds the Employee document linked to a User (by user ID or fallback email).
 */
async function findEmployeeForUser(user) {
  if (!user) return null;
  const userId = user._id || user.id;
  let employee = await Employee.findOne({ user: userId });
  if (!employee && user.email) {
    employee = await Employee.findOne({ email: user.email.toLowerCase() });
    if (employee && !employee.user) {
      employee.user = userId;
      await employee.save();
    }
  }
  return employee;
}

/**
 * Ensures an Employee record exists and is linked when a User has role "employe".
 */
async function ensureEmployeeForUser(user) {
  if (!user || user.role !== "employe") return null;
  let employee = await findEmployeeForUser(user);
  if (!employee) {
    employee = await Employee.create({
      nom: user.name,
      email: user.email.toLowerCase(),
      poste: "Employé",
      departement: "Informatique",
      user: user._id,
    });
  }
  return employee;
}

module.exports = {
  syncProjectStatus,
  findEmployeeForUser,
  ensureEmployeeForUser,
};

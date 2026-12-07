const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema(
  {
    identifiant: {
      type: String,
      unique: true,
      trim: true,
    },
    titre: {
      type: String,
      required: [true, "Le titre de la tâche est obligatoire"],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    statut: {
      type: String,
      enum: ["Non commencée", "En cours", "Terminée"],
      default: "Non commencée",
    },
    priorite: {
      type: String,
      enum: ["Faible", "Moyenne", "Haute"],
      default: "Moyenne",
    },
    dateLimite: {
      type: Date,
      required: [true, "La date limite est obligatoire"],
    },
    projet: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: [true, "Une tâche doit obligatoirement appartenir à un projet"],
    },
    employe: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },
  },
  { timestamps: true }
);

taskSchema.pre("save", async function () {
  if (!this.identifiant) {
    const suffix = String(this._id).slice(-5).toUpperCase();
    this.identifiant = `TSK-${suffix}`;
  }
});

module.exports = mongoose.model("Task", taskSchema);

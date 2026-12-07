const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
  {
    identifiant: {
      type: String,
      unique: true,
      trim: true,
    },
    nom: {
      type: String,
      required: [true, "Le nom du projet est obligatoire"],
      unique: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    dateDebut: {
      type: Date,
      required: [true, "La date de début est obligatoire"],
    },
    dateFin: {
      type: Date,
      required: [true, "La date de fin est obligatoire"],
    },
    statut: {
      type: String,
      enum: ["Non commencé", "En cours", "Terminé"],
      default: "Non commencé",
    },
    chefDeProjet: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Le chef de projet est obligatoire"],
    },
  },
  { timestamps: true }
);

projectSchema.pre("save", async function () {
  if (!this.identifiant) {
    const suffix = String(this._id).slice(-5).toUpperCase();
    this.identifiant = `PRJ-${suffix}`;
  }
});

module.exports = mongoose.model("Project", projectSchema);

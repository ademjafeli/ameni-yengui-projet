const mongoose = require("mongoose");

const employeeSchema = new mongoose.Schema(
  {
    identifiant: {
      type: String,
      unique: true,
      trim: true,
    },
    nom: {
      type: String,
      required: [true, "Le nom de l'employé est obligatoire"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "L'email de l'employé est obligatoire"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    poste: {
      type: String,
      trim: true,
      default: "Développeur",
    },
    departement: {
      type: String,
      trim: true,
      default: "Informatique",
    },
    telephone: {
      type: String,
      trim: true,
      default: "",
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

employeeSchema.pre("save", async function () {
  if (!this.identifiant) {
    const suffix = String(this._id).slice(-5).toUpperCase();
    this.identifiant = `EMP-${suffix}`;
  }
});

module.exports = mongoose.model("Employee", employeeSchema);

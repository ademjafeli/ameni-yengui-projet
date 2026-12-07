import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { toInputDate, isOverdueClient, ROLE_LABELS } from "../src/utils/api.js";

describe("Utilitaires Frontend (api.js)", () => {
  it("convertit correctement une date ISO vers format input YYYY-MM-DD", () => {
    assert.equal(toInputDate("2026-12-15T10:30:00.000Z"), "2026-12-15");
    assert.equal(toInputDate(""), "");
    assert.equal(toInputDate("not-a-date"), "");
  });

  it("détecte les tâches en retard côté client sans faux positif sur les tâches terminées", () => {
    assert.equal(
      isOverdueClient({ statut: "En cours", dateLimite: "2020-01-01" }),
      true
    );
    assert.equal(
      isOverdueClient({ statut: "Terminée", dateLimite: "2020-01-01" }),
      false
    );
    assert.equal(
      isOverdueClient({ statut: "Non commencée", dateLimite: "2099-01-01" }),
      false
    );
  });

  it("expose les libellés des 3 rôles", () => {
    assert.equal(ROLE_LABELS.admin, "Administrateur");
    assert.equal(ROLE_LABELS.chef_projet, "Chef de projet");
    assert.equal(ROLE_LABELS.employe, "Employé");
  });
});

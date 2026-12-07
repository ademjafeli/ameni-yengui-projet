# Rapport de Projet — Plateforme de Gestion de Projets et Tâches

**Établissement :** ISSAT Kasserine  
**Filière :** 3 GLSI — TP Software Development  
**Enseignante :** A. Yengui  

---

## 1. Cahier des charges

### 1.1 Objectifs du système
L'application web **TaskFlow Pro** centralise la gestion des projets, le suivi des tâches, l'affectation aux employés et la visualisation des indicateurs d'avancement dans un tableau de bord unifié :
- Gérer les utilisateurs et leurs rôles (RBAC : Administrateur, Chef de projet, Employé).
- Gérer les employés et les projets (création, consultation, détail, modification, suppression contrôlée).
- Gérer les tâches, leur priorité, leur statut et leur affectation facultative aux employés.
- Rechercher, filtrer et trier les tâches selon plusieurs critères.
- Calculer automatiquement l'état global des projets à partir de leurs tâches.
- Présenter les statistiques clés et graphiques dans un tableau de bord.

### 1.2 Acteurs
| Acteur | Droits et responsabilités |
| :--- | :--- |
| **Administrateur** | Se connecter, gérer les employés (CRUD avec contrôle de suppression), gérer les utilisateurs et leurs rôles, consulter tous les projets et le tableau de bord global. |
| **Chef de projet** | Se connecter, créer/modifier/supprimer ses projets, consulter ses projets, créer/modifier/supprimer des tâches, affecter les tâches aux employés, modifier les priorités et suivre l'avancement. |
| **Employé** | Se connecter, consulter les projets auxquels il participe, consulter ses tâches assignées, modifier l'état de ses tâches (`Non commencée`, `En cours`, `Terminée`) et consulter leurs informations. |

### 1.3 Besoins fonctionnels
1. **Authentification & RBAC** : Connexion JWT (comptes gérés par l'Administrateur), contrôle d'accès par rôle.
2. **Gestion des utilisateurs & employés** : Création, modification, suppression (interdite si l'employé possède des tâches « En cours »).
3. **Gestion des projets** : Nom unique obligatoire, dates début/fin cohérentes, suppression interdite s'il possède des tâches associées, calcul automatique du statut (`Non commencé`, `En cours`, `Terminé`).
4. **Gestion des tâches** : Appartenance obligatoire à un projet, affectation facultative à un employé existant, date limite incluse dans la période du projet, recherche par titre, filtrage multi-critères (projet, employé, statut, priorité, date limite, retard) et tri.
5. **Tableau de bord** : Nombre de projets, nombre de tâches, tâches terminées, en cours, non commencées, en retard, projets terminés, plus graphiques visuels.

### 1.4 Besoins non-fonctionnels
- **Sécurité** : Hachage des mots de passe avec `bcryptjs`, authentification par jeton JWT, validation côté serveur de toutes les règles métier.
- **Ergonomie & Performance** : Interface réactive (React + Vite), filtres dynamiques, réponses API rapides.
- **Maintenabilité & Fiabilité** : Architecture modulaire (MVC / Routes + Modèles + Règles métier isolées) et tests unitaires automatisés.

---

## 2. Modélisation UML

### 2.1 Diagramme de cas d'utilisation (UC) général

```mermaid
flowchart LR
    Admin["Administrateur"]
    Chef["Chef de projet"]
    Emp["Employé"]

    subgraph Systeme["Plateforme de Gestion de Projets et Tâches"]
        UC1(["Se connecter"])
        UC2(["Gérer les utilisateurs et rôles"])
        UC3(["Gérer les employés"])
        UC4(["Gérer les projets"])
        UC5(["Consulter les projets"])
        UC6(["Gérer et affecter les tâches"])
        UC7(["Rechercher / Filtrer / Trier les tâches"])
        UC8(["Modifier statut de ses tâches"])
        UC9(["Consulter le tableau de bord et statistiques"])
    end

    Admin --> UC1
    Admin --> UC2
    Admin --> UC3
    Admin --> UC5
    Admin --> UC9

    Chef --> UC1
    Chef --> UC4
    Chef --> UC5
    Chef --> UC6
    Chef --> UC7
    Chef --> UC9

    Emp --> UC1
    Emp --> UC5
    Emp --> UC7
    Emp --> UC8
```

### 2.2 Diagramme de cas d'utilisation détaillé : « Gérer les projets »

```mermaid
flowchart LR
    Chef["Chef de projet"]
    Admin["Administrateur"]

    subgraph UC_Projets["Scénario : Gérer les projets"]
        P1(["Consulter la liste des projets"])
        P2(["Consulter le détail d'un projet"])
        P3(["Créer un projet"])
        P4(["Modifier un projet"])
        P5(["Supprimer un projet"])
        P6(["Vérifier unicité du nom et dates"])
        P7(["Vérifier absence de tâches associées"])
        P8(["Recalculer statut global du projet"])
    end

    Chef --> P1
    Chef --> P2
    Chef --> P3
    Chef --> P4
    Chef --> P5
    Admin --> P1
    Admin --> P2

    P3 -.->|include| P6
    P4 -.->|include| P6
    P4 -.->|include| P8
    P5 -.->|include| P7
```

### 2.3 Diagramme de séquences : « Créer tâche »

```mermaid
sequenceDiagram
    actor Chef as Chef de projet
    participant UI as Interface React (Tasks.jsx)
    participant API as API Express (/api/tasks)
    participant Rules as Règles Métier (businessRules.js)
    participant DB as MongoDB

    Chef->>UI: Remplit le formulaire (titre, projet, employé, priorité, dateLimite)
    UI->>API: POST /api/tasks (JWT + payload)
    API->>API: Vérifier JWT et rôle (chef_projet ou admin)
    API->>DB: Rechercher le Projet associé
    DB-->>API: Projet (dateDebut, dateFin)
    alt Employé renseigné
        API->>DB: Vérifier existence de l'Employé
        DB-->>API: Employé valide
    end
    API->>Rules: validateTaskDeadline(dateLimite, projet)
    Rules-->>API: Valide (dateLimite dans [dateDebut, dateFin])
    API->>DB: Insérer la nouvelle Tâche
    DB-->>API: Tâche créée
    API->>DB: Charger les tâches du projet
    API->>Rules: computeProjectStatus(tasks)
    Rules-->>API: Nouveau statut du projet
    API->>DB: Mettre à jour Project.statut
    API-->>UI: 201 Created (tâche créée)
    UI-->>Chef: Afficher la tâche et rafraîchir la liste
```

### 2.4 Diagramme de classes du système

```mermaid
classDiagram
    class User {
        +ObjectId id
        +String name
        +String email
        +String password
        +String role
        +Date createdAt
    }

    class Employee {
        +ObjectId id
        +String identifiant
        +String nom
        +String email
        +String poste
        +String departement
        +String telephone
    }

    class Project {
        +ObjectId id
        +String identifiant
        +String nom
        +String description
        +Date dateDebut
        +Date dateFin
        +String statut
        +computeStatus()
    }

    class Task {
        +ObjectId id
        +String identifiant
        +String titre
        +String description
        +String statut
        +String priorite
        +Date dateLimite
        +isOverdue()
    }

    User "1" -- "0..1" Employee : correspond à
    User "1" -- "0..*" Project : dirige (chefDeProjet)
    Project "1" *-- "0..*" Task : contient
    Employee "0..1" <-- "0..*" Task : est affectée à
```

---

## 3. Base de données — Modèle relationnel

Modèle relationnel logique correspondant aux entités du système (implémenté sous MongoDB/Mongoose dans `task-manager/server/models/`) :

- **UTILISATEUR** (`#id`, `name`, `email` [UNIQUE], `password`, `role` [`admin`|`chef_projet`|`employe`], `created_at`)
- **EMPLOYE** (`#id`, `identifiant` [UNIQUE], `nom`, `email` [UNIQUE], `poste`, `departement`, `telephone`, `*user_id` -> UTILISATEUR.id)
- **PROJET** (`#id`, `identifiant` [UNIQUE], `nom` [UNIQUE], `description`, `date_debut`, `date_fin`, `statut` [`Non commencé`|`En cours`|`Terminé`], `*chef_projet_id` -> UTILISATEUR.id)
- **TACHE** (`#id`, `identifiant` [UNIQUE], `titre`, `description`, `statut` [`Non commencée`|`En cours`|`Terminée`], `priorite` [`Faible`|`Moyenne`|`Haute`], `date_limite`, `*projet_id` -> PROJET.id [NOT NULL], `*employe_id` -> EMPLOYE.id [NULLABLE])

```mermaid
erDiagram
    UTILISATEUR ||--o| EMPLOYE : "lie"
    UTILISATEUR ||--o{ PROJET : "gere"
    PROJET ||--o{ TACHE : "contient"
    EMPLOYE ||--o{ TACHE : "recoit"
```

---

## 4. Sprint et Backlog Produit

### 4.1 Backlog Produit (User Stories)
| ID | Acteur | User Story | Priorité | Sprint |
| :--- | :--- | :--- | :--- | :--- |
| **US-01** | Utilisateur | En tant qu'utilisateur, je veux me connecter avec mon email et mot de passe afin d'accéder à mon espace selon mon rôle. | Haute | Sprint 1 |
| **US-02** | Administrateur | En tant qu'administrateur, je veux gérer les utilisateurs et leurs rôles (Admin, Chef de projet, Employé). | Haute | Sprint 1 |
| **US-03** | Administrateur | En tant qu'administrateur, je veux gérer les employés (ajout, modification, suppression bloquée si tâches en cours). | Haute | Sprint 1 |
| **US-04** | Chef de projet | En tant que chef de projet, je veux créer, consulter, modifier et supprimer un projet (nom unique, sans tâches à la suppression). | Haute | Sprint 2 |
| **US-05** | Chef de projet | En tant que chef de projet, je veux créer des tâches dans un projet, définir leur priorité et leur date limite cohérente, et les affecter à un employé. | Haute | Sprint 2 |
| **US-06** | Employé | En tant qu'employé, je veux consulter les projets auxquels je participe et modifier le statut de mes tâches. | Haute | Sprint 2 |
| **US-07** | Utilisateur | En tant qu'utilisateur, je veux rechercher une tâche par titre, filtrer (projet, employé, statut, priorité, date limite) et trier la liste. | Moyenne | Sprint 3 |
| **US-08** | Admin / Chef | En tant que responsable, je veux consulter un tableau de bord avec les 7 KPIs et des graphiques de progression. | Moyenne | Sprint 3 |
| **US-09** | Développeur | En tant que développeur, je veux exécuter des tests unitaires automatisés sur les règles métier critiques. | Haute | Sprint 3 |

### 4.2 Planification des Sprints
- **Sprint 1 — Authentification, Rôles & Équipe** : Modèles `User` & `Employee`, JWT, middleware RBAC, pages Login, Utilisateurs et Employés.
- **Sprint 2 — Cœur Métier Projets & Tâches** : Modèles `Project` & `Task`, règles métier (dates, unicité, affectation, recalcul automatique du statut projet), pages Projets, Détail Projet et Tâches.
- **Sprint 3 — Recherche, Tableau de bord & Tests** : Recherche/filtrage/tri multi-critères, KPIs + graphiques SVG, suite de tests unitaires backend (`node --test`).

---

## 5. Architecture Technique (Implémentation)

- **Backend** (`task-manager/server`) : Node.js, Express 5, Mongoose (MongoDB), JWT, `bcryptjs`.
- **Frontend** (`task-manager/client`) : React 19, Vite, React Router DOM 7, CSS personnalisé avec graphiques SVG natifs.
- **Tests unitaires** (`task-manager/server/tests/businessRules.test.js`) : Exécutables via `npm test` dans `task-manager/server` (17 tests couvrant le calcul du statut projet, la validation des dates, les règles de suppression, la détection des retards, les statistiques et le middleware RBAC).

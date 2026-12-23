# Kaman — interface

**Mes données restent les miennes.** Le service reçoit ce dont il a besoin ; l'usager voit qui l'a consulté, décide des accès et peut tout contester.

Hackathon « Privacy et Sécurité », défi 1 — Institut Universitaire Saint Jean, 23 décembre 2026.
Équipe Kaman : Derrick Kouadje, François Lionnel Bala Andegue, Isabelle Nishimwe, Léa Fortune Megnijio.

Interface web de [kaman-backend](https://github.com/BalaAndegue/kaman-backend) : React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, Radix UI. Mise en page inspirée des messageries de Google (Material 3), adaptée au mobile.

## Ce que chacun voit

| Rôle | Espace |
|---|---|
| **Usager** | Tableau de bord avec statistiques calculées dans le navigateur, famille (rattachement d'un mineur, accord parental), « Mes droits » (accès, rectification, effacement, opposition, portabilité), partage de groupe, dossiers déchiffrés dans le navigateur, « Vu par » sous chaque information, demandes d'accès à accepter (5, 15 ou 60 min) ou refuser, partage de champs à une personne de confiance, corrections, effacement, signalement d'un accès, export complet de ses données |
| **Agent** | Boîte de dossiers sous pseudonyme ; un dossier s'ouvre *pour une finalité* et ne montre que ses champs ; accès exceptionnel motivé (l'assistant masque les noms), validé par un superviseur ou par la personne concernée, refermé seul à échéance |
| **Superviseur** | Vue d'ensemble, validations (règle des deux personnes), réponses aux signalements, statistiques anonymisées envoyées au sous-traitant, purge des dossiers échus ; **éditeur du formulaire** de la structure (champs typés, sections, finalités, contrôle de minimisation, aperçu, versions), équipe d'agents, demandes de droits des usagers |
| **Administration Kaman** | Catalogue des structures affiliées et affiliation (avec son superviseur), fiche de chaque structure (versions, équipe, compteurs), suspension et réactivation motivées, santé de la plateforme (intégrité du journal, files d'attente, lots). Aucune donnée personnelle |
| **Sécurité (SSI)** | Intégrité du journal scellé, alertes, comptes : suspension, réactivation, mot de passe temporaire valable 24 h. Aucun accès au contenu |

Chaque rôle dispose aussi de « Ce que voit un attaquant » (démonstration) : vol complet de la base, **fouille du terminal** (méthode du mémoire de master de T. F. F. Valère, Université de Yaoundé I, 2025 : mots-clés de données personnelles et valeurs déchiffrées cherchés dans les cookies, le stockage local, le stockage de session et IndexedDB, et comparaison des attributs du cookie avec les sites audités), journal falsifié, écoute du réseau, dossier d'un collègue, ce que garde le sous-traitant.

Le navigateur ne garde aucune donnée personnelle : un seul cookie, `session` (aléatoire, HttpOnly, Secure, SameSite=Strict, 1 heure ; aucun cookie à travers le canal Kaman), une préférence d'affichage, et les dates de dernière visite rangées sous une empreinte du dossier, jamais sous son identifiant.

## Sécurité dans le navigateur

- Chaque valeur est chiffrée ici en **AES-256-GCM**, avec sa propre clé, liée au dossier et au champ ; la clé part scellée (**RSA-OAEP**) pour le coffre. Rien ne quitte l'onglet en clair.
- Pour lire, l'onglet crée une paire de clés **non exportable** ; le coffre re-scelle les clés des seuls champs autorisés pour elle. Les valeurs déchiffrées restent en mémoire, jamais dans le stockage du navigateur.
- Sur un réseau HTTP, l'application cliente locale (`client.py`) active le **canal Kaman** : certificat de la CA Kaman vérifié dans le navigateur, échange ECDH P-256 signé, AES-256-GCM par sens, messages numérotés contre le rejeu. Recharger l'onglet ferme la session.
- Politique de sécurité du contenu stricte (scripts : seulement les nôtres), aucune ressource externe : polices et icônes sont servies par l'application.

## Démarrer

Prérequis : Node.js 20.19+, l'API (voir kaman-backend) et PostgreSQL.

```bash
npm install
npm run dev            # http://localhost:5173, relaie /api vers http://127.0.0.1:8000
```

Dans kaman-backend : `python -m kaman.dev` lance l'API avec la configuration hébergée et le jeu de démonstration (comptes `amina`, `joseph`, `paul`, `claire`, `sophie`, `daniel`, `esther`, `ines` ; mot de passe `demo-kaman-2026`, données fictives).

## Construire et déployer

```bash
npm run build          # vérification des types puis dist/
```

**Vercel** : importer ce dépôt (préréglage Vite). `vercel.json` relaie `/api/*` vers le projet de l'API et renvoie `index.html` pour les liens profonds ; il fixe aussi les en-têtes de sécurité. Remplacer `kaman-api.vercel.app` par l'adresse réelle de l'API si elle diffère, et déclarer l'adresse de l'interface dans `KAMAN_ORIGINES` côté API.

**Poste local, réseau HTTP** :

```bash
python3 client.py --serveur http://ADRESSE:8080    # puis http://localhost:5173
```

## Vérifier

```bash
npm run verifier                                    # types
python tests/parcours.py http://localhost:5173      # parcours de recette dans un vrai navigateur (Playwright)
python tests/parcours_structures.py http://localhost:5173   # ensuite : famille, droits, membrane, terminal, formulaire, affiliation
```

Le parcours remet la démonstration à zéro puis rejoue l'histoire d'Amina d'un rôle à l'autre : accord donné puis refermé, lecture limitée dans le temps, champ non prévu refusé par le serveur, signalement et réponse, validation à deux personnes, envoi anonymisé, attaques simulées, affichage mobile. Il passe en HTTPS comme à travers le canal Kaman.

## Organisation

```
src/
  api/       accès à l'API, cache des données, types
  crypto/    chiffrement des champs, canal Kaman
  shell/     coquille : barre de recherche, navigation, fenêtre « Nouvelle demande », assistant
  pages/     espaces usager, agent, superviseur, sécurité, et pages communes
  ui/        composants : boutons, champs, listes, dialogues, étoffe ndop
outils/      icones.mjs : police d'icônes réduite aux icônes utilisées
tests/       parcours.py : recette de bout en bout
```

## Licences tierces

Google Sans Flex et Roboto (SIL Open Font License), Material Symbols (Apache 2.0, voir `public/polices/`), bibliothèques npm sous leurs licences respectives.

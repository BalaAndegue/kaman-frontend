import { chiffrer, dechiffrer, maClePublique } from "./crypto.js";

const $ = (id) => document.getElementById(id);
let config, moi, onglet, minuteries = [];

// --- Outils ---

// Tout texte passe par des nœuds texte : aucune donnée n'est interprétée comme du HTML.
function h(balise, attributs = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(attributs)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...enfants.flat(Infinity).filter((x) => x != null && x !== false));
  return e;
}

async function api(methode, chemin, corps) {
  const r = await fetch("/api" + chemin, {
    method: methode, headers: corps ? { "Content-Type": "application/json" } : {},
    body: corps && JSON.stringify(corps),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && moi) { moi = null; afficher(); }
    throw new Error(json.erreur || "Le serveur n'a pas répondu correctement");
  }
  return json;
}

let effacerMessage;
function dire(texte, erreur = false) {
  const m = $("message");
  m.textContent = texte;
  m.className = erreur ? "erreur" : "";
  m.hidden = false;
  clearTimeout(effacerMessage);
  effacerMessage = setTimeout(() => { m.hidden = true; }, 7000);
}

// Enveloppe une action : bouton désactivé pendant l'appel, erreur affichée.
const agir = (f) => async (ev) => {
  ev.preventDefault();
  const b = ev.submitter || (ev.currentTarget.tagName === "BUTTON" ? ev.currentTarget : null);
  if (b) b.disabled = true;
  try { await f(ev); } catch (e) { dire(e.message, true); } finally { if (b) b.disabled = false; }
};

const quand = (s) => new Date(s * 1000).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
const jour = (s) => new Date(s * 1000).toLocaleDateString("fr-FR", { dateStyle: "long" });
const regleDe = (d) => config.regles[d.service];
const libelles = (regle, champs) => champs.map((c) => regle.champs[c].libelle).join(", ");
const bouton = (texte, f, classe = "") => h("button", { type: "button", class: classe, onclick: agir(f) }, texte);
const etat = (texte, classe) => h("span", { class: "etat " + classe }, texte);

function champSaisie(nom, def, attributs = {}) {
  const saisie = def.choix
    ? h("select", { name: nom, required: true }, h("option", { value: "" }, "Choisir…"), def.choix.map((c) => h("option", {}, c)))
    : h("input", { name: nom, required: true, maxlength: 200, autocomplete: "off", ...attributs });
  return h("label", {}, def.libelle, saisie);
}

async function lireDossier(d, finalite = "") {
  const r = await api("POST", `/dossiers/${d.id}/lecture`, { finalite, cle_publique: await maClePublique() });
  const valeurs = {};
  for (const [champ, v] of Object.entries(r.champs)) valeurs[champ] = await dechiffrer(d.id, champ, v);
  return { valeurs, secondes: r.secondes };
}

const fiche = (regle, valeurs) => h("dl", {}, Object.keys(regle.champs).map((c) => [
  h("dt", {}, regle.champs[c].libelle),
  c in valeurs ? h("dd", {}, valeurs[c]) : h("dd", { class: "masque" }, "masqué")]));

// --- Connexion ---

function pageConnexion() {
  const ident = h("input", { name: "identifiant", required: true, autocomplete: "username" });
  const passe = h("input", { name: "mot_de_passe", type: "password", required: true, autocomplete: "current-password" });
  const entrer = async () => {
    await api("POST", "/connexion", { identifiant: ident.value.trim(), mot_de_passe: passe.value });
    moi = await api("GET", "/moi"); onglet = null; afficher();
  };
  return h("div", { class: "accueil" },
    h("section", {},
      h("h1", {}, "Mes données restent les miennes"),
      h("p", { class: "chapeau" }, "Confiez à un service public ce dont il a besoin, rien de plus, et voyez qui l'a consulté."),
      h("ul", { class: "principes" },
        h("li", {}, "Vos informations sont chiffrées dans votre navigateur, avant l'envoi."),
        h("li", {}, "Chaque agent ne voit que les champs utiles à sa tâche."),
        h("li", {}, "Chaque accès, accordé ou refusé, apparaît dans votre journal."))),
    h("section", { class: "carte" },
      h("h2", {}, "Connexion"),
      h("form", { onsubmit: agir(entrer) },
        h("label", {}, "Identifiant", ident), h("label", {}, "Mot de passe", passe),
        h("div", { class: "actions" }, h("button", { class: "principal" }, "Se connecter"),
          bouton("Créer un compte usager", async () => {
            await api("POST", "/inscription", { identifiant: ident.value.trim(), mot_de_passe: passe.value });
            await entrer();
          }))),
      h("p", { class: "note" }, "Création de compte : identifiant en minuscules, mot de passe de 12 caractères au moins."),
      config.demo && h("p", { class: "note" }, "Démonstration : amina (usagère), paul et claire (agents), sophie (superviseure), daniel et esther (université). Données fictives.")));
}

// --- Usager ---

async function pageMesDemandes() {
  const dossiers = await api("GET", "/dossiers");
  return h("section", {}, h("h1", {}, "Mes demandes"),
    dossiers.length === 0 && h("p", {}, "Aucune demande pour l'instant. Déposez-en une dans « Nouvelle demande »."),
    dossiers.map((d) => {
      const regle = regleDe(d), zone = h("div");
      const ouvrir = async () => {
        const { valeurs } = await lireDossier(d);
        zone.replaceChildren(fiche(regle, valeurs), formulaireCorrection(d, regle, ouvrir));
      };
      const parConsentement = regle.base_juridique.type === "consentement";
      return h("article", { class: "carte" },
        h("h2", {}, regle.libelle), etat(d.statut, "neutre"),
        parConsentement && !d.consentement && etat("consentement retiré", "refuse"),
        h("p", { class: "note" }, `Déposée le ${jour(d.cree_le)}. Conservée jusqu'au ${jour(d.expire_le)}.`),
        zone,
        h("div", { class: "actions" }, bouton("Voir et corriger", ouvrir),
          parConsentement && d.consentement && bouton("Retirer mon consentement", async () => {
            await api("POST", `/dossiers/${d.id}/retrait-consentement`); await afficher();
            dire("Consentement retiré : les agents n'ont plus accès à ce dossier.");
          }),
          bouton("Effacer", async () => {
            if (!confirm("Effacer définitivement cette demande et ses clés ?")) return;
            await api("DELETE", `/dossiers/${d.id}`); await afficher();
            dire("Demande effacée, clés détruites.");
          }, "danger")));
    }));
}

function formulaireCorrection(d, regle, recharger) {
  const choix = h("select", { name: "champ" }, Object.entries(regle.champs).map(([c, f]) => h("option", { value: c }, f.libelle)));
  const place = h("div");
  const ajuster = () => place.replaceChildren(champSaisie("valeur", { ...regle.champs[choix.value], libelle: "Nouvelle valeur" }));
  choix.addEventListener("change", ajuster); ajuster();
  return h("details", {}, h("summary", {}, "Corriger une information"),
    h("form", { onsubmit: agir(async (ev) => {
      const f = new FormData(ev.target), champ = f.get("champ");
      await api("PUT", `/dossiers/${d.id}/champs/${champ}`, {
        valeur: await chiffrer(config.cle_coffre, d.id, champ, f.get("valeur").trim()), mot_de_passe: f.get("mot_de_passe") });
      await recharger(); dire("Correction enregistrée.");
    }) }, h("label", {}, "Information", choix), place,
      h("label", {}, "Votre mot de passe, pour confirmer", h("input", { name: "mot_de_passe", type: "password", required: true, autocomplete: "current-password" })),
      h("button", { class: "principal" }, "Enregistrer la correction")));
}

function pageNouvelleDemande() {
  const service = h("select", {}, Object.values(config.regles).map((r) => h("option", { value: r.service }, r.libelle)));
  const zone = h("div");
  const construire = () => {
    const r = config.regles[service.value], consent = r.base_juridique.type === "consentement";
    const finalites = Object.values(r.finalites);
    zone.replaceChildren(
      h("aside", { class: "notice" }, h("h2", {}, "Avant de remplir"),
        h("dl", {},
          h("dt", {}, "Responsable"), h("dd", {}, r.responsable),
          h("dt", {}, "Pourquoi"), h("dd", {}, finalites.map((f) => f.libelle).join(", ")),
          h("dt", {}, "Base juridique"), h("dd", {}, `${r.base_juridique.libelle} (${r.base_juridique.reference})`),
          h("dt", {}, "Qui peut voir"), h("dd", {}, finalites.map((f) => h("div", {},
            `${libelles(r, f.champs)} : agent affecté${f.exceptionnel ? ", après validation d'un superviseur" : ""}`))),
          h("dt", {}, "Durée"), h("dd", {}, `${r.conservation_jours} jours`),
          h("dt", {}, "Vos droits"), h("dd", {}, "Consulter, corriger, effacer, suivre les accès, saisir l'Autorité de protection des données."))),
      h("form", { class: "carte", onsubmit: agir(async (ev) => {
        const f = new FormData(ev.target), id = crypto.randomUUID(), champs = {};
        for (const [c, v] of f) if (c in r.champs || c === "religion") champs[c] = await chiffrer(config.cle_coffre, id, c, v.trim());
        await api("POST", "/dossiers", { id, service: r.service, regle_version: r.version, consentement: f.has("consentement"), champs });
        onglet = "demandes"; await afficher(); dire("Demande déposée. Le serveur n'a reçu que des valeurs chiffrées.");
      }) },
        Object.entries(r.champs).map(([c, def]) => champSaisie(c, def)),
        consent && h("label", { class: "case" }, h("input", { type: "checkbox", name: "consentement" }),
          "J'accepte ce traitement. Je pourrai retirer mon accord à tout moment."),
        h("div", { class: "actions" }, h("button", { class: "principal" }, "Chiffrer et déposer"),
          config.demo && bouton("Test : ajouter un champ « religion »", (ev) => {
            ev.currentTarget.parentElement.before(champSaisie("religion", { libelle: "Religion (champ non prévu)" }));
            ev.currentTarget.remove();
          }))));
  };
  service.addEventListener("change", construire); construire();
  return h("section", {}, h("h1", {}, "Nouvelle demande"), h("label", {}, "Service", service), zone);
}

// --- Journal ---

async function pageJournal() {
  const { integrite, entrees } = await api("GET", "/journal");
  const usager = moi.role === "usager";
  const autres = usager ? entrees.filter((e) => e.role !== "usager") : entrees;
  const refus = autres.filter((e) => e.decision === "refusé").length;
  return h("section", {},
    h("h1", {}, usager ? "Qui a vu mes données ?" : "Journal du service"),
    h("p", { class: integrite.integre ? "sceau" : "sceau rompu" }, integrite.integre
      ? `Journal intact : les ${integrite.entrees} lignes du registre sont scellées et vérifiées.`
      : `Journal altéré à partir de la ligne ${integrite.rupture}.`),
    h("p", { class: "chapeau" }, autres.length === 0 ? "Personne n'a consulté vos données."
      : `${autres.length} action${autres.length > 1 ? "s" : ""}${usager ? " par des agents" : ""}, dont ${refus} refusée${refus > 1 ? "s" : ""}.`),
    h("ol", { class: "journal" }, entrees.map((e) => {
      const r = config.regles[e.service], f = r?.finalites[e.finalite];
      return h("li", { class: e.decision === "refusé" ? "refuse" : "" },
        h("time", {}, quand(e.date)),
        h("div", {}, h("strong", {}, usager && e.role === "usager" ? "Vous" : e.acteur), " : ", e.action, f ? ` (${f.libelle.toLowerCase()})` : "",
          h("div", { class: "note" }, e.motif + (e.champs && r ? `. Champs : ${libelles(r, e.champs.split(", "))}` : ""),
            usager && r ? ` · ${r.responsable}` : "", !usager && e.pseudonyme ? ` · ${e.pseudonyme}` : "")),
        etat(e.decision, e.decision === "refusé" ? "refuse" : "ok"));
    })));
}

// --- Agent ---

async function pageDossiers() {
  const [dossiers, demandes] = await Promise.all([api("GET", "/dossiers"), api("GET", "/exceptions")]);
  const superviseur = moi.role === "superviseur";
  return h("section", {}, h("h1", {}, "Dossiers du service"),
    h("p", { class: "chapeau" }, superviseur ? "Vous validez les accès, vous ne lisez pas les dossiers."
      : "Les usagers apparaissent sous pseudonyme. Ouvrir un dossier laisse une trace que l'usager peut lire."),
    superviseur && h("div", { class: "actions" }, bouton("Purger les dossiers expirés", async () => {
      const { supprimes } = await api("POST", "/purge"); await afficher();
      dire(supprimes ? `${supprimes} dossier(s) purgé(s), clés détruites.` : "Aucun dossier expiré.");
    })),
    dossiers.length === 0 && h("p", {}, "Aucun dossier."),
    dossiers.map((d) => {
      const regle = regleDe(d), zone = h("div");
      return h("article", { class: "carte" },
        h("h2", { class: "pseudo" }, d.pseudonyme), etat(d.statut, "neutre"),
        d.affecte && etat("affecté à vous", "ok"), d.expire && etat("conservation dépassée", "refuse"),
        h("p", { class: "note" }, `Déposé le ${jour(d.cree_le)}`), zone,
        !superviseur && h("div", { class: "actions" }, Object.entries(regle.finalites).map(([nom, f]) =>
          f.exceptionnel ? boutonException(d, nom, f, regle, zone, demandes)
            : bouton(f.libelle, async () => {
              zone.replaceChildren();
              const { valeurs } = await lireDossier(d, nom);
              zone.replaceChildren(fiche(regle, valeurs), choixStatut(d, regle));
            }))));
    }));
}

function choixStatut(d, regle) {
  const s = h("select", {}, regle.statuts.map((x) => h("option", { selected: x === d.statut }, x)));
  return h("form", { class: "ligne", onsubmit: agir(async () => {
    await api("POST", `/dossiers/${d.id}/statut`, { statut: s.value }); await afficher(); dire("Statut mis à jour.");
  }) }, h("label", {}, "Statut", s), h("button", {}, "Mettre à jour"));
}

function boutonException(d, nom, f, regle, zone, demandes) {
  const derniere = demandes.find((x) => x.dossier_id === d.id && x.finalite === nom);
  if (derniere?.etat === "acceptée" && derniere.expire_le * 1000 > Date.now())
    return bouton(`${f.libelle} (accès ouvert)`, async () => {
      const { valeurs, secondes } = await lireDossier(d, nom);
      const reste = h("strong"), fin = Date.now() + secondes * 1000;
      zone.replaceChildren(h("p", { class: "compte" }, "Affichage effacé dans ", reste), fiche(regle, valeurs));
      const battre = () => {
        const s = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
        reste.textContent = `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
        if (s === 0) { clearInterval(m); afficher(); }
      };
      const m = setInterval(battre, 1000); minuteries.push(m); battre();
    }, "principal");
  if (derniere?.etat === "en attente") return h("button", { disabled: true }, `${f.libelle} : validation en attente`);
  return bouton(`${f.libelle} (exceptionnel)`, () => zone.replaceChildren(
    h("form", { onsubmit: agir(async (ev) => {
      await api("POST", "/exceptions", { dossier_id: d.id, finalite: nom, justification: new FormData(ev.target).get("justification").trim() });
      await afficher(); dire("Demande envoyée au superviseur.");
    }) }, h("label", {}, `Pourquoi avez-vous besoin de : ${libelles(regle, f.champs).toLowerCase()} ?`,
      h("input", { name: "justification", required: true, minlength: 10, maxlength: 300 })),
      h("p", { class: "note" }, "Cette justification sera lue par l'usager."),
      h("button", { class: "principal" }, "Demander l'accès"))));
}

// --- Superviseur ---

async function pageValidations() {
  const demandes = await api("GET", "/exceptions");
  return h("section", {}, h("h1", {}, "Accès exceptionnels"),
    demandes.length === 0 && h("p", {}, "Aucune demande."),
    demandes.map((x) => {
      const r = config.regles[x.service], f = r.finalites[x.finalite];
      const trancher = (accepter) => async () => {
        await api("POST", `/exceptions/${x.id}/decision`, { accepter }); await afficher();
        dire(accepter ? "Accès ouvert pour une durée limitée." : "Demande rejetée.");
      };
      return h("article", { class: "carte" }, h("h2", {}, `${x.agent} → `, h("span", { class: "pseudo" }, x.pseudonyme)),
        etat(x.etat, x.etat === "rejetée" ? "refuse" : x.etat === "acceptée" ? "ok" : "neutre"),
        h("p", {}, `« ${x.justification} »`),
        h("p", { class: "note" }, `${quand(x.demande_le)}. Champs demandés : ${libelles(r, f.champs)}`),
        x.etat === "en attente" && h("div", { class: "actions" },
          bouton(`Ouvrir l'accès ${Math.round(config.duree_exception / 60 * 10) / 10} min`, trancher(true), "principal"),
          bouton("Rejeter", trancher(false), "danger")));
    }));
}

// --- Attaques simulées ---

function pageAttaques() {
  const vol = h("div"), journal = h("div");
  return h("section", {}, h("h1", {}, "Attaques simulées"),
    h("article", { class: "carte" }, h("h2", {}, "1. Voler la base de données"),
      h("p", {}, "On copie le vrai fichier donnees.db et on y cherche une valeur que vous venez de saisir."),
      h("form", { class: "ligne", onsubmit: agir(async (ev) => {
        const mot = new FormData(ev.target).get("recherche").trim();
        const r = await api("POST", "/demo/vol-base", { recherche: mot });
        vol.replaceChildren(
          h("p", { class: r.occurrences ? "sceau rompu" : "sceau" },
            `« ${mot} » : ${r.occurrences} occurrence${r.occurrences > 1 ? "s" : ""} dans les ${r.octets.toLocaleString("fr-FR")} octets volés.`),
          h("div", { class: "tableau" }, h("table", {}, h("thead", {}, h("tr", {}, ["Usager", "Champ", "Valeur lue par le voleur"].map((t) => h("th", {}, t)))),
            h("tbody", {}, r.lignes.map((l) => h("tr", {}, h("td", { class: "pseudo" }, l.pseudonyme), h("td", {}, l.champ), h("td", { class: "pseudo" }, l.chiffre)))))),
          h("p", { class: "note" }, "Le voleur voit encore des métadonnées : pseudonymes, statuts, dates et noms des champs."));
      }) }, h("label", {}, "Valeur recherchée", h("input", { name: "recherche", required: true, autocomplete: "off" })),
        h("button", { class: "principal" }, "Voler et fouiller")), vol),
    h("article", { class: "carte" }, h("h2", {}, "2. Maquiller le journal"),
      h("p", {}, "Un administrateur malveillant transforme un refus en accès autorisé et efface le nom de l'agent. L'essai porte sur une copie."),
      bouton("Falsifier une ligne", async () => {
        const r = await api("POST", "/demo/falsifier-journal");
        journal.replaceChildren(
          h("p", {}, `Ligne ${r.original.id} modifiée : « ${r.original.acteur}, ${r.original.decision} » devient « Personne, autorisé ».`),
          h("p", { class: r.apres.integre ? "sceau" : "sceau rompu" }, r.apres.integre ? "Falsification non détectée."
            : `Falsification détectée : le sceau est rompu à la ligne ${r.apres.rupture}.`));
      }, "principal"), journal));
}

// --- Navigation ---

const PAGES = {
  usager: { demandes: ["Mes demandes", pageMesDemandes], nouvelle: ["Nouvelle demande", pageNouvelleDemande], journal: ["Qui a vu mes données ?", pageJournal] },
  agent: { dossiers: ["Dossiers", pageDossiers] },
  superviseur: { validations: ["Validations", pageValidations], dossiers: ["Dossiers", pageDossiers], journal: ["Journal", pageJournal] },
};

async function afficher() {
  minuteries.forEach(clearInterval); minuteries = [];
  $("message").hidden = true;
  const marque = h("span", { class: "marque" }, "Kaman");
  if (!moi) {
    $("entete").replaceChildren(marque);
    $("page").replaceChildren(pageConnexion());
    return;
  }
  const pages = { ...PAGES[moi.role], ...(config.demo && { attaques: ["Attaques simulées", pageAttaques] }) };
  if (!(onglet in pages)) onglet = Object.keys(pages)[0];
  const courant = onglet;
  $("entete").replaceChildren(marque,
    h("nav", {}, Object.entries(pages).map(([cle, [titre]]) => h("button", {
      type: "button", "aria-current": cle === onglet ? "page" : null, onclick: () => { onglet = cle; afficher(); } }, titre))),
    h("div", { class: "compteur" }, moi.nom || moi.identifiant, bouton("Quitter", async () => {
      await api("POST", "/deconnexion"); moi = null; afficher();
    })));
  try {
    const contenu = await pages[courant][1]();
    if (moi && onglet === courant) $("page").replaceChildren(contenu);
  } catch (e) { dire(e.message, true); }
}

try {
  config = await api("GET", "/config");
  moi = await api("GET", "/moi").catch(() => null);
  await afficher();
} catch (e) {
  $("page").replaceChildren(h("p", {}, "Impossible de joindre le serveur. Vérifiez qu'il est lancé, puis rechargez la page."));
}

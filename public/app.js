import { Canal } from "./canal.js";
import { apercu, chiffrer, dechiffrer, maClePublique } from "./crypto.js";
import { deB64, graine, tissu } from "./tissu.js";

const $ = (id) => document.getElementById(id);
let config, moi, onglet, canal, local, minuteries = [];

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
  let statut, json;
  if (canal) {
    ({ statut, corps: json } = await canal.appeler(methode, "/api" + chemin, corps));
  } else {
    const r = await fetch("/api" + chemin, {
      method: methode, headers: corps ? { "Content-Type": "application/json" } : {},
      body: corps && JSON.stringify(corps),
    });
    statut = r.status;
    json = await r.json().catch(() => ({}));
  }
  if (statut >= 400) {
    if (statut === 401 && moi) { moi = null; afficher(); }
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

const fiche = (regle, valeurs, id = "") => h("dl", { class: "fiche" }, Object.keys(regle.champs).map((c) => [
  h("dt", {}, regle.champs[c].libelle),
  c in valeurs ? h("dd", { class: "clair" }, valeurs[c])
    : h("dd", { class: "masque" }, tissu(graine(id + c), { cote: 26 }), h("span", {}, "masqué"))]));

// Étoffe qui se retisse à chaque frappe, à partir du vrai chiffré de la saisie.
function etoffeVivante(saisie, options) {
  const t = tissu(new Uint8Array(), options);
  let tour = 0;
  const suivre = async () => {
    const n = ++tour, o = saisie.value ? await apercu(saisie.value) : new Uint8Array();
    if (n === tour) { t.retisser(o); t.classList.toggle("vide", !o.length); }
  };
  saisie.addEventListener("input", suivre); saisie.addEventListener("change", suivre); suivre();
  return t;
}

// --- Connexion ---

function pageConnexion() {
  const ident = h("input", { name: "identifiant", required: true, autocomplete: "username" });
  const passe = h("input", { name: "mot_de_passe", type: "password", required: true, autocomplete: "current-password" });
  const entrer = async () => {
    await api("POST", "/connexion", { identifiant: ident.value.trim(), mot_de_passe: passe.value });
    moi = await api("GET", "/moi"); onglet = null; afficher();
  };
  const mot = h("input", { value: "Mes données", maxlength: 60, autocomplete: "off", spellcheck: "false" });
  return h("div", { class: "accueil" },
    h("section", { class: "vitrine" },
      h("h1", {}, "Mes données restent les miennes"),
      etoffeVivante(mot, { cote: 64, classe: "grande", titre: "Étoffe dessinée à partir du chiffré du mot saisi" }),
      h("label", { class: "essai" }, "Écrivez un mot. Au-dessus, ce qu'en reçoit le serveur.", mot)),
    h("section", { class: "entree" },
      h("h2", {}, "Connexion"),
      h("form", { onsubmit: agir(entrer) },
        h("label", {}, "Identifiant", ident), h("label", {}, "Mot de passe", passe),
        h("div", { class: "actions" }, h("button", { class: "principal" }, "Se connecter"),
          bouton("Créer un compte usager", async () => {
            await api("POST", "/inscription", { identifiant: ident.value.trim(), mot_de_passe: passe.value });
            await entrer();
          }))),
      h("p", { class: "note" }, "Création de compte : identifiant en minuscules, mot de passe de 12 caractères au moins."),
      config.demo && h("div", { class: "demo" }, h("h3", {}, "Démonstration, données fictives"),
        config.comptes_demo.map((c) => bouton(`${c.identifiant}`, async () => {
          ident.value = c.identifiant; passe.value = config.mot_de_passe_demo; await entrer();
        }, "compte " + c.role)),
        h("p", { class: "note" }, "amina, joseph : usagers. paul, claire, daniel : agents. sophie, esther : superviseures."))));
}

// --- Usager ---

// Données déchiffrées gardées en mémoire cinq minutes, pour ne pas remplir le journal de ses propres lectures.
let lues = new Map();
async function mesValeurs(d, frais = false) {
  const gardees = lues.get(d.id);
  if (!frais && gardees && Date.now() - gardees.t < 300000) return gardees.valeurs;
  const { valeurs } = await lireDossier(d);
  lues.set(d.id, { t: Date.now(), valeurs });
  return valeurs;
}

// Pour chaque information : sa valeur, et qui l'a vue.
function fichePersonnelle(d, regle, valeurs, entrees) {
  const lectures = entrees.filter((e) => e.dossier_id === d.id && !e.vous && e.action === "lecture" && e.decision === "autorisé");
  return h("dl", { class: "fiche perso" }, Object.keys(regle.champs).map((c) => {
    const vues = lectures.filter((e) => e.champs.split(", ").includes(c));
    const gens = [...new Set(vues.map((e) => e.acteur))];
    return [h("dt", {}, regle.champs[c].libelle), h("dd", { class: "clair" }, valeurs[c]),
      h("dd", { class: gens.length ? "vu" : "vu jamais" }, gens.length
        ? [h("strong", {}, `Vu par ${gens.join(", ")}`), `${vues.length} fois, dernière le ${jour(vues[0].date)}`]
        : "Jamais consulté")];
  }));
}

function blocAlerte(e) {
  const motif = h("select", {}, config.motifs_signalement.map((m) => h("option", {}, m)));
  const zone = h("div", { class: "ligne" }, bouton("Signaler cet accès", () => zone.replaceChildren(h("label", {}, "Pourquoi ?", motif),
    bouton("Envoyer au superviseur", async () => {
      await api("POST", "/signalements", { journal_id: e.id, motif: motif.value }); await afficher();
      dire("Signalement envoyé. La réponse s'affichera ici.");
    }, "principal"))));
  return h("article", { class: "alerte" }, h("div", {}, h("h2", {}, `${e.acteur} a tenté d'ouvrir votre dossier`),
    h("p", {}, `${quand(e.date)}. L'accès a été bloqué : ${e.motif.toLowerCase()}. Aucune donnée n'a été vue.`)), zone);
}

function telecharger(nom, contenu) {
  const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(contenu, null, 2)], { type: "application/json" })), download: nom });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function pageMesDemandes() {
  const [dossiers, { donnes }, { entrees }, signalements] = await Promise.all([
    api("GET", "/dossiers"), api("GET", "/partages"), api("GET", "/journal"), api("GET", "/signalements")]);
  const toutes = await Promise.all(dossiers.map((d) => mesValeurs(d)));
  const autres = entrees.filter((e) => !e.vous && e.action === "lecture");
  const refus = autres.filter((e) => e.decision === "refusé"), vues = autres.length - refus.length;
  const signales = new Set(signalements.map((x) => x.journal_id)), s = (n) => (n > 1 ? "s" : "");
  return h("section", {}, h("h1", {}, `Bonjour ${moi.identifiant}`),
    h("p", { class: "bilan" }, dossiers.length === 0 ? "Vous n'avez confié aucune donnée." : [
      `${dossiers.length} dossier${s(dossiers.length)} confié${s(dossiers.length)}. `,
      vues ? `Vos données ont été lues ${vues} fois.` : "Personne n'a lu vos données.",
      refus.length ? h("span", { class: "rouge" }, ` ${refus.length} tentative${s(refus.length)} bloquée${s(refus.length)}.`) : ""]),
    entrees.length > 0 && bandeJournal(entrees),
    h("div", { class: "actions" }, bouton("Déposer une demande", () => { onglet = "nouvelle"; return afficher(); }, "principal"),
      dossiers.length > 0 && bouton("Télécharger mes données", () => telecharger("mes-donnees-kaman.json", {
        exporte_le: new Date().toISOString(), identifiant: moi.identifiant,
        dossiers: dossiers.map((d, i) => ({ service: regleDe(d).libelle, statut: d.statut, depose_le: new Date(d.cree_le * 1000).toISOString(), donnees: toutes[i] })),
        acces: entrees.map((e) => ({ date: new Date(e.date * 1000).toISOString(), par: e.acteur, action: e.action, decision: e.decision, champs: e.champs, motif: e.motif })) }))),
    refus.filter((e) => e.role !== "usager" && !signales.has(e.id)).slice(0, 3).map(blocAlerte),
    signalements.map((x) => h("p", { class: "partage" }, h("span", {}, `Signalement du ${jour(x.cree_le)} (${x.acteur}) : `,
      h("strong", {}, x.reponse || "en attente de réponse")))),
    dossiers.map((d, i) => {
      const regle = regleDe(d), zone = h("div");
      const montrerFiche = (valeurs) => zone.replaceChildren(fichePersonnelle(d, regle, valeurs, entrees),
        formulaireCorrection(d, regle, Object.keys(regle.champs), async () => montrerFiche(await mesValeurs(d, true))), formulairePartage(d, regle));
      montrerFiche(toutes[i]);
      const parConsentement = regle.base_juridique.type === "consentement";
      return h("article", { class: "carte" },
        h("h2", {}, regle.libelle), etat(d.statut, "neutre"),
        parConsentement && !d.consentement && etat("consentement retiré", "refuse"),
        h("p", { class: "note" }, `Déposée le ${jour(d.cree_le)}. Conservée jusqu'au ${jour(d.expire_le)}.`),
        zone,
        donnes.filter((p) => p.dossier_id === d.id).map((p) => h("p", { class: "partage" },
          h("span", {}, "Partagé avec ", h("strong", {}, p.beneficiaire), ` : ${libelles(regle, p.champs)} (${p.modifier ? "lecture et correction" : "lecture"}), jusqu'au ${jour(p.expire_le)}`),
          bouton("Retirer", async () => { await api("DELETE", `/partages/${p.id}`); await afficher(); dire(`${p.beneficiaire} n'a plus accès.`); }))),
        h("div", { class: "actions" },
          parConsentement && d.consentement && bouton("Retirer mon consentement", async () => {
            await api("POST", `/dossiers/${d.id}/retrait-consentement`); await afficher();
            dire("Consentement retiré : les agents n'ont plus accès à ce dossier.");
          }),
          bouton("Effacer", async () => {
            if (!confirm("Effacer définitivement cette demande et ses clés ?")) return;
            await api("DELETE", `/dossiers/${d.id}`); lues.delete(d.id); await afficher();
            dire("Demande effacée, clés détruites.");
          }, "danger")));
    }));
}

async function pageSignalements() {
  const liste = await api("GET", "/signalements");
  return h("section", {}, h("h1", {}, "Signalements des usagers"),
    h("p", { class: "chapeau" }, liste.length ? "L'usager lit votre réponse sur son tableau de bord." : "Aucun signalement."),
    liste.map((x) => {
      const choix = h("select", {}, config.reponses_signalement.map((t) => h("option", {}, t)));
      return h("article", { class: "carte" }, h("h2", { class: "pseudo" }, x.pseudonyme), etat(x.reponse ? "traité" : "à traiter", x.reponse ? "ok" : "refuse"),
        h("p", {}, `« ${x.motif} »`), h("p", { class: "note" }, `Accès contesté : ${x.acteur}, ${x.action}, ${x.decision}, le ${quand(x.date)}`),
        x.reponse ? h("p", {}, h("strong", {}, x.reponse)) : h("form", { class: "ligne", onsubmit: agir(async () => {
          await api("POST", `/signalements/${x.id}/reponse`, { reponse: choix.value }); await afficher(); dire("Réponse transmise à l'usager.");
        }) }, h("label", {}, "Votre réponse", choix), h("button", { class: "principal" }, "Répondre")));
    }));
}

function formulairePartage(d, regle) {
  return h("details", {}, h("summary", {}, "Partager avec un autre usager"),
    h("form", { onsubmit: agir(async (ev) => {
      const f = new FormData(ev.target), identifiant = f.get("identifiant").trim();
      await api("POST", `/dossiers/${d.id}/partages`, { identifiant, champs: f.getAll("champs"), modifier: f.has("modifier"), jours: Number(f.get("jours")) });
      await afficher(); dire(`Partage ouvert à ${identifiant}. Vous pouvez le retirer à tout moment.`);
    }) }, h("label", {}, "Identifiant de l'usager", h("input", { name: "identifiant", required: true, autocomplete: "off" })),
      h("fieldset", {}, h("legend", {}, "Informations ouvertes"), Object.entries(regle.champs).map(([c, f]) =>
        h("label", { class: "case" }, h("input", { type: "checkbox", name: "champs", value: c }), f.libelle))),
      h("label", { class: "case" }, h("input", { type: "checkbox", name: "modifier" }), "Autoriser aussi la correction"),
      h("label", {}, `Durée en jours (${regle.partage_max_jours} au plus)`, h("input", { name: "jours", type: "number", min: 1, max: regle.partage_max_jours, value: 7, required: true })),
      h("button", { class: "principal" }, "Ouvrir le partage")));
}

async function pageRecus() {
  const { recus } = await api("GET", "/partages");
  return h("section", {}, h("h1", {}, "Partagés avec moi"),
    recus.length === 0 && h("p", {}, "Personne ne partage de données avec vous pour l'instant."),
    recus.map((p) => {
      const regle = regleDe(p), d = { id: p.dossier_id }, zone = h("div");
      const ouvrir = async () => {
        const { valeurs } = await lireDossier(d);
        zone.replaceChildren(fiche(regle, valeurs, d.id), p.modifier ? formulaireCorrection(d, regle, p.champs, ouvrir) : "");
      };
      return h("article", { class: "carte" }, h("h2", {}, `Dossier de ${p.proprietaire}`),
        h("p", { class: "note" }, `${regle.libelle}. Accès jusqu'au ${jour(p.expire_le)}. ${p.proprietaire} voit chacune de vos consultations.`),
        zone, h("div", { class: "actions" }, bouton("Consulter", ouvrir)));
    }));
}

function formulaireCorrection(d, regle, champs, recharger) {
  const choix = h("select", { name: "champ" }, champs.map((c) => h("option", { value: c }, regle.champs[c].libelle)));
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

const rangee = (etiquette) => h("div", { class: "rangee" }, etiquette,
  etoffeVivante(etiquette.querySelector("input, select"), { cote: 24, classe: "recu" }));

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
          h("dt", {}, "Sous-traitant"), h("dd", {}, `${r.sous_traitance.destinataire} : des effectifs anonymisés seulement (${r.sous_traitance.finalite.toLowerCase()}).`),
          h("dt", {}, "Durée"), h("dd", {}, `${r.conservation_jours} jours`),
          h("dt", {}, "Vos droits"), h("dd", {}, "Consulter, corriger, partager, effacer, suivre les accès, saisir l'Autorité de protection des données."))),
      h("form", { class: "carte metier", onsubmit: agir(async (ev) => {
        ev.target.classList.add("part");
        try { await deposer(ev.target); } catch (e) { ev.target.classList.remove("part"); throw e; }
      }) },
        h("div", { class: "entetes" }, h("span", {}, "Vous écrivez"), h("span", {}, "Le serveur reçoit")),
        Object.entries(r.champs).map(([c, def]) => rangee(champSaisie(c, def))),
        consent && h("label", { class: "case" }, h("input", { type: "checkbox", name: "consentement" }),
          "J'accepte ce traitement. Je pourrai retirer mon accord à tout moment."),
        h("div", { class: "actions" }, h("button", { class: "principal" }, "Chiffrer et déposer"),
          config.demo && bouton("Test : ajouter un champ « religion »", (ev) => {
            ev.currentTarget.parentElement.before(rangee(champSaisie("religion", { libelle: "Religion (champ non prévu)" })));
            ev.currentTarget.remove();
          }))));
    async function deposer(formulaire) {
        const f = new FormData(formulaire), id = crypto.randomUUID(), champs = {};
        for (const [c, v] of f) if (c in r.champs || c === "religion") champs[c] = await chiffrer(config.cle_coffre, id, c, v.trim());
        const tissage = new Promise((ok) => setTimeout(ok, 900)); // le temps de voir le clair s'effacer
        await api("POST", "/dossiers", { id, service: r.service, regle_version: r.version, consentement: f.has("consentement"), champs });
        await tissage;
        onglet = "demandes"; await afficher(); dire("Demande déposée. Le serveur n'a reçu que des valeurs chiffrées.");
    }
  };
  service.addEventListener("change", construire); construire();
  return h("section", {}, h("h1", {}, "Nouvelle demande"), h("label", {}, "Service", service), zone);
}

// --- Journal ---

// Le journal vu comme une bande tissée : un carreau par ligne, du plus ancien au plus récent.
function bandeJournal(entrees) {
  const l = entrees.slice(0, 48).reverse();
  const octets = Uint8Array.from(l, (e) => graine(`${e.id}${e.acteur}${e.action}`, 1)[0]);
  const refus = l.filter((e) => e.decision === "refusé").length;
  return tissu(octets, { cote: 64, classe: "bande-journal", etats: l.map((e) => (e.decision === "refusé" ? "refuse" : null)),
    titre: `${l.length} dernières lignes du journal, dont ${refus} refusées, en rouge` });
}

async function pageJournal() {
  const { integrite, entrees } = await api("GET", "/journal");
  const usager = moi.role === "usager";
  const autres = usager ? entrees.filter((e) => !e.vous) : entrees;
  const refus = autres.filter((e) => e.decision === "refusé").length;
  return h("section", {},
    h("h1", {}, usager ? "Qui a vu mes données ?" : "Journal du service"),
    entrees.length > 0 && bandeJournal(entrees),
    h("p", { class: integrite.integre ? "sceau" : "sceau rompu" }, integrite.integre
      ? `Journal intact : les ${integrite.entrees} lignes du registre sont scellées et vérifiées.`
      : `Journal altéré à partir de la ligne ${integrite.rupture}.`),
    h("p", { class: "chapeau" }, autres.length === 0 ? "Personne n'a consulté vos données."
      : `${autres.length} action${autres.length > 1 ? "s" : ""}${usager ? " par d'autres que vous" : ""}, dont ${refus} refusée${refus > 1 ? "s" : ""}.`),
    blocAnalyse(usager),
    h("ol", { class: "journal" }, entrees.map((e) => {
      const r = config.regles[e.service], f = r?.finalites[e.finalite];
      return h("li", { class: e.decision === "refusé" ? "refuse" : "" },
        h("time", {}, quand(e.date)),
        h("div", {}, h("strong", {}, e.vous ? "Vous" : e.acteur), " : ", e.action, f ? ` (${f.libelle.toLowerCase()})` : "",
          h("div", { class: "note" }, e.motif + (e.champs && r ? `. Champs : ${libelles(r, e.champs.split(", "))}` : ""),
            usager && r ? ` · ${r.responsable}` : "", !usager && e.pseudonyme ? ` · ${e.pseudonyme}` : "")),
        etat(e.decision, e.decision === "refusé" ? "refuse" : "ok"));
    })));
}

function blocAnalyse(usager) {
  const zone = h("div");
  return h("div", { class: "ia" }, bouton(usager ? "Expliquer en clair" : "Analyser avec l'agent IA", async () => {
    zone.replaceChildren(h("p", { class: "note" }, "L'agent IA lit le journal…"));
    try {
      const r = await api("POST", "/ia/journal");
      zone.replaceChildren(h("p", {}, r.texte),
        r.signaux.length ? h("ul", {}, r.signaux.map((x) => h("li", {}, etat(x.niveau, x.niveau === "élevé" ? "refuse" : "neutre"), `${x.acteur} : ${x.constat}`))) : "", signatureIA(r));
    } catch (e) { zone.replaceChildren(); throw e; }
  }), zone);
}

const signatureIA = (r) => h("p", { class: "note" }, r.redacteur === "modèle local"
  ? "Texte rédigé par l'agent IA sur ce serveur, à relire. Aucune donnée envoyée à l'extérieur."
  : "Texte produit par des règles simples, sans modèle d'IA.");

// --- Agent ---

async function pageDossiers() {
  const [dossiers, demandes] = await Promise.all([api("GET", "/dossiers"), api("GET", "/exceptions")]);
  const superviseur = moi.role === "superviseur";
  return h("section", {}, h("h1", {}, superviseur ? "Dossiers du service" : "Mes dossiers"),
    h("p", { class: "chapeau" }, superviseur ? "Vous validez les accès, vous ne lisez pas les dossiers."
      : "Les usagers apparaissent sous pseudonyme. Ouvrir un dossier laisse une trace que l'usager peut lire."),
    superviseur && h("div", { class: "actions" }, bouton("Purger les dossiers expirés", async () => {
      const { supprimes } = await api("POST", "/purge"); await afficher();
      dire(supprimes ? `${supprimes} dossier(s) purgé(s), clés détruites.` : "Aucun dossier expiré.");
    })),
    dossiers.length === 0 && h("p", {}, "Aucun dossier."),
    parPage(dossiers, (d) => {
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
              zone.replaceChildren(fiche(regle, valeurs, d.id), choixStatut(d, regle));
            }))));
    }));
}

// Les dix premiers, le reste sur demande.
function parPage(liste, rendre) {
  const suite = h("div");
  if (liste.length > 10) suite.append(bouton(`Afficher les ${liste.length - 10} autres`, () => suite.replaceChildren(...liste.slice(10).map(rendre))));
  return [liste.slice(0, 10).map(rendre), suite];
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
      zone.replaceChildren(h("p", { class: "compte" }, "Affichage effacé dans ", reste), fiche(regle, valeurs, d.id));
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
      const r = await api("POST", "/exceptions", { dossier_id: d.id, finalite: nom, justification: new FormData(ev.target).get("justification").trim() });
      await afficher(); dire(r.masques ? `Demande envoyée. L'agent IA a masqué des données personnelles : « ${r.justification} »` : "Demande envoyée au superviseur.");
    }) }, h("label", {}, `Pourquoi avez-vous besoin de : ${libelles(regle, f.champs).toLowerCase()} ?`,
      h("input", { name: "justification", required: true, minlength: 10, maxlength: 300 })),
      h("p", { class: "note" }, "L'usager lira cette justification. L'agent IA y masque d'abord les noms et les numéros."),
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

// Un même motif répété : un carreau pour cinq personnes.
const barre = (nom, n) => tissu(graine(nom, 1).map((o) => o & 15), { cote: 15, classe: "barre", etats: Array(n).fill(null) });

async function pageSousTraitant() {
  const { lot, protection } = await api("GET", "/sous-traitance"), regle = config.regles[lot.service], zone = h("div");
  return h("section", {}, h("h1", {}, "Données au sous-traitant"),
    h("p", { class: "chapeau" }, `${regle.sous_traitance.destinataire}. Il reçoit ces effectifs, jamais un dossier, un nom ou un pseudonyme.`),
    Object.entries(lot.tableaux).map(([nom, t]) => h("article", { class: "carte" }, h("h2", {}, nom),
      h("table", {}, h("tbody", {}, Object.entries(t.effectifs).map(([c, n]) => h("tr", {}, h("td", { class: "categorie" }, c), h("td", {}, barre(c, n / lot.arrondi)), h("td", { class: "nombre" }, n))))),
      t.categories_retirees && h("p", { class: "note" }, `Catégorie de moins de ${lot.seuil} personnes retirée.`))),
    h("p", { class: "note" }, `Un motif représente ${lot.arrondi} personnes. Effectifs arrondis au multiple de ${lot.arrondi} inférieur.`),
    protection ? h("div", { class: "actions" }, bouton("Envoyer au sous-traitant", async () => {
      const r = await api("POST", "/sous-traitance");
      zone.replaceChildren(h("p", { class: "sceau" }, `Reçu par le sous-traitant. Transit : ${r.protection}.`),
        r.trame ? h("p", { class: "trame" }, JSON.stringify(r.trame)) : "");
    }, "principal")) : h("p", {}, "Aucun serveur sous-traitant n'est configuré."), zone);
}

// --- Agent IA ---

function pageIA() {
  const tache = (titre, aide, saisies, action, appeler, rendre) => {
    const zone = h("div");
    return h("article", { class: "carte" }, h("h2", {}, titre), h("p", {}, aide), h("form", { onsubmit: agir(async (ev) => {
      const f = new FormData(ev.target);
      zone.replaceChildren(h("p", { class: "note" }, "L'agent IA travaille…"));
      try { const r = await appeler(f); zone.replaceChildren(...rendre(r), signatureIA(r)); } catch (e) { zone.replaceChildren(); throw e; }
    }) }, saisies, h("button", { class: "principal" }, action)), zone);
  };
  const texte = (nom, libelle, valeur) => h("label", {}, libelle, h("textarea", { name: nom, rows: 3, required: true, maxlength: 2000 }, valeur));
  return h("section", {}, h("h1", {}, "Agent IA"),
    h("p", { class: "chapeau" }, config.ia ? "Modèle local actif : rien ne sort de ce serveur." : "Modèle local arrêté : des règles simples prennent le relais."),
    h("p", { class: "note" }, "Il propose et rédige. Il n'ouvre aucun dossier et ne décide d'aucun accès. Chaque intervention est inscrite au journal."),
    moi.role === "superviseur" && tache("Interroger la base", "Il répond à partir d'effectifs anonymisés, jamais des dossiers.",
      texte("texte", "Votre question", "Fais un rapport général sur l'activité du service."), "Rédiger le rapport",
      (f) => api("POST", "/ia/rapport", { texte: f.get("texte") }),
      (r) => [h("p", { class: "rapport" }, r.texte), h("details", {}, h("summary", {}, `Données utilisées : ${r.outils.join(", ")}`), h("pre", {}, JSON.stringify(r.donnees, null, 2)))]),
    tache("Pseudonymiser un texte", "Noms, numéros, dates et lieux sont remplacés avant de transmettre un courrier. Relisez toujours le résultat.",
      texte("texte", "Texte d'origine", config.demo ? "Bonjour, je suis Amina Exemple, née le 02/03/1999, j'habite à Bastos. Joignez-moi au 699 11 22 33." : ""), "Pseudonymiser",
      (f) => api("POST", "/ia/pseudonymiser", { texte: f.get("texte") }), (r) => [h("p", { class: "rapport" }, r.texte)]),
    moi.role === "superviseur" && tache("Contrôler un formulaire", "Avant d'ouvrir un service, il signale les champs dont la finalité peut se passer.",
      [h("label", {}, "Finalité", h("input", { name: "finalite", required: true, minlength: 5, value: "Prendre rendez-vous à la mairie" })),
        h("label", {}, "Champs demandés, séparés par des virgules", h("input", { name: "champs", required: true, value: "Nom, Téléphone, Motif, Religion, Revenu mensuel" }))], "Contrôler",
      (f) => api("POST", "/ia/audit", { finalite: f.get("finalite"), champs: f.get("champs").split(",") }),
      (r) => [h("table", {}, h("tbody", {}, r.avis.map((a) => h("tr", {}, h("td", {}, a.champ),
        h("td", {}, etat(a.verdict, { "nécessaire": "ok", "à retirer": "refuse" }[a.verdict] || "neutre")), h("td", {}, a.raison)))))]));
}

// --- Attaques simulées ---

function bandeRompue({ rupture, entrees }) {
  const de = Math.max(1, (rupture || entrees) - 9), n = Math.min(18, entrees - de + 1);
  const rangs = Array.from({ length: Math.max(n, 1) }, (_, i) => de + i);
  return tissu(Uint8Array.from(rangs, (i) => graine("ligne" + i, 1)[0]), { cote: 48, classe: "bande-journal",
    etats: rangs.map((i) => (i === rupture ? "refuse" : rupture && i > rupture ? "rompu" : null)),
    titre: `Chaîne du journal rompue à la ligne ${rupture}` });
}

function pageAttaques() {
  const vol = h("div"), journal = h("div"), reseau = h("div"), dossier = h("div");
  return h("section", {}, h("h1", {}, "Attaques simulées"),
    h("article", { class: "carte" }, h("h2", {}, "Voler la base de données"),
      h("p", {}, "On copie le vrai fichier donnees.db et on y cherche une valeur que vous venez de saisir."),
      h("form", { class: "ligne", onsubmit: agir(async (ev) => {
        const mot = new FormData(ev.target).get("recherche").trim();
        const r = await api("POST", "/demo/vol-base", { recherche: mot });
        vol.replaceChildren(
          h("p", { class: r.occurrences ? "sceau rompu" : "sceau" },
            `« ${mot} » : ${r.occurrences} occurrence${r.occurrences > 1 ? "s" : ""} dans les ${r.octets.toLocaleString("fr-FR")} octets volés.`),
          h("div", { class: "tableau" }, h("table", {}, h("thead", {}, h("tr", {}, ["Usager", "Champ", "Valeur lue par le voleur"].map((t) => h("th", {}, t)))),
            h("tbody", {}, r.lignes.map((l) => h("tr", {}, h("td", { class: "pseudo" }, l.pseudonyme), h("td", {}, l.champ), h("td", { class: "pseudo" }, tissu(deB64(l.chiffre), { cote: 22, classe: "vole" }), l.chiffre)))))),
          h("p", { class: "note" }, "Le voleur voit encore des métadonnées : pseudonymes, statuts, dates et noms des champs."));
      }) }, h("label", {}, "Valeur recherchée", h("input", { name: "recherche", required: true, autocomplete: "off" })),
        h("button", { class: "principal" }, "Voler et fouiller")), vol),
    h("article", { class: "carte" }, h("h2", {}, "Maquiller le journal"),
      h("p", {}, "Un administrateur malveillant transforme un refus en accès autorisé et efface le nom de l'agent. L'essai porte sur une copie."),
      bouton("Falsifier une ligne", async () => {
        const r = await api("POST", "/demo/falsifier-journal");
        journal.replaceChildren(
          bandeRompue(r.apres),
          h("p", {}, `Ligne ${r.original.id} modifiée : « ${r.original.acteur}, ${r.original.decision} » devient « Personne, autorisé ».`),
          h("p", { class: r.apres.integre ? "sceau" : "sceau rompu" }, r.apres.integre ? "Falsification non détectée."
            : `Falsification détectée : le sceau est rompu à la ligne ${r.apres.rupture}.`));
      }, "principal"), journal),
    moi.role === "agent" && h("article", { class: "carte" }, h("h2", {}, "Ouvrir le dossier d'un collègue"),
      h("p", {}, "Votre liste ne montre que vos dossiers. Ici, on suppose que vous avez obtenu l'identifiant d'un autre."),
      bouton("Tenter l'accès", async () => {
        const d = await api("POST", "/demo/dossier-d-un-autre");
        try { await lireDossier(d, "traiter_demande"); dossier.replaceChildren(h("p", { class: "sceau rompu" }, "Accès obtenu.")); }
        catch (e) { dossier.replaceChildren(h("p", { class: "sceau" }, `Refusé : ${e.message}. `, h("span", { class: "pseudo" }, d.pseudonyme), " verra cette tentative dans son journal.")); }
      }, "principal"), dossier),
    h("article", { class: "carte" }, h("h2", {}, "Écouter le réseau"),
      canal ? [h("p", {}, `La liaison avec ${local.serveur} est en HTTP, sans TLS. Voici ce qu'un espion capte.`),
        bouton("Montrer le dernier échange", async () => {
          await api("GET", "/moi");
          const t = canal.trames[0];
          reseau.replaceChildren(h("p", {}, "Demande réelle : ", h("strong", {}, t.chemin)), tissu(deB64(JSON.parse(t.envoye).d), { cote: 36, classe: "capte", titre: "Le message capté, dessiné" }), h("p", { class: "trame" }, t.envoye), h("p", { class: "trame" }, t.recu),
            h("p", { class: "note" }, "Certificat de la CA vérifié, clés ECDH éphémères, AES-256-GCM. L'espion voit encore l'adresse du serveur, la taille et l'heure."));
        }, "principal"), reseau] : h("p", {}, "La liaison est en HTTPS : TLS chiffre déjà tout. Pour voir le canal Kaman, lancez le serveur avec --http et l'application cliente.")));
}

// --- Navigation ---

const PAGES = {
  usager: { demandes: ["Mon tableau de bord", pageMesDemandes], nouvelle: ["Nouvelle demande", pageNouvelleDemande], recus: ["Partagés avec moi", pageRecus], journal: ["Qui a vu mes données ?", pageJournal] },
  agent: { dossiers: ["Dossiers", pageDossiers], ia: ["Agent IA", pageIA] },
  superviseur: { validations: ["Validations", pageValidations], signalements: ["Signalements", pageSignalements], dossiers: ["Dossiers", pageDossiers], journal: ["Journal", pageJournal], ia: ["Agent IA", pageIA], soustraitant: ["Sous-traitant", pageSousTraitant] },
};

// Fondu entre deux pages, quand le navigateur le permet.
let affiche;
async function montrer(contenu, change) {
  const poser = () => $("page").replaceChildren(contenu);
  if (!change || !document.startViewTransition || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return poser();
  await document.startViewTransition(poser).updateCallbackDone;
}

async function afficher() {
  minuteries.forEach(clearInterval); minuteries = [];
  $("message").hidden = true;
  const marque = h("span", { class: "marque" }, "Kaman");
  document.body.classList.toggle("dehors", !moi);
  if (!moi) lues = new Map(); // rien ne reste en mémoire après la déconnexion
  if (!moi) {
    affiche = null;
    $("entete").replaceChildren(marque);
    $("page").replaceChildren(pageConnexion());
    return;
  }
  const pages = { ...PAGES[moi.role], ...(config.demo && { attaques: ["Attaques simulées", pageAttaques] }) };
  if (!(onglet in pages)) onglet = Object.keys(pages)[0];
  const courant = onglet;
  $("entete").replaceChildren(marque, h("span", { class: "liaison" }, canal ? "Canal Kaman" : "HTTPS"),
    h("nav", {}, Object.entries(pages).map(([cle, [titre]]) => h("button", {
      type: "button", "aria-current": cle === onglet ? "page" : null, onclick: () => { onglet = cle; afficher(); } }, titre))),
    h("div", { class: "compteur" }, moi.nom || moi.identifiant, bouton("Quitter", async () => {
      await api("POST", "/deconnexion"); moi = null; afficher();
    })));
  try {
    const contenu = await pages[courant][1]();
    if (onglet === courant && moi) await montrer(contenu, courant !== affiche);
    affiche = courant;
  } catch (e) { dire(e.message, true); }
}

try {
  // local.json n'existe que dans l'application cliente ; servie par le backend, la page est déjà en HTTPS.
  local = await fetch("/local.json").then((r) => (r.ok ? r.json() : null));
  if (local?.canal) canal = new Canal(local);
  config = await api("GET", "/config");
  moi = await api("GET", "/moi").catch(() => null);
  await afficher();
} catch (e) {
  $("page").replaceChildren(h("h1", {}, "Connexion impossible"), h("p", {}, e.message), h("p", {}, "Vérifiez que le serveur est lancé, puis rechargez la page."));
}

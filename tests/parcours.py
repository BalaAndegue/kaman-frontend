"""Parcours de recette, dans un vrai navigateur, sur une instance de démonstration.

    python tests/parcours.py http://localhost:5173 [--captures dossier/]

Remet la démonstration à zéro (compte sécurité), puis rejoue l'histoire d'Amina d'un rôle à l'autre.
Échoue au premier écart. Prérequis : pip install playwright (navigateur Chrome installé).
"""
import argparse
import asyncio
import re
from pathlib import Path

from playwright.async_api import async_playwright, expect

MDP = "demo-kaman-2026"
NOMS = {"ines": "Inès"}


async def main(base: str, captures: Path | None):
    erreurs = []
    async with async_playwright() as p:
        nav = await p.chromium.launch(channel="chrome")

        async def ouvrir(identifiant: str, largeur=1440, hauteur=900):
            ctx = await nav.new_context(viewport={"width": largeur, "height": hauteur}, locale="fr-FR")
            page = await ctx.new_page()
            page.on("pageerror", lambda e: erreurs.append(f"{identifiant}: {e}"))
            page.on("console", lambda m: m.type == "error" and erreurs.append(f"{identifiant}: {m.text}"))
            await page.goto(base)
            await page.get_by_role("button", name=re.compile(rf"^{NOMS.get(identifiant, identifiant.capitalize())} ·", re.I)).click()
            await expect(page.locator("#contenu")).to_be_visible(timeout=15000)
            return ctx, page

        async def photo(page, nom):
            if captures:
                await page.screenshot(path=str(captures / f"{nom}.png"))

        etape = lambda t: print(f"· {t}", flush=True)

        async def aller(page, chemin):
            """Navigation interne, sans recharger (en mode canal, la session vit dans le canal de l'onglet)."""
            await page.evaluate("c => { history.pushState({}, '', c); dispatchEvent(new PopStateEvent('popstate')); }", chemin)
            await page.wait_for_timeout(400)

        # 0. Remise à zéro par la sécurité, depuis l'interface (fonctionne aussi à travers le canal Kaman)
        ctx, ines = await ouvrir("ines")
        await aller(ines, "/transparence")
        await ines.get_by_role("button", name="Réinitialiser").click()
        await ines.get_by_role("dialog").get_by_role("button", name="Réinitialiser").click()
        await expect(ines.get_by_text("Connexion", exact=True)).to_be_visible(timeout=60000)
        await ctx.close()
        etape("démonstration remise à zéro")

        # 1. Amina : tableau de bord, accord à Daniel, signalement
        ctx_a, amina = await ouvrir("amina")
        await expect(amina.get_by_text("Bonjour Amina")).to_be_visible()
        await expect(amina.get_by_text("Claire (agente) a tenté d'ouvrir votre dossier")).to_be_visible()
        await expect(amina.get_by_text("Acte de naissance · Yaoundé III").first).to_be_visible(timeout=15000)
        await photo(amina, "01-amina-accueil")
        await amina.get_by_role("radio", name="15 min").click()
        await amina.get_by_role("button", name="Accepter").first.click()
        await expect(amina.get_by_text(re.compile("Accès ouvert 15 min"))).to_be_visible()
        etape("Amina accorde 15 minutes à Daniel")
        await amina.get_by_role("button", name="Signaler cet accès").first.click()
        await amina.get_by_role("radio", name="Je ne connais pas cette personne").check()
        await amina.get_by_role("dialog").get_by_role("button", name="Signaler").click()
        await expect(amina.get_by_text(re.compile("Signalement transmis"))).to_be_visible()
        etape("Amina signale la tentative de Claire")

        # 2. Daniel lit le nom, compte à rebours
        ctx_d, daniel = await ouvrir("daniel")
        await daniel.get_by_role("tab", name=re.compile("Accès demandés")).click()
        await daniel.get_by_text("accès ouvert").first.click()
        await daniel.get_by_role("button", name="Ouvrir (accès accordé)").click()
        await expect(daniel.get_by_text("Amina Exemple")).to_be_visible()
        await expect(daniel.get_by_text(re.compile("Se referme dans"))).to_be_visible()
        await photo(daniel, "02-daniel-acces-accorde")
        etape("Daniel lit le nom, pendant la durée accordée seulement")

        # 3. Amina referme l'accès
        await aller(amina, "/demandes")
        await amina.get_by_role("tab", name=re.compile("Accès ouverts")).click()
        await amina.get_by_role("button", name="Refermer maintenant").click()
        await expect(amina.get_by_text(re.compile("Accès refermé"))).to_be_visible()
        etape("Amina referme l'accès")

        # 4. Amina dépose une demande ; un champ non prévu est refusé
        await aller(amina, "/")
        await amina.get_by_role("button", name="Nouvelle demande").first.click()
        fenetre = amina.get_by_role("dialog", name="Nouvelle demande")
        await fenetre.get_by_label("Nom complet").fill("Amina Exemple")
        await fenetre.get_by_label("Téléphone ou e-mail").fill("600 11 22 33")
        await fenetre.get_by_label("Commune de résidence").select_option("Yaoundé III")
        await fenetre.get_by_label("Motif du rendez-vous").select_option("Acte de mariage")
        await fenetre.get_by_role("button", name=re.compile("Ajouter un champ non prévu")).click()
        await fenetre.get_by_label("Valeur").fill("non")
        await fenetre.get_by_role("button", name="Chiffrer et envoyer").click()
        await expect(fenetre.get_by_text(re.compile("Champ non nécessaire à ce service : religion"))).to_be_visible()
        etape("champ « religion » refusé par le serveur")
        await fenetre.get_by_label("Nom du champ").fill("")
        await fenetre.get_by_role("button", name="Chiffrer et envoyer").click()
        await expect(amina.get_by_text(re.compile("Demande envoyée"))).to_be_visible()
        await expect(amina.get_by_text(re.compile("Acte de mariage")).first).to_be_visible(timeout=15000)
        await photo(amina, "03-amina-nouveau-dossier")
        etape("demande déposée, chiffrée dans le navigateur")

        # 5. Sophie répond au signalement, valide l'accès demandé par Claire, envoie les statistiques
        ctx_s, sophie = await ouvrir("sophie")
        await aller(sophie, "/signalements")
        await sophie.get_by_role("button", name="Répondre").first.click()
        await expect(sophie.get_by_text(re.compile("Réponse envoyée"))).to_be_visible()
        await aller(sophie, "/validations")
        await sophie.get_by_role("button", name=re.compile(r"^Valider \d+ min")).first.click()
        await expect(sophie.get_by_text(re.compile("Accès ouvert"))).to_be_visible()
        await aller(sophie, "/sous-traitance")
        await expect(sophie.get_by_text("Préparation du lot…")).to_be_hidden(timeout=30000)
        await sophie.get_by_role("button", name="Envoyer ce lot").click()
        await expect(sophie.get_by_text(re.compile("Ce qu'il en retient"))).to_be_visible(timeout=20000)
        await photo(sophie, "04-sophie-sous-traitance")
        etape("Sophie répond, valide, envoie un lot anonymisé (enveloppe)")

        # 6. Amina voit la réponse à son signalement
        await aller(amina, "/signalements")
        await expect(amina.get_by_text(re.compile("Réponse du service"))).to_be_visible()
        etape("Amina lit la réponse du service")

        # 7. Paul : le dossier d'un collègue est refusé
        ctx_p, paul = await ouvrir("paul")
        await aller(paul, "/transparence")
        await paul.get_by_role("button", name="Tenter l'ouverture").click()
        await expect(paul.get_by_text(re.compile("Dossier non affecté à cet agent"))).to_be_visible()
        await paul.get_by_role("button", name="Voler une copie").click()
        await expect(paul.get_by_text(re.compile("Introuvable : 0 occurrence"))).to_be_visible(timeout=20000)
        await paul.get_by_role("button", name="Falsifier une ligne").click()
        await expect(paul.get_by_text(re.compile("Retouche détectée"))).to_be_visible()
        await photo(paul, "05-paul-attaques")
        etape("dossier d'un collègue refusé, base volée illisible, journal falsifié détecté")

        # 8. Inès : intégrité, suspension d'un compte
        ctx_i, ines = await ouvrir("ines")
        await expect(ines.get_by_text("Journal intact")).to_be_visible()
        await aller(ines, "/comptes")
        await ines.get_by_role("button", name="Actions pour usager001").click()
        await ines.get_by_role("menuitem", name="Suspendre le compte").click()
        await expect(ines.get_by_text(re.compile("usager001 suspendu"))).to_be_visible()
        etape("Inès suspend un compte ; le journal reste intact")

        # 9. Mobile
        ctx_m, mobile = await ouvrir("amina", 390, 844)
        await expect(mobile.get_by_text("Bonjour Amina")).to_be_visible()
        await photo(mobile, "06-mobile-accueil")
        etape("affichage mobile")

        for c in (ctx_a, ctx_d, ctx_s, ctx_p, ctx_i, ctx_m):
            await c.close()
        await nav.close()
    # Les refus voulus (champ non prévu : 422, dossier d'un collègue : 403) sont consignés par le navigateur.
    bruit = [e for e in erreurs if not re.search(r"status of (403|422)", e)]
    if bruit:
        raise SystemExit("Erreurs dans la console :\n" + "\n".join(bruit))
    print("Parcours complet : tout est conforme.")


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("base", nargs="?", default="http://localhost:5173")
    a.add_argument("--captures", type=Path)
    o = a.parse_args()
    if o.captures:
        o.captures.mkdir(parents=True, exist_ok=True)
    asyncio.run(main(o.base.rstrip("/"), o.captures))

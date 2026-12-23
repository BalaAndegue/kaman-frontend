"""Parcours des fonctions de structure, de famille et de droits (à lancer après tests/parcours.py, sur une démo neuve).

    python tests/parcours_structures.py http://localhost:5173

Accord parental, demande de droit et réponse, partage de groupe, publication d'un formulaire,
affiliation d'une structure, inscription d'un mineur et rattachement au parent.
"""
import asyncio, re, sys, time
from playwright.async_api import async_playwright, expect
B=sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5173"
MDP="demo-kaman-2026"
NOMS={"kaman":"Administration Kaman"}
async def main():
    err=[]
    async with async_playwright() as p:
        nav=await p.chromium.launch(channel="chrome")
        async def ctx_(i):
            ctx=await nav.new_context(viewport={"width":1440,"height":900},locale="fr-FR"); pg=await ctx.new_page()
            pg.on("pageerror",lambda e:err.append(f"{i}: {e}")); pg.on("console",lambda m:m.type=="error" and err.append(f"{i}: {m.text}"))
            return ctx,pg
        async def ouvrir(i):
            ctx,pg=await ctx_(i); await pg.goto(B)
            await pg.get_by_role("button",name=re.compile(rf"^{NOMS.get(i,i.capitalize())}\b.*·",re.I)).first.click()
            await expect(pg.locator("#contenu")).to_be_visible(timeout=15000); return ctx,pg
        async def aller(pg,c):
            await pg.evaluate("c => { history.pushState({}, '', c); dispatchEvent(new PopStateEvent('popstate')); }",c); await pg.wait_for_timeout(1200)
        s=lambda t: print("·",t,flush=True)

        # 1. accord parental puis l'agent du lycée peut ouvrir
        c,a=await ouvrir("amina"); await aller(a,"/famille")
        await a.get_by_role("button",name="Donner mon accord").click()
        await expect(a.get_by_text("accordé",exact=True)).to_be_visible(); s("accord parental donné")
        # 2. demande de droit
        await aller(a,"/droits")
        await a.get_by_label("Structure").select_option(label="Mairie (fictive) : demande de rendez-vous")
        await a.get_by_label("Droit exercé").select_option(index=2)
        await a.get_by_label("Précision (facultatif)").fill("Merci de corriger l'orthographe de mon nom.")
        await a.get_by_role("button",name="Envoyer la demande").click()
        await expect(a.get_by_text("ouverte",exact=True)).to_be_visible(); s("demande de droit envoyée")
        # 3. partage de groupe
        await aller(a,"/dossiers"); await a.locator("#contenu a[href^='/dossiers/']").filter(has_text="Mairie").first.click(); await a.wait_for_timeout(1500)
        await a.get_by_role("button",name=re.compile("Partager")).first.click()
        dlg=a.get_by_role("dialog"); await dlg.get_by_label("Identifiant(s)").fill("joseph, lina")
        await expect(dlg.get_by_text("Partage de groupe : 2 personnes")).to_be_visible()
        await dlg.get_by_role("checkbox").first.click(); await dlg.get_by_role("button",name="Partager").click()
        await expect(a.get_by_text(re.compile("Partage ouvert à joseph, lina"))).to_be_visible(); s("partage de groupe")
        # 3 bis. membrane : sensibilité affichée, provenance après correction
        await expect(a.locator("#contenu span[title^=\"Donnée de sensibilité élevée\"]").first).to_be_visible()
        await a.get_by_role("button", name="Corriger : téléphone ou e-mail").click(force=True)
        dlg = a.get_by_role("dialog"); await dlg.get_by_label("Téléphone ou e-mail").fill("677 00 11 22")
        await dlg.get_by_label("Votre mot de passe").fill(MDP); await dlg.get_by_role("button", name="Enregistrer").click()
        await expect(a.get_by_text(re.compile("Corrigé par vous le"))).to_be_visible(timeout=15000); s("sensibilité et provenance affichées")
        # 3 ter. le terminal : cookie conforme, aucun identifiant ni valeur dans les stockages (méthode du mémoire UY1)
        cookies = await c.cookies()  # à travers le canal Kaman (HTTP), la session vit dans le canal : aucun cookie
        assert [k["name"] for k in cookies] in (["session"], []), cookies
        for k in cookies:
            assert k["httpOnly"] and k["secure"] and k["sameSite"] == "Strict", k
            assert 0 < k["expires"] - time.time() <= 3600 + 60, k
        stock = await a.evaluate("JSON.stringify({...localStorage, ...sessionStorage})")
        for interdit in ("kaman.vu.", "677 00 11 22", "Amina", "USG-"):
            assert interdit not in stock, (interdit, stock)
        await aller(a, "/transparence"); await a.get_by_role("button", name="Fouiller ce navigateur").click()
        await expect(a.get_by_text("Aucune donnée personnelle sur ce terminal")).to_be_visible(); s("terminal propre, cookie conforme")
        await c.close()

        c,m=await ouvrir("marc"); await m.wait_for_timeout(1500)
        await m.locator("#contenu a[href^='/dossiers/']").first.click(); await m.wait_for_timeout(2500); await expect(m.get_by_text("Traiter l'inscription")).to_be_visible(); s("Marc ouvre le dossier de Lina après l'accord"); await c.close()

        # 4. Sophie répond
        c,so=await ouvrir("sophie"); await aller(so,"/droits")
        await so.get_by_label("Réponse à l'usager").fill("Corrigé dans notre registre le jour même.")
        await so.get_by_role("button",name="Répondre").click(); await expect(so.get_by_text("Aucune demande en attente")).to_be_visible(); s("sophie a répondu"); await c.close()
        c,a=await ouvrir("amina"); await aller(a,"/droits"); await expect(a.get_by_text("Corrigé dans notre registre le jour même.")).to_be_visible(); s("amina lit la réponse"); await c.close()

        # 5. Rose publie une nouvelle version
        c,r=await ouvrir("rose"); await aller(r,"/formulaire")
        await r.get_by_role("button",name="Ajouter un champ").click(); await r.wait_for_timeout(300)
        lib=r.get_by_label("Libellé").last; await lib.fill("Établissement d'origine")
        await r.get_by_role("button",name="Publier la nouvelle version").click()
        await expect(r.get_by_text(re.compile(r"Version 1\.1 publiée"))).to_be_visible(); s("formulaire v1.1 publié"); await c.close()

        # 6. Administration : affilier une clinique
        c,k=await ouvrir("kaman"); await k.get_by_role("button",name="Affilier une structure").first.click()
        dlg=k.get_by_role("dialog")
        for l,v in [("Identifiant de la structure","clinique"),("Catégorie","Santé"),("Intitulé du formulaire","Clinique (fictive) : prise de rendez-vous"),("Responsable du traitement","Clinique de démonstration"),("Identifiant du superviseur","yvan"),("Nom affiché du superviseur","Yvan (superviseur)")]:
            await dlg.get_by_label(l).fill(v)
        await dlg.get_by_role("button",name="Affilier").click()
        await expect(k.get_by_text("Compte du superviseur créé")).to_be_visible(); s("clinique affiliée"); await c.close()

        # 7. inscription d'un mineur
        c,n=await ctx_("eleve"); await n.goto(B); await n.get_by_role("button",name="Créer un compte").click()
        await n.get_by_label("Identifiant",exact=True).fill("eleve_test"); await n.get_by_label("Mot de passe",exact=True).fill("une phrase assez longue")
        await n.get_by_label("Confirmer le mot de passe").fill("une phrase assez longue"); await n.get_by_text("J'ai moins de 18 ans").click()
        await n.get_by_label("Identifiant Kaman de mon parent").fill("amina"); await n.get_by_role("button",name="Créer et entrer").click()
        await expect(n.get_by_text("Rattachement à votre parent en attente")).to_be_visible(timeout=15000); s("mineur inscrit, en attente"); await c.close()
        c,a=await ouvrir("amina"); await aller(a,"/famille"); await a.get_by_role("button",name="Je suis son parent").click()
        await expect(a.get_by_text("Rattachement accepté")).to_be_visible(); s("parent accepte le rattachement"); await c.close()
        # 8. Administration : fiche d'une structure, suspension, santé de la plateforme
        c,k=await ouvrir("kaman"); await k.get_by_role("link",name=re.compile("Fiche : Mairie")).click()
        await expect(k.get_by_text("Formulaire en ligne : version")).to_be_visible(); await expect(k.get_by_text("Dossiers par statut")).to_be_visible()
        assert "amina" not in (await k.locator("#contenu").inner_text()).lower()
        dlg=k.get_by_role("dialog")
        for _ in range(3):  # le premier clic peut tomber pendant l'animation d'entrée de la page
            await k.get_by_role("button",name="Suspendre").click()
            try: await expect(dlg).to_be_visible(timeout=3000); break
            except AssertionError: pass
        await dlg.get_by_label("Motif de la suspension").fill("Audit de conformité en cours"); await dlg.get_by_role("button",name="Suspendre").click()
        await expect(k.get_by_text(re.compile("Suspendue depuis le"))).to_be_visible(); s("mairie suspendue")
        cp,p_=await ctx_("paul"); await p_.goto(B); await p_.get_by_role("button",name=re.compile(r"^Paul\b.*·",re.I)).first.click()
        await expect(p_.get_by_text("Structure suspendue par l'administration Kaman")).to_be_visible(timeout=15000); s("bandeau de suspension chez Paul"); await cp.close()
        cs,so=await ouvrir("sophie"); await expect(so.get_by_text("Structure suspendue par l'administration Kaman")).to_be_visible()
        await expect(so.get_by_text("Vous devez encore répondre aux demandes de droits")).to_be_visible(); s("Sophie garde les demandes de droits"); await cs.close()
        ca,am=await ouvrir("amina"); await am.get_by_role("button",name="Nouvelle demande").first.click()
        await expect(am.get_by_text("Cette structure est suspendue par l'administration Kaman")).to_be_visible(); s("dépôt fermé chez l'usager"); await ca.close()
        await k.get_by_role("button",name="Réactiver").click(); await expect(k.get_by_role("button",name="Suspendre")).to_be_visible(); s("mairie réactivée")
        await aller(k,"/sante"); await expect(k.get_by_text("Journal scellé intact")).to_be_visible(); await expect(k.get_by_text("Comptes par rôle")).to_be_visible(); s("santé de la plateforme"); await c.close()
        await nav.close()
    if err: sys.exit("Erreurs dans la console :\n" + "\n".join(err))
    print("Parcours structures : tout est conforme.")
asyncio.run(main())

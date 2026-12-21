#!/usr/bin/env python3
"""Application cliente Kaman : à lancer sur le poste de l'utilisateur (Python seul, sans dépendance).

    python3 client.py --serveur http://ADRESSE:8080     réseau HTTP : canal Kaman dans le navigateur
    python3 client.py --serveur https://ADRESSE:8443    réseau HTTPS : TLS vérifié avec la racine de la CA

Pourquoi une application locale : sur un réseau HTTP, un attaquant pourrait modifier une page envoyée par
le serveur. Ici, le code et la racine de la CA sont déjà sur le poste ; seul du chiffré traverse le réseau.
"""
import argparse
import http.client
import json
import ssl
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

PUBLIC = Path(__file__).resolve().parent / "dist"
TAILLE_MAX = 512 * 1024
CSP = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; "
       "manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")


def creer(serveur: str, racine: Path, nom: str, port: int) -> ThreadingHTTPServer:
    cible = urlsplit(serveur)
    if cible.scheme not in ("http", "https") or not cible.hostname:
        raise SystemExit("--serveur attend une adresse http:// ou https://")
    chiffre = cible.scheme == "https"
    contexte = ssl.create_default_context(cafile=str(racine)) if chiffre else None
    local = json.dumps({"canal": not chiffre, "serveur": serveur, "nom": nom,
                        "racine": racine.read_text()}).encode()
    prefixe = "/api/" if chiffre else "/canal"
    hotes = {f"localhost:{port}", f"127.0.0.1:{port}"}

    class Poste(SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(PUBLIC), **k)

        def end_headers(self):
            for cle, v in (("Content-Security-Policy", CSP), ("X-Content-Type-Options", "nosniff"),
                           ("Referrer-Policy", "no-referrer"), ("Cache-Control", "no-store")):
                self.send_header(cle, v)
            super().end_headers()

        def log_message(self, *_):
            pass

        def repondre(self, statut, corps, cookies=()):
            self.send_response(statut)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(corps)))
            for c in cookies:
                self.send_header("Set-Cookie", c)
            self.end_headers()
            self.wfile.write(corps)

        def legitime(self) -> bool:
            """Bloque les autres sites ouverts dans le même navigateur."""
            origine = self.headers.get("Origin")
            if self.headers.get("Host") in hotes and (not origine or urlsplit(origine).netloc in hotes):
                return True
            self.repondre(403, b'{"erreur": "Origine refusee"}')
            return False

        def relayer(self):
            if not self.legitime():
                return
            if not self.path.startswith(prefixe):
                return self.repondre(404, b'{"erreur": "Adresse inconnue"}')
            taille = int(self.headers.get("Content-Length") or 0)
            if taille > TAILLE_MAX:
                return self.repondre(413, b'{"erreur": "Message trop grand"}')
            corps = self.rfile.read(taille)
            entetes = {"Content-Type": "application/json"}
            if chiffre and self.headers.get("Cookie"):
                entetes["Cookie"] = self.headers["Cookie"]
            lien = (http.client.HTTPSConnection(cible.hostname, cible.port, timeout=180, context=contexte) if chiffre
                    else http.client.HTTPConnection(cible.hostname, cible.port, timeout=180))
            try:
                lien.request(self.command, self.path, corps or None, entetes)
                r = lien.getresponse()
                contenu, cookies = r.read(), r.headers.get_all("Set-Cookie") or []
            except ssl.SSLCertVerificationError:
                return self.repondre(502, '{"erreur": "Certificat du serveur refusé"}'.encode())
            except (OSError, http.client.HTTPException):
                return self.repondre(502, b'{"erreur": "Serveur injoignable"}')
            finally:
                lien.close()
            self.repondre(r.status, contenu, cookies)

        def do_GET(self):
            if self.path == "/local.json":
                return self.legitime() and self.repondre(200, local)
            if self.path.startswith("/api/"):
                return self.relayer()
            # Application d'une seule page : un lien profond (/dossiers/…) ouvre index.html.
            chemin = (PUBLIC / self.path.split("?", 1)[0].lstrip("/")).resolve()
            if not (chemin.is_file() and PUBLIC in chemin.parents):
                self.path = "/index.html"
            super().do_GET()

        do_POST = do_PUT = do_DELETE = relayer

    return ThreadingHTTPServer(("127.0.0.1", port), Poste)


def main():
    p = argparse.ArgumentParser(description="Application cliente Kaman")
    p.add_argument("--serveur", required=True)
    p.add_argument("--racine", type=Path, default=Path.home() / ".kaman-ca" / "ca-racine.pem",
                   help="racine de la CA, remise à part (clé USB, en main propre), jamais par le serveur")
    p.add_argument("--nom", default="kaman-serveur", help="nom attendu dans le certificat du serveur")
    p.add_argument("--port", type=int, default=5173)
    a = p.parse_args()
    if not a.racine.is_file():
        p.error(f"racine de la CA introuvable : {a.racine}")
    poste = creer(a.serveur, a.racine, a.nom, a.port)
    print(f"Ouvrir http://localhost:{a.port}", flush=True)
    try:
        poste.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()

# Kaman, frontend : mes données restent les miennes

Interface web de Kaman, projet de l'équipe Kaman pour le hackathon « Privacy et Sécurité » (défi 1).
HTML, CSS et JavaScript sans dépendance ni étape de compilation ; aucune ressource externe.

Le backend Python, l'installation complète et le déroulé de la démonstration sont dans
[kaman-backend](https://github.com/BalaAndegue/kaman-backend).

## Lancer

Cloner les deux dépôts côte à côte ; le backend sert cette interface :

```bash
git clone https://github.com/BalaAndegue/kaman-backend.git
git clone https://github.com/BalaAndegue/kaman-frontend.git
cd kaman-backend
pip install -r requirements.txt
python3 -m kaman --demo --reinitialiser
```

Puis ouvrir https://localhost:8443. Ouvrir `index.html` directement ne fonctionne pas : l'interface a
besoin de l'API, sur la même origine et en HTTPS.

## Contenu de `public/`

| Fichier | Rôle |
|---|---|
| `crypto.js` | Chiffrement et déchiffrement dans le navigateur (Web Crypto) |
| `app.js` | Écrans de l'usager, de l'agent et du superviseur, attaques simulées |
| `style.css`, `index.html`, `icone.svg` | Présentation |

## Chiffrement

- Chaque champ est chiffré en AES-256-GCM avec sa propre clé, et lié à son dossier et à son nom :
  deux valeurs ne peuvent pas être échangées.
- La clé du champ est enveloppée pour le coffre du backend (RSA-OAEP, SHA-256).
- À la lecture, le coffre remet la clé à l'onglet demandeur, dont la clé privée n'est pas exportable.
- Tout texte affiché passe par des nœuds texte, jamais par du HTML.

Limite : ce code est distribué par le serveur. Un serveur compromis pourrait en servir une version piégée.

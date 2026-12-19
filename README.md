# Kaman, frontend : mes données restent les miennes

Interface et application cliente de Kaman, projet de l'équipe Kaman pour le hackathon « Privacy et Sécurité » (défi 1).
HTML, CSS et JavaScript sans dépendance ni compilation, et un lanceur Python sans dépendance.

Le backend, l'installation complète et le déroulé de la démonstration sont dans
[kaman-backend](https://github.com/BalaAndegue/kaman-backend).

## Lancer

Le backend doit déjà tourner.

```bash
python3 client.py --serveur http://localhost:8080      # réseau HTTP : canal Kaman
python3 client.py --serveur https://localhost:8443     # réseau HTTPS : TLS vérifié avec notre CA
```

Puis ouvrir http://localhost:5173. Sur un autre poste que le serveur, ajouter `--racine ca-racine.pem` avec la racine de
la CA remise en main propre.

`client.py` tourne sur le poste de l'utilisateur. Il donne au navigateur un code et une racine de CA déjà présents sur
le poste, et relaie les échanges. En HTTP, il ne voit passer que du chiffré : le canal s'ouvre entre le navigateur et
le serveur.

## Contenu de `public/`

| Fichier | Rôle |
|---|---|
| `canal.js` | Canal Kaman : certificat X.509 vérifié, ECDH signé, puis AES-256-GCM |
| `crypto.js` | Chiffrement des champs avant l'envoi, déchiffrement à la lecture |
| `app.js` | Écrans de l'usager, de l'agent et du superviseur, agent IA, attaques simulées |
| `tissu.js` | Dessine le chiffré comme une étoffe ndop : chaque octet choisit un motif |
| `style.css`, `index.html`, `icone.svg` | Présentation |
| `polices/` | Bricolage Grotesque et Instrument Sans, sous licence SIL OFL 1.1, servies localement |

## Deux protections différentes

- **Les champs** sont chiffrés un par un et le restent dans la base. Chacun est lié à son dossier et à son nom.
- **Le canal** protège le trajet : mot de passe, adresses demandées, réponses. Il ne remplace pas la première.

Les clés privées du navigateur ne sont pas exportables. Tout texte affiché passe par des nœuds texte, jamais par du HTML.

## L'étoffe

Le ndop est une étoffe indigo à motifs blancs des Grassfields, dans l'ouest du Cameroun. Ici, elle montre le chiffrement :
pendant la saisie, la colonne « Le serveur reçoit » est tissée à partir d'un vrai chiffré AES-256-GCM, refait à chaque frappe.
Le même mot donne donc une étoffe différente à chaque fois. Devant un champ masqué, l'étoffe est seulement décorative : le
navigateur de l'agent ne reçoit rien de ce champ.

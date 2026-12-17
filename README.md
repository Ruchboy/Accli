# Ruch-RestoDA

Site de commande client et espace de travail pour le serveur, la caisse/réception et la cuisine. Les clients n'ont pas besoin de compte. Le backend PHP utilise PDO SQLite pour les commandes, les réservations, les comptes du personnel et les factures provisoires.

## Démarrage avec PHP

Prérequis : PHP 8.2 ou ultérieur avec les extensions `pdo_sqlite` et `sqlite3`.

1. Copier `.env.example` vers `.env`.
2. Remplacer les paramètres de démonstration et définir un secret de session aléatoire ainsi que trois mots de passe uniques.
3. Depuis le dossier du projet, démarrer le serveur PHP :

   ```powershell
   php -d upload_max_filesize=8M -d post_max_size=9M -S 127.0.0.1:3000 -t . router.php
   ```

4. Ouvrir `http://127.0.0.1:3000`.

Pour générer un secret dans PowerShell :

```powershell
$bytes = New-Object byte[] 48
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

Le serveur PHP intégré convient au développement sur un poste local. Pour un réseau local de confiance, lancer `php -d upload_max_filesize=8M -d post_max_size=9M -S 0.0.0.0:3000 -t . router.php` et limiter l'accès au port depuis le pare-feu. Pour Apache, configurer `upload_max_filesize=8M` et `post_max_size=9M`. Pour un déploiement public, utiliser Apache avec `mod_rewrite`, HTTPS, une configuration de production et des sauvegardes régulières de `data/restaurant.sqlite`.

## Parcours

- **Client** : consulte la carte publiée, compose son panier, choisit sur place ou à emporter, et envoie sa commande sans créer de compte. Sur place, le numéro de table est facultatif si le client n'est pas encore installé.
- **Serveur** : se connecte depuis « Espace personnel » et dispose de deux pages, « Prise de commande » et « Commandes clients ». Cette dernière permet de valider ou refuser les commandes publiques. Le formulaire de prise de commande est organisé côte à côte sur grand écran et s’adapte aux mobiles. Une commande saisie par le serveur est transmise directement aux files de la cuisine et de la caisse.
- **Cuisine** : consulte les commandes validées, les passe en préparation puis « prêtes », et imprime un bon depuis le navigateur.
- **Caisse / réception** : gère les plats, ingrédients, prix et photos, personnalise les informations publiques et les visuels du restaurant, suit les commandes et les demandes de réservation, prépare le ticket/facture provisoire, l'imprime et enregistre le règlement.
- **Réservation** : une demande publique arrive à la caisse/réception et reste en attente jusqu'à sa confirmation.

Les tableaux de bord actualisent les données automatiquement. L'impression ouvre la boîte de dialogue du navigateur : l'imprimante et le format papier doivent être configurés sur le poste concerné. Le document émis est un ticket provisoire ; les mentions légales et fiscales doivent être complétées selon le pays avant une utilisation comme facture officielle.

Dans « Espace personnel », connectez-vous avec le rôle caisse/réception pour administrer le site. Les pages d’administration séparent la carte, les informations de l’établissement, les textes d’accueil, les photos et le suivi des commandes. Les modifications sont sauvegardées dans SQLite. Les photos se sélectionnent depuis l’appareil au format JPEG, PNG ou WebP (8 Mo maximum) et sont stockées dans le dossier `uploads/`.

## Données de démonstration et vérification

Une carte de démonstration avec des plats et des prix fictifs est créée automatiquement dans une nouvelle base. Les coordonnées, horaires, note, photos et descriptions du site sont également fictifs : le bandeau et le pied de page le signalent. Modifiez ou masquez les plats depuis le compte caisse/réception et remplacez les paramètres `.env` avant toute utilisation réelle.

Lancer les tests d'intégration depuis le dossier du projet avec :

```powershell
php tests/application.php
```

Les tests démarrent un serveur PHP temporaire et utilisent une base SQLite isolée.

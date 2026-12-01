# HDHomeRun

Les tuners TV réseau [HDHomeRun](https://www.silicondust.com) de SiliconDust
reçoivent la TV (TNT DVB-T/T2, câble DVB-C, ATSC, ATSC 3.0) et la diffusent sur
votre réseau vers les applications TV, Plex, Emby, Jellyfin, Kodi ou Channels.
Cette intégration amène vos boîtiers dans Gladys : quels tuners sont utilisés,
la chaîne que lit chacun et pour quel appareil, le signal, le plan des
chaînes, une mise à jour du firmware proposée, et des scènes qui réagissent à
un tuner qui démarre ou au dernier tuner libre pris.

Développée sans le matériel : vos retours sont les bienvenus sur
[les issues](https://github.com/guim31/gladys-hdhomerun/issues). Elle a été
testée contre un boîtier simulé conforme à la documentation de SiliconDust (un
modèle ATSC à 2 tuners et un modèle DVB-T à 4), dans un conteneur aux
restrictions du bac à sable de Gladys, sans vrai Gladys.

## Ce qu'il faut

- Gladys Assistant 5.2.0 ou plus récent.
- Un HDHomeRun de 4ᵉ génération ou plus récent (CONNECT, EXTEND, PRIME, FLEX,
  CONNECT 4K, SERVIO, SCRIBE…), avec un firmware de 2018 ou plus récent. Les
  anciens modèles (HDHR3 et avant) n'ont pas d'API HTTP et ne sont pas pris en
  charge.
- Le boîtier et Gladys sur le même réseau local. Rien ne part sur internet :
  l'intégration lit l'API locale du boîtier (port 80), sans compte.

## Démarrage

### 1. Installer l'intégration

Dans Gladys, **Intégrations → Installer depuis GitHub**, puis l'adresse
`https://github.com/guim31/gladys-hdhomerun`. L'écran d'installation montre
l'autorisation de découverte (port UDP 65001) : Gladys diffuse la requête
HDHomeRun sur votre réseau pour l'intégration.

### 2. Configurer

- **Découverte automatique** : activée par défaut, les boîtiers sont trouvés
  tout seuls.
- **Adresses (facultatif)** : l'adresse IP de chaque boîtier, séparées par des
  virgules, si la découverte ne le trouve pas (autre sous-réseau, VLAN). Donnez
  au boîtier une adresse fixe dans votre box pour plus de sûreté.
- **Intervalle de rafraîchissement** : 10 secondes, 30 secondes (par défaut)
  ou 1 minute.
- **Autoriser les scans de chaînes** : désactivé par défaut. Un scan coupe la
  TV sur tous les tuners pendant quelques minutes.
- **Langue des noms** : la langue des noms des fonctionnalités (fixés à l'ajout
  de l'appareil) et des résultats de scène.

Le bouton **Trouver les boîtiers** lance une découverte et dit ce que fait
chaque boîtier.

### 3. Ajouter les appareils

Dans l'onglet **Découverte**, chaque boîtier et chacun de ses tuners
apparaissent. Ajoutez ceux que vous voulez.

## Les appareils

Chaque boîtier :

| Fonctionnalité         | Valeur                                  |
| ---------------------- | --------------------------------------- |
| Joignable              | le boîtier répond                       |
| Tuners utilisés        | tuners occupés en ce moment             |
| Tuners                 | tuners du boîtier                       |
| Chaînes                | chaînes du plan                         |
| Mise à jour disponible | SiliconDust propose un nouveau firmware |
| Firmware               | version du firmware                     |

Chaque tuner :

| Fonctionnalité       | Valeur                                                  |
| -------------------- | ------------------------------------------------------- |
| Utilisé              | le tuner lit une chaîne                                 |
| Chaîne               | numéro et nom, `—` quand il est libre                   |
| Client               | adresse de l'appareil qui regarde, `—` s'il est libre   |
| Force du signal      | en pourcentage, 0 s'il est libre                        |
| Qualité du signal    | en pourcentage (rapport signal/bruit), 0 s'il est libre |
| Qualité des symboles | en pourcentage (erreurs corrigées), 0 s'il est libre    |

Les appareils gardent leur historique quand le boîtier change d'adresse : ils
sont liés à son DeviceID, imprimé sous le boîtier.

## Tableau de bord

Le widget **Tuners HDHomeRun** montre un boîtier (son nom dans Gladys), les
tuners utilisés et les chaînes, puis une ligne par tuner : libre, ou la chaîne,
le client et le signal. Deux réglages masquent les tuiles et le signal. Pendant
un scan des chaînes, l'avancement remplace le résumé.

## Scènes

### Déclencheurs

- **Un tuner démarre une lecture** : un tuner libre se met à lire une chaîne.
  Filtre : le boîtier (choisissez le boîtier, pas un tuner). Informations transmises : le boîtier, le numéro du
  tuner, la chaîne, l'adresse du client.
- **Tous les tuners sont utilisés** : le dernier tuner libre d'un boîtier est
  pris. Plus aucun enregistrement ni TV en plus n'est possible tant qu'aucun
  n'est libéré.
- **Un scan des chaînes se termine** : avec le nombre de chaînes trouvées.

### Actions

- **Tuners utilisés** : tuners utilisés, libres, les chaînes lues et une phrase
  toute faite (« 1 tuner(s) utilisé(s) sur 2, 2 France 2 »).
- **Lien de flux d'une chaîne** : le lien HTTP d'une chaîne (son numéro, comme
  `2`, ou son nom), pour un lecteur ou un message. Les chaînes cryptées (DRM)
  n'ont pas de lien.
- **Lancer un scan des chaînes** : seulement quand l'option **Autoriser les
  scans de chaînes** est activée.

Le champ **HDHomeRun** des actions peut rester vide si vous n'avez qu'un
boîtier.

### Idées de scènes

- **Tous les tuners sont utilisés** → une notification : « l'enregistrement de
  21 h va échouer, le HDHomeRun est plein ».
- **Un tuner démarre une lecture** avec le client de la TV des enfants, après
  21 h → un message aux parents.
- Après un changement d'émetteur, le 1er du mois à 4 h : **Tuners utilisés**,
  puis **Lancer un scan des chaînes** si aucun tuner n'est utilisé.

## Dépannage

- **Aucun HDHomeRun trouvé** : vérifiez que le boîtier et Gladys sont sur le
  même réseau, puis saisissez son adresse (visible dans l'application
  HDHomeRun ou dans votre box). Le bouton **Trouver les boîtiers** dit quelle
  adresse répond.
- **Aucun HDHomeRun à cette adresse (ou modèle ancien)** : l'adresse répond,
  mais pas comme un HDHomeRun de 4ᵉ génération ou plus récent.
- **Tuners inconnus : mettez à jour le firmware** : le boîtier n'a pas de
  `status.json` ; la mise à jour du firmware (dans l'application HDHomeRun)
  l'apporte.
- **Le boîtier refuse un scan** : un enregistrement ou un DVR tient les tuners,
  ou la source n'est pas réglée : lancez le scan une fois dans l'application
  HDHomeRun.

## Limites

- Aucun pilotage de la TV : l'intégration lit les boîtiers et lance des scans,
  elle ne règle pas de chaîne et n'enregistre pas (utilisez HDHomeRun DVR, Plex
  ou Channels).
- Le client est une adresse IP, le boîtier ne connaît pas le nom de l'appareil.
- Le signal d'un tuner libre n'est pas mesuré : 0 est publié.
- Tant qu'un boîtier ne répond pas, ses tuners gardent leurs dernières valeurs
  (leur pastille indique « injoignable »).
- Une découverte toutes les 5 minutes au plus tant qu'un boîtier manque, et sur
  **Rechercher** dans l'onglet Découverte.

Sans lien avec SiliconDust. HDHomeRun est une marque de SiliconDust USA Inc.

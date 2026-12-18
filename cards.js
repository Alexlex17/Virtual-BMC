const fs = require('fs');
const path = require('path');

const savedFilePath = path.join(__dirname, 'savedCards.json');

// Banque de base (tu pourras en ajouter jusqu'à 500+ ici ou via le site)
let cardDatabase = {
    blackCards: [
        // Cartes simples
        "CE GROUPE EST TELLEMENT FOIRÉ, QU'ON A TOUS AU MOINS ESSAYÉ DE ...",
        "LE DATE IDÉAL AVEC FAM, ÇA FINIT TOUJOURS PAR ...",
        "MON PÈRE M'A TOUJOURS APPRIS QU'UNE FEMME N'EST BONNE QU'À ...",
        "MA COUSINE EST TELLEMENT BONNE, JE VAIS LUI PROPOSER DE ...",
        "SI JE SUIS PRÉSIDENT, JE CRÉER UN JOUR FÉRIÉ OU TOUT LE MONDE PEUT ...",
        "JE ME SUICIDE SI DANS 10 ANS J'AI PAS RÉUSSI À ...",
        "POUR PASSER UNE BONNE JOURNÉE LE SECRET C'EST DE BIEN ...",
        "QUAND LA SCHNEK TE MANQUE LE SECRET C'EST DE ...",
        "LA SECONDE GUERRE MONDIALE AURAIT PU ÊTRE ÉVITÉE SUR HITLER AVAIT PU ...",
        "AVANT DE TAPER LES 30 ANS, ON VA TOUS DEVOIR ...",
        "LES PD SONT DES HOMMES QUI N'AIMENT PAS ...",
        "POUR ALLER AU PARADIS, IL EST IMPÉRATIF DE ...",
        "SI L'ACLOOL N'EXISTAIT PAS, IL SERAIT IMPOSSIBLE DE ...",
        "POURQUOI CONSTRUIRE UNE FAMILLE ET MARIER FAM QUAND ON PEUT ...",
        "DUREX A FAIT FAILLITE, ON VA ENFIN POUVOIR ...",
        "POURQUOI FAIRE DES ÉTUDES QUAND MAINTENANT L'IA TE PERMET DE ...",
        "L'ANNÉE PRO JE VAIS À MADAME LOYAL POUR ENFIN POUVOIR ...",
        "PROFITER DE SA RETRAITE C'EST ÊTRE LIBRE DE POUVOIR ...",
        "ATTRAPER UNE MST EST L'OCCASION PARFAITE POUR ...",
        "POUR AUGMENTER LA TAILLE DE SA BEUTEU, IL FAUT RÉGULIEREMENT ...",
        "UNE SOIREE N'EST PAS UNE SOIRÉE SANS ...",
        "QUAND IL FAIT BEAU, ÇA DONNE ENVIE DE ...",
        "LA VRAIE RICHESSE C'EST ÊTRE POUVOIR ENFIN ...",
        "NOS FILS DANS 20 ANS, ON LES OBLIGERA À ...",
        "LA VIE EST TROP COURTE POUR NE PAS ...",
        "INVESTIR C'EST BIEN, MAIS C'EST MIEUX DE ...",
        "LE GROUPE ÉTAIT MIEUX QUAND ON S'AMUSAIT À ...",
        "2027 CE SERAIT PAS MAL QUE VV SE METTE ENFIN À ...",
        "GTA EST SORTI MAIS C'EST QUAND MÊME MIEUX D'ALLER ...",
        "C'EST PAS UNE VRAIE JEUNESSE SANS ...",
        "LA SEULE RAISON VALABLE D'ÊTRE GAY C'EST QU'ON PEUT ...",
        "RIEN DE TEL QU'UN BON WEEKEND POUR ...",
        "LE PREMIER EVG DU GROUPE, OBLIGÉ ON VA ...",


        // Cartes ciblées
        "POUR SA SANTÉ LES MEDECINS DE BUBU LUI ONT DIT D'ARRÊTER DE ...",
        "POUR LES PRESIDENTIELLES 2027, EJAC VA VOTER POUR CELUI QUI LÉGALISERA LE FAIT DE ...",
        "MACZEM A APPELÉ, IL A BESOIN DE NOUS POUR ...",
        "ALEX S'IL ÉTAIT RESTÉ À HAITI IL AURAIT JAMAIS EU LA CHANCE DE ...",
        "SI GNOUL ÉTAIT RESTÉ DANS SON PAYS, IL AURAIT PU ÉVITER DE ...",
        "JULIEN IL A ACCEPTÉ CDI MAIS EN VRAI IL AURAIT PRÉFÉRÉ ...",
        "BURGER MENACE D'ARRÊTER LES SAISONS SI ON LE LAISSE PAS ...",
        "LE RÊVE NICHE DE KWENTOR: ",
        "KWENTOR IL FAIT CROIRE IL EST AU CHÔMAGE ALORS QUE TOUS LES JOURS IL VA ...",
        "100% GLACE SE MARIE AVEC SA GADJI SI ELLE L'AUTORISE À ...",
        "LE FOIE DE BUBU VA ENCORE FLOP S'IL CONTINUE DE ...",
        "DEPUIS QU'ON VOIT PLUS LA TOUR, ALEX A ARRETÉ DE ...",
        "BURGOT S'IL DEVIENT RICHE IL RISQUE DE ...",
        "QUAND JE ME FAP, J'AIME TROP IMAGINER JL EN TRAIN DE ...",
        "JULIEN SON PLUS GRAND TALENT C'EST CLAIREMENT DE ...",
        "DJ U RISQUE DE SAUTER DE SA TOUR SI ON LUI ENLÈVE LE DROIT DE ...",
        "EJAC A SÉDUIT MUSSOLINI EN LUI PROPOSANT DE ...",
        "KWENTOR VEUT CHANGER DE MÉTIER, ÇA LUI MANQUE DE PLUS POUVOIR ...",
        "GLACE EST DANS LE COMA, ASKIP IL A ESSAYÉ DE ...",
        "ALEX POUR PAS PENSER QUE AU FAM, IL EST CAPABLE DE ...",
        "JULIEN CE CHIEN, SOIT IL PASSE SON TEMPS À SE FAP, OU À ...",
        "CHAQUE MATIN DORIAN PRIE الله POUR QU'IL LUI DONNE LE DROIT DE ...",
        "JL DEPUIS PETIT IL RÊVE DE RECOMMENCER À ...",
        "KWENTOR VA FINIR EN TAULE S'IL CONTINUE DE ...",
        "LE FILS DE KWENTOR DÈS QU'IL VA NAÎTRE IL SAURA DÉJÀ ...",
        "BU SERAIT LE SEUL ICI À AVOIR LES COUILLES DE ...",
        "SI DINK IT VEUT UN MAX DE CLIENTS, FAUT QU'ILS PROPOSENT AUX CLIENTS DE ...",
        "JL EST FÂCHÉ, ON LUI A INTERDIT DE ...",
        "GLACE IL A REPRIS LES ÉTUDES JUSTE POUR ...",
        "BURGER IL AIME TROP LES FEMMES, MAIS EN VRAI IL PRÉFÈRE ...",
        "LA MEUF DE GLACE ELLE DOIT SOIT AVOIR A UN ÉNORME CUL, SOIT AIMER ...",
        "AVEC SON NOUVEAU TAFF, JULIEN VA ENFIN POUVOIR ...",
        "ON A MOINS DE CHANCE DE VOIR MAACZEM AVANCER DE L'ARGENT QUE LE VOIR ...",


        // Cartes évolutives selon joueurs
        "{JOUEUR} PRÉSIDENT, PREMIER TRUC QU'IL FAIT: ...",
        "{JOUEUR} EST JALOUX DE {JOUEUR2} CAR IL LUI IL A PU ...",
        "LE PLUS GROS PALAMARÈS DE {JOUEUR}, ÇA RESTE DE ...",
        "ÇA SE VOIT {JOUEUR} AU LIT IL OBLIGE LA MEUF À ...",
        "{JOUEUR} C'EST LE SEUL CAPABLE DE SE BATTRE SI IL PEUT PAS ...",
        "LE VRAI TALENT DE {JOUEUR} IMO C'EST ...",
        "{JOUEUR} A PRIÉ BOUDAKBAR CE MATIN ET SON SOUHAIT S'EST RÉALISÉ, IL PEUT ENFIN ...",
        "SI MÉLENCHON PASSE {JOUEUR} RISQUE DE ...",
        "DANS LA PIÈCE {JOUEUR} EST LE SEUL CAPABLE DE ...",
        "{JOUEUR} IL FAIT GENRE, MAIS AVANT DE VENIR IL ÉTAIT EN TRAIN DE ...",
        "LES DARONS DE {JOUEUR} QUAND IL EST PAS LÀ, ILS AIMENT TROP ...",
        "FOUILLE DANS LE TEL DE {JOUEUR}, 100% Y A DES VIDEOS DE LUI EN TRAIN DE ...",
        "LE DERNIER SOUHAIT DE {JOUEUR} 100% C'EST DE POUVOIR ...",
        "LES EXS DE {JOUEUR} ELLES AIMAIENT TROP ...",
        "{JOUEUR} A PACTISÉ AVEC LE DIABLE, CE SOIR IL VA DEVOIR ...",
        "CE SOIR, SI {JOUEUR} BOIT TROP, IL RISQUE D'ENCORE ...",
        "ÇA SE VOIT EN PRIVÉ {JOUEUR} IL AIME TROP ...",
        "SELON {JOUEUR} UN COUPLE QUI DURE, C'EST UN COUPLE QUI N'HÉSITE PAS ...",
        "SI {JOUEUR} EST CÉLIB' AUJOURD'HUI C'EST PARCQUE CE CHIEN AIME TROP ...",
    ],

    whiteCards: [ 
        // Cartes à ref
        "Se battre avec le videur de l'espace",
        "Conduire de mémoire sous 4 grammes",
        "Bz une chienne 46 ans grâce à Gleeden",
        "Renverser ses verres",
        "Démissionner",
        "Sortir son paff devant une gadji en boîte",
        "Croiser Anyme et pleurer pour prendre photo",
        "Faire caca dans les rues de Miami",
        "Chop un trans",
        "Se faire voler double Soundboks par police espagnole",
        "Etre noir",
        "Inviter Monsieur James tous les jours",
        "Menacer Lise de lui péter la chatte si elle s'approche trop près de chop",
        "Doro dans la maison d'Alex",
        "Bz une cheveux-bleus",
        "Inviter Monsieur Kol",
        "Mettre son parfum au frigo",
        "Envoyer son paff aux meufs",
        "Prendre ronds points à l'envers dans la Up",
        "Prendre teille en boîte et se barrer direct",
        "Bz la pote de Mussolini",
        "Goumer une Fireball en 30 secondes",
        "Deli into Deli",
        "Faire une croix nazi avec son cuerpo",
        "Mettre des doigts à Lise en pleine rue",
        "Freeze au volant de 3008 par manque d'alcool",
        "Être ban def Espace",
        "Faire une soirée Donjon & Dragon",
        "Avoir la calvasse",
        "Se mettre en couple et oublier ses potes",
        "Bz sans capote",
        "Boire",
        "Reprendre les cours à 40 ans",
        "Empêcher Glace de faire du karaoké",
        "Faire un concours de bz avec ses potes",
        "Empêcher Maczem d'embrasser barman du Déli",
        "Prêter son ex à Coléou",
        "Branler",
        "Sucer tous les gays du Délicat'",
        "Pleurer pour aller à l'Espace",
        "Aller à Bali pour bz des noich sales de la chattes",
        "Frotter son gland sur Lise pour récup MST premium",
        "Partir à Montréal pour taper sur clavier et marier une terroriste",
        "Perdre MégaBoom en 1h",
        "S'ourvir le cranio devant 88 pour cause de consommation insuffisante",
        "Être au chômage",
        "S'enculer la gueule au bar",
        "S'intaller à Paris avec fam et donner 0 nouvelles",
        "Tomber amoureux à Budapest",
        "Aller à Dink'it finir tout leurs fûts de bières",
        "Aller à l'Escabo pour gérer milfs de 16 ans",
        "Être privé de voiture à 25 ans",
        "Pleurer après avoir tabassé sa chop",
        "Goûter à des tétons Australiens bien fermes",
        "Avoir un abonnement Krispy Kreme",
        "Enmener JL gérer des noires au Mango",
        "Priver Kwentor de gnole",
        "Aller au RA perdre SoundBoks",
        "Finir GTA VI en 4 jours",
        "Flop en date",
        "Ecouter Glace parler des ses caméras et ses chouquettes",
        "Sortir en ville gérer 0 fam",
        "Vesqui ses potes parcque c'est fam qui décide",
        "Acheter GTA VI juste pour aller bz fam en 4k",
        "Prier pour le chien de Maczem",
        "Exploser chop parcque t'as pas assez bu",
        "Avoir de la barbe",
        "S'endormir appart Ju et laisser Glace dormir dehors",
        "Se branler au taff à cause de couilles bleus",
        "Acheter un appart pour repeindre les murs de sperme",
        "Commander tacos 2 viande et stocker dans chaussure pour après",
        "Débloquer un prêt d'honneur pour tout mettre dans bouteilles Déli",
        "Demande une coupe playmobil tah JL prime",
        "Insulter Mathilde Cochet",
        "Se faire virer de La Suite parcque double chapo",
        "Gérer des grosses",
        "Faire de l'anal",
        "Bz Maëva",
        "Convaincre JL d'aimer les juifs",
        "Fap toute la journée",
        "Bz à côté de son pote qui bz",
        "Monter un poteau de 3 mètre chez Ju",
        "Bz 5 meufs en 1 semaine",
        "Perdre ses cervicales",


        // Cartes ciblées
        "Bz Lise à 3",
        "Accompagner Dorian détourner un avion",
        "Demander des nudes à Carla",
        "Déboiter la fille de Dorian pendant qu'il est parti à la Mosquée",
        "Divorcer fam parcque Maczem la veut",
        "Se convertir à l'Islamisme extrême pour enfin comprendre Dorian",
        "Distraire DJ U pour s'occuper de sa fille",
        "Bz la grosse de Francisco",
        "Faire exposer SoundBoks dans l'appart de Ju",
        "Rester au soleil pour être aussi noir qu'Alex",
        "Se convertir au terrosrisme grâce aux tutos de Dorian",
        "Commander la veste de Glace",
        "Lécher les poils de Dorian",
        "Trouer les capotes de Julien",
        "Regarder Malo bz Lise",
        "Exploser la chatte de Lucie DesGranges",
        "V sa cousine et dire que c'est un coup de Maczemour",
        "Se battre pour savoir qui va bz la fille de Julien",
        "DM le cachalot que JL a bz",
        "Explorer le trou du cul de Margaux Dahier",
        "Mettre sa beuteu dans Lisa Zombar",
        "Envoyer son paff à Anais Guénée",
        "Se mettre à 6 sur Zoé Fombertasse",


        // Cartes simples
        "Démonter la voisine parcque y a eu eye contact de 30 pico-secondes",
        "Se malaxer le zizi sur une photo de Carla",
        "Séquestrer des enfants de 3 ans",
        "Avaler",
        "Abaisser la majorité sexuelle à 4 ans et demi",
        "Se faire bz",
        "Lécher une queue",
        "Commander 20 skateboard pour impressionner une mineure",
        "Prendre bite",
        "Draguer les copines de sa fille (elles ont 7 ans)",
        "Balayer son chef",
        "Manger du caca",
        "Croire en الله notre sauveur",
        "Attoucher mineures dans les vestiaires de Dink'It",
        "Prier الله",
        "Montrer son paff",
        "Monter un club nudiste de picklball",
        "Poser son paff sur la table d'une collègue",
        "Avoir une meuf plate",
        "S'injecter de poppers dans les veines",
        "Piquer une grosse à JL",
        "Boire un shot de poppers",
        "Boire et conduire",
        "Violer l'amie de sa soeur prcque'elle a dit bonjour en souriant",
        "Se faire sucer par sa cousine",
        "Déboîter mineure sur capot 3008",
        "Boire de la mouille",
        "Empêcher les juifs de vesqui le train",
        "Remonter le temps pour dénoncer juifs qui se cachent",
        "Remonter temps et aider Hitler à tuer pd",
        "Manger une assiette de caca",
        "Bander sur des 2012",
        "Manger son caca",
        "Prier الله pour qu'il donne fam à bz",
        "Se faire gober chibron au taff",
        "Déposer son caca sur le comptoir du petit vélo",
        "Organiser match féminin noires contre chinoises pour savoir qui sont les plus moches",
        "Abandonner sa fille parcqu'elle aime trop zizi",
        "Surprendre sa petite soeur se toucher et la baiser",
        "Draguer des chaudasses de 8 ans",
        "Se faire cryogéniser pour pouvoir bz de 2100",
        "Montrer ses sextapes à son fils",
        "Prostituer sa fille parcqu'elle est non binaire",
        "Lécher une capote usagée",
        "Devenir le tonton raciste",
        "Rendre sa fille grosse pour pas qu'elle se fasse bz",
        "Se faire violer par une foule de fam bonnes",
        "Lécher une grosse chatte",
        "Aboyer sur des mineures",
        "Bz une noich",
        "Commettre un attentat",
        "Taper du pied avec les cheveux bleus",
        "Faire une black face avec du caca",
        "Faire une white face avec du meu-sper",
        "Lancer son caca sur sa copine",
        "Chauffer tous les pd du délicat",
        "Doigter une random dans la rue (elle avait dit bonjour)",
        "Avoir un enfant juif",
        "Faire des sextapes avec sa cousine",
        "Mettre sa fille sur OnlyFans (gratuitement)",
        "Mettre cachet dans verre pour V fam",
        "Bz une tétraplégique",
        "Se déguiser en fille pour toucher fams dans toilettes",
        "Apprendre que sa fille est sapiosexuelle et veut des Buffalo",
        "Lécher le tdb d'une mineure qui a Ebola",
        "Se présenter à l'Élysée pour interdire les pd",
        "Appeler les pompiers parcque sa bite est coincés dans fam",
        "Jouer à BMC en public et se faire arrêter pour propos hainaux",
        "Éduquer son fils au nazisme",
        "Bz milf jusqu'à ce qu'elle canne",
        "Appeler sa cousine pour la supplier de bz",
        "Faire son coming-out",
        "Devenir connu pour DM des mineures",
        "Puer du gland",
        "S'autosucer",
        "Racheter la marque Fireball et vider les stock en 1 mois",
        "S'ôter la vie",
        "Canner",
        "Sentir de la chatte",
        "Décalotter pour que fam manger fromage",
        "Se péter le frein",
        "Rendre son fils alcoolique avant ses 3 ans",
        "Se marier avec une femme parcqu'elle est raciste",
        "Attraper le Sida",
        "Mettre faux plan potes pour aller bz une mineure",
        "Donner des cours de viol à son fils",
        "Se faire un piercing sur le gland",
        "Faire un 69",
        "Se tatouer le nom de sa meuf sur le gland",
        "Bz une trizo parcqu'elle a un grand cavu",
        "Aller à Lloret De Mar gérer 0 fam",
        "Adopter une latina de 18 ans et la foudroyer quand elle est pas sage",
        "Mettre enceinte sa copine de 9 ans et demi",
        "Avoir 7 apparts différents",
        "Aller à la Route Du Rhum se fumer le crane",
        "Suivre fam dans forêt la nuit",
        "Lancer une entreprise de viol sur demande",
        "Se BR en pensant à Glucksmann qui doro LePen",
        "Organiser un combat Jarl vs La Tour",
        "Netlix & Chill avec une bonnasse de 5 ans",
        "Organiser des combats entre son fils et celui de ses potes",
        "S'inscrire sur Grindr",
        "Bouffer l'énorme cul de sa cousine",
        "Bz des chinoises qui ont la Variole du Singe",
        "Passer 5min en boîte et partir bz direct",
        "Être le dernier célibataire du groupe",
        "Manger le caca de Lucie Desgranges",
        "Se faire voler kichta par les meufs ramenées de la boîte",
        "Lécher les doigts de pieds luisant de Lucie",
        "Interdire l'école à son fils et le forcer à boire",
        "Admirer tonton H",
        "Se mettre paille gland pour que fam boive sperme premium",
        "Tailler calvasse à son fils pour qu'il s'habitue",
        "Suivre fam la nuit",
        "Faire sa demande de mariage au Déli",
        "Sortir son bigo dans la rue pour filmer bonnasses de 8 ans",
        "S'endormir pendant le doro",
        "Travailler en morgue pour avoir un bodycount régulier",
        "Faire une transition",
        "Doro",
        "S'exploser le paff",
        "Se doigter la chatte",
        "Se faire frapper par un groupe d'handicapés",
        "Lécher un trou d'balle",
        "Tester la coke",
        "Se faire sucer au volant",
        "Boire sa pisse",
        "Fumer un boug",
        "Pas manger pendant 3 jours",
        "Se la prendre dans le cul",
        "Branler son daron",
        "Se mettre un crayon de le cul",
        "Acheter des godes",
        "Être soumis",
        "Manger fromage de bangala",
        "Sucer une bite",
        "Dm son ex et la manenacer pour bz",
        "Matter des culs",
        "Devenir le SugarDaddy d'une frappe de 7 ans",
        "Baiser",
        "Embrasser La Tour",
        "Se lancer en politique pour remettre femme à la cuisine",
        "Devenir gynécologue pour doigter ses patientes",
        "Aller en Turquie",
        "Sa faire les cramptés",
        "Se lancer dans le porno",
        "Doro sa grand-mère",
        "S'endormir volant",
        "Aller à la plage matter des bonnasse de 4 ans",
        "Se faire une iroquoise",
        "Donner un laxatif à son date pour manger son caca une fois partie",
        "Bz une naine à deux",
        "Bz une collègue dans les chiottes",
        "Faire son mémoire d'étude sur le bien fait du Nazisme",
        "Se faire tromper par fam",
        "Faire croire t'es gay pour voir fam à poil",
        "Tromper fam",
        "Bz une triso parcqu'elle a un gros cul",
        "Kidnapper fam de 6 ans pour la bz",
        "Faire un plan à 3 avec des milfs de 8 ans",
        "Créer une appli pour mettre en relation les enfants et les violeurs",

        // Cartes évolutives selon joueurs
        "Regarder l'hitorique de {JOUEUR}",
        "Gifler {JOUEUR}",
        "Caresser {JOUEUR}",
        "Se faire l'ex de {JOUEUR}",
        "D'embrasser {JOUEUR}",
        "Rembourser {JOUEUR}",
        // Cartes évolutives double selon joueurs
        "Regarder {JOUEUR1} sucer {JOUEUR2}",
        "Regarder les filles de {JOUEUR1} et {JOUEUR2} faire un ciseau",
        "Organiser un combat à mort entre {JOUEUR1} et {JOUEUR2}",

    ]
};

// Charger les cartes sauvegardées si elles existent et les fusionner sans doublons
if (fs.existsSync(savedFilePath)) {
    try {
        const data = fs.readFileSync(savedFilePath, 'utf8');
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed.blackCards)) {
            parsed.blackCards.forEach(c => {
                if (!cardDatabase.blackCards.includes(c)) cardDatabase.blackCards.push(c);
            });
        }
        if (Array.isArray(parsed.whiteCards)) {
            parsed.whiteCards.forEach(c => {
                if (!cardDatabase.whiteCards.includes(c)) cardDatabase.whiteCards.push(c);
            });
        }
    } catch (e) {
        console.error("Erreur lors de la lecture des cartes sauvegardées", e);
    }
}

function saveCards() {
    try {
        fs.writeFileSync(savedFilePath, JSON.stringify(cardDatabase, null, 2), 'utf8');
        console.log("Banque de cartes sauvegardée avec succès sur le disque.");
    } catch (e) {
        console.error("Erreur lors de la sauvegarde des cartes", e);
    }
}

function addCard(type, text) {
    if (type === 'black') {
        if (!cardDatabase.blackCards.includes(text)) {
            cardDatabase.blackCards.push(text);
            saveCards();
            return true;
        }
    } else if (type === 'white') {
        if (!cardDatabase.whiteCards.includes(text)) {
            cardDatabase.whiteCards.push(text);
            saveCards();
            return true;
        }
    }
    return false;
}

let isExiting = false;

function handleShutdown() {
    if (isExiting) return;
    isExiting = true;
    saveCards();
    process.exit(0);
}

process.on('SIGINT', handleShutdown);
process.on('SIGTERM', handleShutdown);

module.exports = { cardDatabase, addCard, saveCards };
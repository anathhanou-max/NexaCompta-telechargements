/* NexaCompta — configuration du service en ligne.
 * Seules l'URL du projet et la clé PUBLIQUE (publishable) vont ici : elles sont faites pour être
 * publiées, la sécurité est assurée par les règles RLS et les fonctions de la base.
 * Ne mettez JAMAIS ici la clé secrète (sb_secret_…), le mot de passe de la base ni un jeton d'accès.
 * Pour utiliser votre propre serveur Node (server/server.js) au lieu de Supabase, videz supabaseUrl.
 */
window.NEXA_CONFIG = {
  // dépôt GitHub PUBLIC où sont publiées les versions (installateurs Windows, APK) : c'est là que l'application cherche ses mises à jour
  depotVersions: "anathhanou-max/NexaCompta-telechargements",
  // comptes administrateurs du logiciel (connexion technique ; doit correspondre au secret serveur NEXA_ADMIN_EMAILS)
  adminEmails: ["anath.hanou@gmail.com"],
  // numéro de l'attestation d'homologation DGI du système de facturation (CGI art. 482) : vide tant qu'elle n'est pas délivrée ; la production e-MECeF reste fermée
  sfeHomologation: "",
  supabaseUrl: "https://selqzxmwjnaxdtvxatzd.supabase.co",
  supabaseKey: "sb_publishable_VWjCWaCKBM0xr8iTHp7RmQ_wZ_h1Sqc",
  // clé PUBLIQUE FedaPay (le paiement est créé côté serveur avec la clé secrète, stockée en secret Supabase)
  fedapayPublicKey: "pk_live_T_tEO5xoP6RFtPkHfAGYZtjR",
  // contact affiché pour les licences et les devis (laisser vide pour masquer)
  contactEmail: "sodetaisarl@gmail.com",
  contactTel: "+229 01 63 15 78 94",
  // éditeur et propriétaire du logiciel (mentions légales, licences, reçus) : la société SOLTIE SARL
  // liaisons avec la DGI du Bénin : renseignées seulement après l'accord et l'accès technique de la DGI (voir Paramètres › Liaison DGI)
  dgi: { eservices: "", ebilan: "", ifu: "", textes: "" },
  // accès sans licence (nexacompta.app/controle et /evaluation) : empreintes des codes remis à la DGI et aux experts-comptables
  // (les codes eux-mêmes ne sont pas dans le logiciel) ; la valeur dit qui entre
  controleCodes: { "91f7b21e55fec8c82c80095c2cdb7fd92cf8f88c01315c4174bac0f8e18249a6": "dgi", "d853733b63040a90f04a6fe564b4d715f92d769ea05abab6ecc65bfc15a64e16": "expert" },
  editeur: { nom: "SOLTIE SARL (Société de Logiciels et Technologies pour Industries et Entreprises)", forme: "SARL au capital de 1 000 000 FCFA", rccm: "RB/COT/26 B 45121", ifu: "3202645276022", adresse: "Parcelle XA, Maison François Tokpo, Îlot 6243, Gbodjètin, 12e arrondissement, Cotonou, Bénin" },
  // pages publiques (nexacompta.app, hébergé par Cloudflare Pages depuis le dépôt des téléchargements)
  confidentialite: "https://nexacompta.app/confidentialite.html",
  cgu: "https://nexacompta.app/cgu.html",
  // clé(s) PUBLIQUE(S) qui signent les licences : toute licence signée par une autre clé est refusée (vide = pas encore fixée ; remplie par : node outils/cles.mjs)
  licenceCles: ["jRh9sXCDvtS0TeiNeIUFkz2gukKiUWaCvXh9AaZFjG0="],
  // clé publique de SECOURS des mises à jour : sa clé privée, gardée hors ligne, permet de publier si la clé principale est perdue ou volée (node outils/cles.mjs)
  majCleSecours: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEtiNkqwQvXfvoOt5BJWidRNduJLA1eXHFMLthurwU0Lc5EmgyQ05SpKfm78gjzbtFscYAEoFLDr4Ips8kLoA4qw==",
  // clé publique des mises à jour automatiques (la clé privée est dans le secret GitHub NEXA_MAJ_SIGNATURE)
  majCle: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAELQpCbbu6e1duTaJ0TF430978LyNtfyzjQx+hXtQK0kW7EZFIeK3QiZAbT/mshAJqsV+dW5UX+G8Fn8TKXe4o/w==",
};
window.NEXA_CONFIG.publie = true;

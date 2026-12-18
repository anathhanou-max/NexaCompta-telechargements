/* NexaCompta — configuration du service en ligne.
 * Seules l'URL du projet et la clé PUBLIQUE (publishable) vont ici : elles sont faites pour être
 * publiées, la sécurité est assurée par les règles RLS et les fonctions de la base.
 * Ne mettez JAMAIS ici la clé secrète (sb_secret_…), le mot de passe de la base ni un jeton d'accès.
 * Pour utiliser votre propre serveur Node (server/server.js) au lieu de Supabase, videz supabaseUrl.
 */
window.NEXA_CONFIG = {
  // dépôt GitHub PUBLIC où sont publiées les versions (installateurs Windows, APK) : c'est là que l'application cherche ses mises à jour
  depotVersions: "anathhanou-max/NexaCompta-telechargements",
  adminEmails: ["anath.hanou@gmail.com"],
  // numéro de l'attestation d'homologation DGI du système de facturation (CGI art. 482) : vide tant qu'elle n'est pas délivrée ; la production e-MECeF reste fermée
  sfeHomologation: "",
  supabaseUrl: "https://selqzxmwjnaxdtvxatzd.supabase.co",
  supabaseKey: "sb_publishable_VWjCWaCKBM0xr8iTHp7RmQ_wZ_h1Sqc",
  // clé PUBLIQUE FedaPay (le paiement est créé côté serveur avec la clé secrète, stockée en secret Supabase)
  fedapayPublicKey: "pk_live_T_tEO5xoP6RFtPkHfAGYZtjR",
  // contact affiché pour les licences et les devis (laisser vide pour masquer)
  contactEmail: "anath.hanou@gmail.com",
  contactTel: "+229 01 63 15 78 94",
  // éditeur du logiciel (mentions légales, licences, reçus) : entreprise individuelle de HANOU Anath Esaï
  editeur: { nom: "SoluMat PRO", forme: "Entreprise individuelle (HANOU Anath Esaï)", rccm: "RB/PKO/25 A 26136", ifu: "0202346974811", adresse: "Dokparou, 3e arrondissement, Parakou, Bénin" },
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

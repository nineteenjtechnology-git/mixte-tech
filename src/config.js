// Seul fichier à modifier avant la mise en ligne (il n'est pas compilé : modifiez-le directement dans public/).
// Aucune clé secrète ici. Seule la clé PUBLIQUE (anon) de Supabase est admise, jamais la clé d'administration (service_role).
window.MIXTE_CONFIG = {
  // 'demo'     : données gardées dans le navigateur, pour présenter et recetter le site sans serveur.
  // 'supabase' : production (renseignez supabaseUrl et supabaseAnonKey).
  mode: 'demo',
  supabaseUrl: '',
  supabaseAnonKey: '',
  // CAPTCHA gratuit Cloudflare Turnstile : clé de site (publique). Laisser vide pour ne pas l'afficher.
  turnstileSiteKey: '',
  googleAuth: true,
  maxUploadMb: 5,
  organizer: { name: '', email: '', phone: '', whatsapp: '', address: '' },
  // Dates affichées sur le site public quand mode = 'demo' (en production, elles viennent de la base).
  // Format ISO, par exemple '2027-02-14T09:00:00Z', ou texte libre.
  dates: { registrationOpens: '', registrationCloses: '', test: '', testEnds: '', makeup: '', results: '', training: '' },
  // Panels en visioconférence (lien d'un outil externe) et prospectus à télécharger, affichés sur la page Calendrier.
  panels: [],     // [{ date: '2027-02-20T15:00:00Z', title: 'Panel : le numérique ivoirien', link: 'https://…' }]
  flyers: [],     // [{ title: 'Prospectus (PDF)', url: '/prospectus.pdf' }]
  announcements: [],
};

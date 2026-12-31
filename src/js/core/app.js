// État partagé de l'application (rempli au démarrage par boot.js).
export const app = { cfg: window.MIXTE_CONFIG || {}, api: null, session: null, shell: '' };
export const isDemo = () => app.cfg.mode !== 'supabase';
export const HOME = { participant: '/app/', delegate: '/delegue/' };
export const homeFor = (role) => HOME[role] || '/admin/';
export const STAFF = ['registration_manager', 'activity_manager', 'content_manager', 'auditor', 'admin', 'super_admin'];
export const ROLE_LABEL = { participant: 'Participant', delegate: 'Délégué', registration_manager: 'Responsable des inscriptions',
  activity_manager: 'Responsable des activités', content_manager: 'Responsable du contenu', auditor: 'Auditeur', admin: 'Administrateur', super_admin: 'Super administrateur' };
export const has = (...roles) => roles.includes(app.session?.role);

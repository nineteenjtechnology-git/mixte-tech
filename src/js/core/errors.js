// Les fonctions serveur renvoient des codes "mt:..." ; l'interface les traduit en messages clairs et neutres.
const M = {
  forbidden: 'Vous n’avez pas accès à cette action.', no_edition: 'Aucune édition n’est ouverte pour le moment.',
  registration_closed: 'Les inscriptions sont closes.', profile_incomplete: 'Complétez d’abord votre profil.',
  charter_required: 'Acceptez d’abord la charte d’égalité.', already_in_team: 'Vous faites déjà partie d’une équipe.',
  invalid_name: 'Le nom de l’équipe doit compter entre 3 et 40 caractères.', name_taken: 'Ce nom d’équipe est déjà pris. Choisissez-en un autre.',
  no_team: 'Vous n’avez pas encore d’équipe.', team_locked: 'Les équipes sont verrouillées. Il faut passer par l’organisation.',
  cannot_remove_captain: 'Le capitaine ne peut pas se retirer lui-même. Dissolvez l’équipe ou quittez-la.', not_member: 'Cette personne ne fait pas partie de l’équipe.',
  invalid_code: 'Code invalide ou inactif. Vérifiez-le et réessayez.', team_full: 'Cette équipe est complète.',
  too_many_attempts: 'Trop d’essais. Réessayez dans quelques minutes.',
  gender_locked: 'Le genre ne peut plus être modifié. Contactez l’organisation.', minor_locked: 'Cette information ne peut plus être modifiée. Contactez l’organisation.',
  activity_unavailable: 'Cette activité n’est pas disponible.', not_open: 'Le test n’est pas ouvert pour vous en ce moment.',
  attempts_exhausted: 'Vous avez utilisé toutes vos tentatives.', bank_too_small: 'La banque de questions est trop petite pour ce tirage (au moins trois fois le nombre de questions de chaque niveau).',
  settings_locked: 'Les réglages sont verrouillés après l’ouverture de l’activité.', activity_incomplete: 'Renseignez l’ouverture, la fermeture, la session principale et la composition du tirage.',
  invalid_state: 'Cette action n’est pas possible dans l’état actuel.', same_reviewer: 'Le relecteur doit être une autre personne que l’auteur.',
  question_in_use: 'Cette question a déjà été tirée dans une tentative : elle ne peut plus être modifiée.', invalid_choices: 'Une question compte de 2 à 6 réponses, dont une seule bonne.',
  reason_required: 'Indiquez un motif (5 caractères au moins).', checks_required: 'Les trois vérifications (éligibilité, charte, fraude) sont obligatoires pour retenir une équipe.',
  selection_full: 'Le nombre d’équipes retenues est atteint.', results_not_computed: 'Calculez d’abord le classement.',
  attempts_in_progress: 'Des tentatives sont encore en cours.', not_selected: 'Cette étape s’ouvre aux équipes sélectionnées.',
  not_required: 'Ce document n’est pas demandé.', invalid_path: 'Fichier refusé.', file_missing: 'Le fichier n’a pas été reçu. Réessayez.',
  already_validated: 'Ce document est déjà validé.', not_enough_flyers: 'Vous ne pouvez pas déclarer plus de prospectus que votre stock.',
  invalid_quantity: 'Indiquez une quantité supérieure à zéro.', invalid_date: 'La date n’est pas valable.',
  no_institution: 'Aucune université n’est rattachée à votre compte. Contactez l’organisation.', last_super_admin: 'Il doit rester au moins un super administrateur.',
  institution_required: 'Choisissez une université pour un délégué.', no_makeup_slot: 'Définissez d’abord un créneau de rattrapage dans l’activité.',
  rank_order: 'Décidez d’abord les équipes mieux classées : les équipes sont retenues dans l’ordre du classement.',
  must_select: 'Cette équipe passe les trois vérifications et une place est disponible : elle doit être validée.',
  invalid_duration: 'La durée maximale d’une tentative est de 2 h.',
  json_invalid: 'Le fichier n’est pas un JSON valable : attendu, un tableau de questions.', not_found: 'Élément introuvable.', activity_closed: 'Les résultats sont publiés : l’activité est close.', invalid_decision: 'Décision non valable.',
  status_via_function: 'Utilisez le bouton Publier.', invalid_level: 'Niveau non valable.', invalid_institution: 'Établissement non valable.', invalid_locality: 'Commune non valable.',
};
const SLOT = { F: 'Il ne reste plus de place pour une fille dans cette équipe.', M: 'Il ne reste plus de place pour un garçon dans cette équipe.' };
export const joinMessage = (r) => (r.error === 'no_slot_for_gender' ? SLOT[r.gender] : M[r.error] || 'Impossible de rejoindre cette équipe.');
const IMPORT = { same_author_reviewer: 'l’auteur et le relecteur sont la même personne', author_or_reviewer_missing: 'auteur ou relecteur manquant', format: 'format non valable', empty: 'fichier vide' };
export function explain(err) {
  const msg = String(err?.message || err || '');
  const code = /mt:([a-z_]+)(?::(\d+):([a-z_]+))?/.exec(msg);
  if (code) {
    if (code[1] === 'import_invalid') return code[2] === '0' ? 'Import refusé : fichier vide.' : `Import refusé, élément ${code[2]} : ${IMPORT[code[3]] || 'non valable'}. Rien n’a été importé.`;
    return M[code[1]] || 'Action impossible pour le moment.';
  }
  if (/invalid login credentials/i.test(msg)) return 'E-mail ou mot de passe incorrect.';
  if (/email not confirmed/i.test(msg)) return 'Confirmez d’abord votre e-mail avec le lien que nous vous avons envoyé.';
  if (/rate limit|too many|over_.*_rate/i.test(msg)) return 'Trop de demandes. Réessayez dans quelques minutes.';
  if (/password should be|weak_password/i.test(msg)) return 'Mot de passe trop faible : 10 caractères minimum.';
  if (/invalid totp|mfa|challenge/i.test(msg)) return 'Code incorrect ou expiré. Réessayez avec le code actuel de votre application.';
  if (/captcha/i.test(msg)) return 'La vérification anti-robots a échoué. Réessayez.';
  if (/failed to fetch|networkerror|load failed|network request/i.test(msg)) return 'Connexion indisponible. Vérifiez votre réseau et réessayez.';
  if (/row-level security|permission denied|jwt/i.test(msg)) return 'Vous n’avez pas accès à cette action. Reconnectez-vous si le problème continue.';
  return 'Une erreur est survenue. Réessayez dans un instant.';
}

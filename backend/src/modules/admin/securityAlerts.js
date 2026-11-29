// ─── Alertes de sécurité automatiques (binôme 4) ─────────
// Détecte les comportements anormaux à partir des données existantes
// (aucun modèle modifié, on ne fait que LIRE les collections) :
//   - RAFALE_SIGNALEMENTS : une déclaration reçoit beaucoup de signalements en peu de temps
//   - SIGNALEUR_EXCESSIF  : un compte envoie beaucoup de signalements sur la période
//   - SIGNALEUR_PEU_FIABLE : un compte dont la plupart des signalements ont été rejetés
//   - COMPTES_EN_SERIE    : beaucoup de comptes créés en quelques minutes (faux comptes ?)
//   - MASQUAGE_AUTO       : déclarations masquées automatiquement, à vérifier par un admin
// Les admins sont prévenus par notification (une seule fois par alerte et par 24 h).

import mongoose from 'mongoose';

import Signalement from '../../models/Signalement.js';
import Utilisateur from '../../models/Utilisateur.js';
import JournalAudit from '../../models/JournalAudit.js';
import Notification from '../../models/Notification.js';
import logger from '../../errors/logging/logger.js';
import { Role, StatutSignalement } from '../../models/enums.js';
import { publier } from './liveEvents.js';

// Réglages par défaut (un admin peut les ajuster dans la requête)
export const REGLAGES_PAR_DEFAUT = Object.freeze({
  heures: 24,          // période analysée
  fenetreMinutes: 10,  // taille de la fenêtre pour les « rafales »
  seuilRafale: 3,      // signalements sur UNE déclaration dans la fenêtre
  seuilComptes: 5,     // comptes créés dans la fenêtre
  seuilSignaleur: 8,   // signalements d'UN compte sur la période
  seuilRejets: 3       // signalements rejetés (et au moins 50 % du total)
});

export const Gravite = Object.freeze({ HAUTE: 'HAUTE', MOYENNE: 'MOYENNE', BASSE: 'BASSE' });
const ORDRE_GRAVITE = { HAUTE: 0, MOYENNE: 1, BASSE: 2 };

const LIMITE_LIGNES = 5000; // garde-fou : on n'analyse jamais plus de 5000 lignes

// On n'affiche jamais un email en entier dans une alerte : li***@gmail.com
export const masquerEmail = (email = '') => {
  const [nom, domaine] = email.split('@');
  if (!domaine) return '***';
  return `${nom.slice(0, 2)}***@${domaine}`;
};

// Fenêtre glissante : plus grand nombre d'éléments (triés par date) tenant
// dans `fenetreMs`. Renvoie { nb, debut, fin, elements }.
const plusGrandeRafale = (elements, fenetreMs) => {
  let meilleur = { nb: 0, debut: null, fin: null, elements: [] };
  let gauche = 0;
  for (let droite = 0; droite < elements.length; droite++) {
    while (elements[droite].createdAt - elements[gauche].createdAt > fenetreMs) gauche++;
    const nb = droite - gauche + 1;
    if (nb > meilleur.nb) {
      meilleur = {
        nb,
        debut: elements[gauche].createdAt,
        fin: elements[droite].createdAt,
        elements: elements.slice(gauche, droite + 1)
      };
    }
  }
  return meilleur;
};

const grouperPar = (liste, cle) => {
  const groupes = new Map();
  for (const el of liste) {
    const k = String(el[cle]);
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k).push(el);
  }
  return groupes;
};

// ─── Analyse complète ────────────────────────────────────
export const detecterAlertes = async (reglagesDemandes = {}) => {
  const r = { ...REGLAGES_PAR_DEFAUT, ...reglagesDemandes };
  const maintenant = new Date();
  const debut = new Date(maintenant.getTime() - r.heures * 3600 * 1000);
  const fenetreMs = r.fenetreMinutes * 60 * 1000;
  const alertes = [];

  // Les 4 lectures sont indépendantes : on les lance en même temps
  const [signalements, comptes, masquages, fiabilite] = await Promise.all([
    Signalement.find({ createdAt: { $gte: debut } })
      .select('declarationId auteurId createdAt')
      .sort({ createdAt: 1 })
      .limit(LIMITE_LIGNES)
      .lean(),
    Utilisateur.find({ createdAt: { $gte: debut } })
      .select('email createdAt')
      .sort({ createdAt: 1 })
      .limit(LIMITE_LIGNES)
      .lean(),
    JournalAudit.find({ action: 'AUTO_HIDE', createdAt: { $gte: debut } })
      .select('entiteId details createdAt')
      .lean(),
    // Fiabilité sur tout l'historique : total et rejetés par auteur
    Signalement.aggregate([
      {
        $group: {
          _id: '$auteurId',
          total: { $sum: 1 },
          rejetes: { $sum: { $cond: [{ $eq: ['$statut', StatutSignalement.REJETE] }, 1, 0] } }
        }
      },
      { $match: { rejetes: { $gte: r.seuilRejets } } }
    ])
  ]);

  // 1. Rafale de signalements sur une même déclaration
  for (const [declarationId, liste] of grouperPar(signalements, 'declarationId')) {
    const rafale = plusGrandeRafale(liste, fenetreMs);
    if (rafale.nb >= r.seuilRafale) {
      alertes.push({
        code: 'RAFALE_SIGNALEMENTS',
        gravite: Gravite.HAUTE,
        entite: { type: 'Declaration', id: declarationId },
        details: {
          nbSignalements: rafale.nb,
          nbAuteurs: new Set(rafale.elements.map((s) => String(s.auteurId))).size,
          fenetreMinutes: r.fenetreMinutes,
          debut: rafale.debut,
          fin: rafale.fin
        }
      });
    }
  }

  // 2. Compte qui signale énormément sur la période
  for (const [auteurId, liste] of grouperPar(signalements, 'auteurId')) {
    if (liste.length >= r.seuilSignaleur) {
      alertes.push({
        code: 'SIGNALEUR_EXCESSIF',
        gravite: Gravite.MOYENNE,
        entite: { type: 'Utilisateur', id: auteurId },
        details: {
          nbSignalements: liste.length,
          nbDeclarations: new Set(liste.map((s) => String(s.declarationId))).size,
          heures: r.heures
        }
      });
    }
  }

  // 3. Compte peu fiable : au moins seuilRejets rejets ET au moins 50 % de rejets
  for (const f of fiabilite) {
    if (f.rejetes / f.total >= 0.5) {
      alertes.push({
        code: 'SIGNALEUR_PEU_FIABLE',
        gravite: Gravite.MOYENNE,
        entite: { type: 'Utilisateur', id: String(f._id) },
        details: {
          signalementsRejetes: f.rejetes,
          signalementsTotal: f.total,
          tauxRejet: Math.round((f.rejetes / f.total) * 100)
        }
      });
    }
  }

  // 4. Comptes créés en série
  const serie = plusGrandeRafale(comptes, fenetreMs);
  if (serie.nb >= r.seuilComptes) {
    const domaines = {};
    for (const c of serie.elements) {
      const d = (c.email || '').split('@')[1] || '?';
      domaines[d] = (domaines[d] || 0) + 1;
    }
    alertes.push({
      code: 'COMPTES_EN_SERIE',
      gravite: Gravite.HAUTE,
      // Le 1er compte de la série sert d'identifiant à l'alerte
      entite: { type: 'Utilisateur', id: String(serie.elements[0]._id) },
      details: {
        nbComptes: serie.nb,
        fenetreMinutes: r.fenetreMinutes,
        debut: serie.debut,
        fin: serie.fin,
        domaines,
        comptes: serie.elements.map((c) => ({ id: c._id, email: masquerEmail(c.email) }))
      }
    });
  }

  // 5. Masquages automatiques à vérifier
  for (const m of masquages) {
    alertes.push({
      code: 'MASQUAGE_AUTO',
      gravite: Gravite.BASSE,
      entite: { type: 'Declaration', id: String(m.entiteId) },
      details: { nbSignalements: m.details?.nbSignalements ?? null, masqueeLe: m.createdAt }
    });
  }

  // Ajoute le nom des comptes concernés (jamais l'email complet)
  const idsUtilisateurs = alertes
    .filter((a) => a.entite.type === 'Utilisateur' && a.code !== 'COMPTES_EN_SERIE')
    .map((a) => a.entite.id);
  if (idsUtilisateurs.length > 0) {
    const users = await Utilisateur.find({ _id: { $in: idsUtilisateurs } })
      .select('nom prenom email role')
      .lean();
    const parId = new Map(users.map((u) => [String(u._id), u]));
    for (const a of alertes) {
      const u = parId.get(a.entite.id);
      if (u) a.entite.resume = { nom: `${u.prenom} ${u.nom}`, email: masquerEmail(u.email), role: u.role };
    }
  }

  alertes.sort((a, b) => ORDRE_GRAVITE[a.gravite] - ORDRE_GRAVITE[b.gravite]);

  return {
    periode: { debut, fin: maintenant, heures: r.heures },
    reglages: r,
    resume: {
      total: alertes.length,
      haute: alertes.filter((a) => a.gravite === Gravite.HAUTE).length,
      moyenne: alertes.filter((a) => a.gravite === Gravite.MOYENNE).length,
      basse: alertes.filter((a) => a.gravite === Gravite.BASSE).length
    },
    alertes
  };
};

// ─── Notification des admins ─────────────────────────────
// Les notifications des utilisateurs sont enregistrées en français (règle de l'équipe).
const TEXTES_NOTIF = {
  RAFALE_SIGNALEMENTS: (d) => [
    'Alerte : rafale de signalements',
    `Une déclaration a reçu ${d.nbSignalements} signalements en ${d.fenetreMinutes} minutes (${d.nbAuteurs} comptes). Possible campagne de faux signalements.`
  ],
  SIGNALEUR_EXCESSIF: (d) => [
    'Alerte : compte qui signale beaucoup',
    `Un compte a envoyé ${d.nbSignalements} signalements en ${d.heures} heures.`
  ],
  SIGNALEUR_PEU_FIABLE: (d) => [
    'Alerte : signaleur peu fiable',
    `Un compte a ${d.signalementsRejetes} signalements rejetés sur ${d.signalementsTotal} (${d.tauxRejet} %).`
  ],
  COMPTES_EN_SERIE: (d) => [
    'Alerte : comptes créés en série',
    `${d.nbComptes} comptes ont été créés en ${d.fenetreMinutes} minutes. Possibles faux comptes.`
  ]
  // MASQUAGE_AUTO : gravité basse, déjà notifié au déclarant -> pas de notification admin
};

const UN_JOUR = 24 * 3600 * 1000;

// Envoie une notification à chaque admin pour les alertes NOUVELLES
// (pas déjà notifiées dans les 24 dernières heures). Renvoie le nombre d'alertes notifiées.
export const notifierAdmins = async (alertes) => {
  const aNotifier = alertes.filter((a) => TEXTES_NOTIF[a.code]);
  if (aNotifier.length === 0) return 0;

  const admins = await Utilisateur.find({ role: { $in: [Role.ADMIN, Role.SUPER_ADMIN] } })
    .select('_id')
    .lean();
  if (admins.length === 0) return 0;

  let nbNotifiees = 0;
  for (const alerte of aNotifier) {
    const type = `ALERTE_${alerte.code}`;
    const referenceId = new mongoose.Types.ObjectId(alerte.entite.id);

    const dejaNotifiee = await Notification.exists({
      type,
      referenceId,
      createdAt: { $gte: new Date(Date.now() - UN_JOUR) }
    });
    if (dejaNotifiee) continue;

    const [titre, contenu] = TEXTES_NOTIF[alerte.code](alerte.details);
    await Notification.insertMany(
      admins.map((a) => ({
        destinataireId: a._id,
        type,
        titre,
        contenu,
        referenceId,
        referenceType: alerte.entite.type
      }))
    );

    // Trace dans le journal d'audit (acteurId null = détecté par le système)
    await JournalAudit.create({
      acteurId: null,
      action: 'SECURITY_ALERT',
      typeEntite: alerte.entite.type,
      entiteId: referenceId,
      details: { code: alerte.code, gravite: alerte.gravite, ...alerte.details }
    });

    // Temps réel : l'alerte apparaît aussitôt sur le tableau de bord
    publier('ALERTE_SECURITE', {
      code: alerte.code,
      gravite: alerte.gravite,
      entite: { type: alerte.entite.type, id: alerte.entite.id },
      titre
    });

    nbNotifiees++;
  }
  return nbNotifiees;
};

// Analyse + notification, utilisée par la surveillance automatique
export const analyserEtNotifier = async (reglages = {}) => {
  const resultat = await detecterAlertes(reglages);
  const notifiees = await notifierAdmins(resultat.alertes);
  return { ...resultat, notifiees };
};

// Lancée après chaque signalement : ne doit JAMAIS faire échouer le signalement
export const verifierEnArrierePlan = () => {
  analyserEtNotifier({ heures: 1 }).catch((err) =>
    logger.error({ err: err.message }, 'Analyse de sécurité impossible')
  );
};

// ─── Surveillance automatique (toutes les 15 minutes) ────
let surveillance = null;
export const demarrerSurveillance = (intervalleMinutes = 15) => {
  if (surveillance || process.env.NODE_ENV === 'test') return;
  surveillance = setInterval(() => {
    // Rien à faire tant que la base n'est pas connectée
    if (mongoose.connection.readyState !== 1) return;
    analyserEtNotifier().catch((err) =>
      logger.error({ err: err.message }, 'Surveillance de sécurité impossible')
    );
  }, intervalleMinutes * 60 * 1000);
  surveillance.unref(); // n'empêche pas le serveur de s'arrêter
};

// ─── Tableau de bord admin en temps réel (binôme 4) ──────
// Technologie : Server-Sent Events (SSE), un standard du web.
// L'admin ouvre GET /api/admin/live : la connexion reste ouverte et le serveur
// lui « pousse » chaque événement dès qu'il se produit (sans recharger, sans librairie).
//
// Événements envoyés :
//   ETAT                 : compteurs du tableau de bord (à la connexion puis toutes les 60 s)
//   NOUVEAU_SIGNALEMENT  : un utilisateur vient de signaler une déclaration
//   MASQUAGE_AUTO        : une déclaration vient d'être masquée automatiquement
//   SIGNALEMENT_TRAITE / SIGNALEMENT_REJETE : un admin a traité un signalement
//   MODERATION_GROUPEE   : un admin a masqué ou supprimé des déclarations (bulk-action)
//   ALERTE_SECURITE      : une alerte de sécurité vient d'être détectée
//
// Sécurité :
//   - réservé aux ADMIN / SUPER_ADMIN (même contrôle que les autres routes admin) ;
//   - aucune donnée personnelle dans les événements (pas de nom, pas d'email) ;
//   - 20 connexions maximum en même temps (anti-saturation) ;
//   - la connexion est coupée au bout de 60 minutes (le token JWT expire après 1 h).

import Signalement from '../../models/Signalement.js';
import Declaration from '../../models/Declaration.js';
import logger from '../../errors/logging/logger.js';
import { StatutSignalement, StatutDeclaration } from '../../models/enums.js';

const MAX_CONNEXIONS = 20;
const DUREE_MAX_MS = 60 * 60 * 1000;
const BATTEMENT_MS = 25 * 1000; // commentaire vide régulier : garde la connexion ouverte
const ETAT_MS = 60 * 1000;

const clients = new Set();
let numeroEvenement = 0;

export const nbConnexions = () => clients.size;

const ecrire = (res, type, data) => {
  numeroEvenement++;
  res.write(`id: ${numeroEvenement}\nevent: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
};

// Envoie un événement à tous les admins connectés (ne lève jamais d'erreur)
export const publier = (type, data = {}) => {
  if (clients.size === 0) return;
  const evenement = { ...data, date: new Date().toISOString() };
  for (const client of clients) {
    try {
      ecrire(client.res, type, evenement);
    } catch (err) {
      logger.warn({ err: err.message }, 'Envoi temps réel impossible');
    }
  }
};

// Compteurs du tableau de bord
export const calculerEtat = async () => {
  const [signalementsOuverts, declarationsEnAttente, declarationsMasquees] = await Promise.all([
    Signalement.countDocuments({ statut: { $nin: [StatutSignalement.TRAITE, StatutSignalement.REJETE] } }),
    Declaration.countDocuments({ statut: StatutDeclaration.EN_ATTENTE, isDeleted: false }),
    Declaration.countDocuments({ statut: StatutDeclaration.MASQUEE, isDeleted: false })
  ]);
  return {
    signalementsOuverts,
    declarationsEnAttente,
    declarationsMasquees,
    adminsConnectesEnDirect: clients.size,
    date: new Date().toISOString()
  };
};

// Ouvre le flux pour un admin. Renvoie false si la limite de connexions est atteinte.
export const ouvrirFlux = async (req, res) => {
  if (clients.size >= MAX_CONNEXIONS) return false;

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write('retry: 5000\n\n'); // en cas de coupure, le client se reconnecte après 5 s

  const client = { res, adminId: String(req.user._id) };
  clients.add(client);

  const envoyerEtat = async () => {
    try {
      ecrire(res, 'ETAT', await calculerEtat());
    } catch (err) {
      logger.warn({ err: err.message }, 'Calcul de l\'état temps réel impossible');
    }
  };

  ecrire(res, 'CONNECTE', {
    message: 'Connecté au tableau de bord en temps réel',
    dureeMaxMinutes: DUREE_MAX_MS / 60000
  });
  await envoyerEtat();

  const battement = setInterval(() => res.write(': ping\n\n'), BATTEMENT_MS);
  const etat = setInterval(envoyerEtat, ETAT_MS);
  const finSession = setTimeout(() => {
    ecrire(res, 'FIN', { message: 'Session temps réel terminée (60 minutes). Reconnectez-vous.' });
    res.end();
  }, DUREE_MAX_MS);

  const fermer = () => {
    clearInterval(battement);
    clearInterval(etat);
    clearTimeout(finSession);
    clients.delete(client);
  };
  req.on('close', fermer);
  res.on('close', fermer);
  return true;
};


import mongoose from 'mongoose';

import ConflitMatching from '../../models/ConflitMatching.js';
import Correspondance from '../../models/Correspondance.js';
import Declaration from '../../models/Declaration.js';
import JournalAudit from '../../models/JournalAudit.js';

import {
  StatutCorrespondance,
  TypeConflitMatching,
  StatutConflitMatching
} from '../../models/enums.js';

import { calculateMatchScore } from './scoringService.js';
import { getMatchingSettings } from './settingsService.js';
import {
  notifyConflictAutomaticallyResumed,
  notifyConflictNeedsAdministration,
  notifyCorrespondencesCancelledByScore
} from './conflictAutomationService.js';

const PROFILE_FIELDS = 'nomEtablissement lieuResidence moyenTransport';
const SCORE_TOLERANCE = 0.01;

export const getConflictReevaluationDecision = (
  conflictType,
  recalculatedMatches,
  minimumMatchScore
) => {
  const sortedMatches = [...recalculatedMatches]
    .filter((match) => match.score >= minimumMatchScore)
    .sort((a, b) => b.score - a.score);
  const bestMatch = sortedMatches[0] || null;

  if (!bestMatch) {
    return {
      shouldResumeProposals: false,
      allBelowThreshold: recalculatedMatches.length > 0,
      bestMatch,
      eligibleMatches: sortedMatches
    };
  }

  if (conflictType !== TypeConflitMatching.EGALITE_SCORE) {
    return {
      shouldResumeProposals: false,
      allBelowThreshold: false,
      bestMatch,
      eligibleMatches: sortedMatches
    };
  }

  const equallyScoredMatches = sortedMatches.filter(
    (match) => Math.abs(match.score - bestMatch.score) <= SCORE_TOLERANCE
  );

  return {
    shouldResumeProposals: equallyScoredMatches.length === 1,
    allBelowThreshold: false,
    bestMatch,
    eligibleMatches: sortedMatches
  };
};

/**
 * Convertit une déclaration en objet indépendant du document Mongoose.
 */
const prepareDeclaration = (declaration) => {
  return declaration.toObject();
};

/**
 * Ajoute les réponses complémentaires au texte de la déclaration
 * appartenant au destinataire de chaque demande.
 *
 * La déclaration originale en base n'est jamais modifiée.
 */
const addSupplementaryInformation = (
  declaration,
  informations,
  declarantId
) => {
  const relevantAnswers = informations
    .filter((information) => {
      return (
        typeof information.reponse === 'string' &&
        information.reponse.trim().length > 0 &&
        information.destinataireId?.toString() === declarantId.toString()
      );
    })
    .map((information) => information.reponse.trim());

  if (relevantAnswers.length === 0) {
    return declaration;
  }

  return {
    ...declaration,
    description: [
      declaration.description || '',
      ...relevantAnswers
    ].filter(Boolean).join('. ')
  };
};

/**
 * Recharge une déclaration avec le profil de son déclarant.
 */
const loadDeclaration = async (declarationId) => {
  const declaration = await Declaration.findOne({
    _id: declarationId,
    isDeleted: false
  }).populate('declarantId', PROFILE_FIELDS);

  if (!declaration) {
    throw new Error(
      `Déclaration introuvable : ${declarationId}`
    );
  }

  if (!declaration.declarantId) {
    throw new Error(
      `Déclarant introuvable : ${declarationId}`
    );
  }

  return declaration;
};

/**
 * Relance le calcul des correspondances d'un conflit.
 *
 * Important :
 * - aucune réponse utilisateur n'est supprimée ;
 * - aucun statut de correspondance n'est automatiquement validé ;
 * - une égalité est clôturée si le recalcul produit une proposition unique
 *   au-dessus du seuil minimal ;
 * - les désaccords des déclarants ne sont jamais résolus par le score seul.
 * - les réponses complémentaires influencent le texte NLP.
 */
export const relaunchConflictMatching = async (
  conflictId,
  adminId = null,
  motif,
  { automatic = false } = {}
) => {
  if (!mongoose.isValidObjectId(conflictId)) {
    throw new Error('Identifiant de conflit invalide.');
  }

  if (adminId && !mongoose.isValidObjectId(adminId)) {
    throw new Error('Identifiant administrateur invalide.');
  }

  let conflict = await ConflitMatching.findById(conflictId);

  if (!conflict) {
    throw new Error('Conflit introuvable.');
  }

  if (conflict.statut === StatutConflitMatching.RESOLU) {
    throw new Error('Ce conflit est déjà résolu.');
  }
  if (
    !automatic &&
    conflict.statut === StatutConflitMatching.EN_REEVALUATION
  ) {
    throw new Error('Ce conflit est déjà en cours de réévaluation.');
  }

  const informations = conflict.informationsSupplementaires || [];

  if (informations.length === 0) {
    throw new Error(
      'Aucune demande d’information n’est associée à ce conflit.'
    );
  }

  // Une réponse vide ou composée uniquement d'espaces
  // est considérée comme une information non renseignée.
  const pendingInformation = informations.some(
    (information) =>
      typeof information.reponse !== 'string' ||
      !information.reponse.trim()
  );

  if (pendingInformation) {
    throw new Error(
      'Toutes les demandes d’informations doivent recevoir une réponse avant la relance.'
    );
  }

  if (
    !Array.isArray(conflict.correspondanceIds) ||
    conflict.correspondanceIds.length === 0
  ) {
    throw new Error(
      'Ce conflit ne contient aucune correspondance à recalculer.'
    );
  }

  if (automatic) {
    conflict = await ConflitMatching.findOneAndUpdate(
      {
        _id: conflictId,
        statut: StatutConflitMatching.INFORMATIONS_DEMANDEES
      },
      { $set: { statut: StatutConflitMatching.EN_REEVALUATION } },
      { new: true }
    );

    if (!conflict) {
      return {
        success: true,
        conflictId,
        skipped: true,
        message: 'La réévaluation automatique est déjà en cours ou terminée.'
      };
    }
  }

  const recalculatedMatches = [];
  const cancelledMatches = [];
  let settings;

  try {
    settings = await getMatchingSettings();

    // Recalculate all candidates before changing any correspondence status.
    for (const correspondenceId of conflict.correspondanceIds) {
      const correspondence = await Correspondance.findById(
        correspondenceId
      );

      if (!correspondence) {
        throw new Error(
          `Correspondance introuvable : ${correspondenceId}`
        );
      }

      if (correspondence.statut === StatutCorrespondance.ANNULEE) {
        if (correspondence.score < settings.minimumMatchScore) {
          cancelledMatches.push({
            correspondence,
            score: correspondence.score
          });
        }
        continue;
      }

      const lostDocument = await loadDeclaration(
        correspondence.declarationPerdueId
      );

      const foundDocument = await loadDeclaration(
        correspondence.declarationTrouveeId
      );

      const lostDeclarantId = lostDocument.declarantId._id;
      const foundDeclarantId = foundDocument.declarantId._id;

      let lost = prepareDeclaration(lostDocument);
      let found = prepareDeclaration(foundDocument);

      lost = addSupplementaryInformation(
        lost,
        informations,
        lostDeclarantId
      );
      found = addSupplementaryInformation(
        found,
        informations,
        foundDeclarantId
      );

      const scoreResult = await calculateMatchScore(lost, found, settings);
      const score = Number(scoreResult.score);

      if (!Number.isFinite(score) || score < 0 || score > 100) {
        throw new Error(
          `Score invalide pour la correspondance ${correspondenceId}.`
        );
      }

      recalculatedMatches.push({
        correspondence,
        score,
        methode: scoreResult.method || 'AUTO_NLP',
        confidence: scoreResult.confidence,
        breakdown: scoreResult.breakdown
      });
    }

    for (const match of recalculatedMatches) {
      match.correspondence.score = match.score;
      match.correspondence.methode = match.methode;
      await match.correspondence.save();
    }
  } catch (error) {
    if (automatic) {
      await ConflitMatching.updateOne(
        {
          _id: conflictId,
          statut: StatutConflitMatching.EN_REEVALUATION
        },
        { $set: { statut: StatutConflitMatching.EN_ATTENTE } }
      );
    }

    throw error;
  }

  recalculatedMatches.sort((a, b) => b.score - a.score);

  const decision = getConflictReevaluationDecision(
    conflict.type,
    recalculatedMatches,
    settings.minimumMatchScore
  );
  const belowThresholdMatches = recalculatedMatches.filter(
    (match) => match.score < settings.minimumMatchScore
  );
  cancelledMatches.push(...belowThresholdMatches);
  const bestScore = recalculatedMatches[0]?.score ?? null;
  const equalBestMatches = decision.bestMatch
    ? decision.eligibleMatches.filter(
      (match) =>
        Math.abs(match.score - decision.bestMatch.score) <= SCORE_TOLERANCE
    )
    : [];
  const hasEqualScores = equalBestMatches.length > 1;
  const allCorrespondencesCancelled =
    decision.allBelowThreshold ||
    (
      recalculatedMatches.length === 0 &&
      cancelledMatches.length === conflict.correspondanceIds.length
    );
  const conflictResolved =
    allCorrespondencesCancelled || decision.shouldResumeProposals;
  const cancellableMatches = cancelledMatches.filter(
    (match) => match.correspondence.statut === StatutCorrespondance.EN_CONFLIT
  );

  try {
    if (cancellableMatches.length > 0) {
      await Correspondance.updateMany(
        {
          _id: {
            $in: cancellableMatches.map(
              (match) => match.correspondence._id
            )
          },
          statut: StatutCorrespondance.EN_CONFLIT
        },
        { $set: { statut: StatutCorrespondance.ANNULEE } }
      );
      for (const match of cancellableMatches) {
        match.correspondence.statut = StatutCorrespondance.ANNULEE;
      }
    }

    if (decision.shouldResumeProposals) {
      await Correspondance.updateMany(
        {
          _id: {
            $in: decision.eligibleMatches.map(
              (match) => match.correspondence._id
            )
          },
          statut: StatutCorrespondance.EN_CONFLIT
        },
        { $set: { statut: StatutCorrespondance.PROPOSEE } }
      );
      for (const match of decision.eligibleMatches) {
        if (match.correspondence.statut === StatutCorrespondance.EN_CONFLIT) {
          match.correspondence.statut = StatutCorrespondance.PROPOSEE;
        }
      }
    }

    if (allCorrespondencesCancelled) {
      conflict.statut = StatutConflitMatching.RESOLU;
      conflict.dateResolution = new Date();
      conflict.commentaireResolution =
        decision.allBelowThreshold
          ? 'Toutes les correspondances du conflit sont sous le seuil minimal et ont été annulées automatiquement.'
          : 'Toutes les correspondances du conflit ont déjà été annulées.';
    } else if (decision.shouldResumeProposals) {
      conflict.statut = StatutConflitMatching.RESOLU;
      conflict.dateResolution = new Date();
      conflict.commentaireResolution =
        'Égalité résolue automatiquement après réception des informations. Les déclarants doivent encore prendre leur décision.';
    } else {
      conflict.statut = StatutConflitMatching.EN_ATTENTE;
    }

    if (adminId) {
      conflict.traiteParId = adminId;
    }

    conflict.historiqueRelances.push({
      adminId: adminId || null,
      dateRelance: new Date(),
      motif: motif || (
        automatic
          ? 'Réévaluation automatique après réception des informations'
          : 'Relance du moteur de matching'
      )
    });

    await conflict.save();
  } catch (error) {
    if (automatic) {
      await ConflitMatching.updateOne(
        {
          _id: conflictId,
          statut: StatutConflitMatching.EN_REEVALUATION
        },
        { $set: { statut: StatutConflitMatching.EN_ATTENTE } }
      );
    }

    throw error;
  }

  if (automatic) {
    let auditAction = 'REEVALUATION_AUTOMATIQUE_CONFLIT_A_REVOIR';
    if (allCorrespondencesCancelled) {
      auditAction = 'REEVALUATION_AUTOMATIQUE_CORRESPONDANCES_ANNULEES';
    } else if (decision.shouldResumeProposals) {
      auditAction = 'REEVALUATION_AUTOMATIQUE_CONFLIT_RESOLU';
    }

    await JournalAudit.create({
      acteurId: null,
      action: auditAction,
      typeEntite: 'ConflitMatching',
      entiteId: conflict._id,
      details: {
        bestScore,
        hasEqualScores,
        conflictResolved,
        cancelledCorrespondanceIds: cancelledMatches.map(
          (match) => match.correspondence._id
        ),
        bestCorrespondanceId: decision.bestMatch?.correspondence?._id || null
      }
    });
  }

  await notifyCorrespondencesCancelledByScore(
    conflict,
    cancelledMatches,
    settings.minimumMatchScore
  );

  if (decision.shouldResumeProposals) {
    await notifyConflictAutomaticallyResumed(conflict);
  } else if (!allCorrespondencesCancelled) {
    await notifyConflictNeedsAdministration(conflict);
  }

  let message;
  if (allCorrespondencesCancelled) {
    message = decision.allBelowThreshold
      ? 'Toutes les correspondances sont sous le seuil minimal et ont été annulées. Le conflit est clôturé.'
      : 'Toutes les correspondances ont déjà été annulées. Le conflit est clôturé.';
  } else if (decision.shouldResumeProposals) {
    message =
      'L’égalité est levée. Les correspondances reprennent le parcours normal; aucune décision finale de propriété n’a été prise.';
  } else if (conflict.type === TypeConflitMatching.DESACCORD_UTILISATEURS) {
    message =
      'Les scores ont été recalculés, mais le désaccord des déclarants persiste et nécessite l’administration.';
  } else {
    message = 'Le conflit reste ouvert; une intervention administrative est requise.';
  }

  return {
    success: true,
    conflictId: conflict._id,
    conflictType: conflict.type,
    conflictResolved,
    hasEqualScores,
    bestScore,
    cancelledCorrespondanceIds: cancelledMatches.map(
      (match) => match.correspondence._id
    ),
    bestCorrespondanceId: decision.shouldResumeProposals
      ? decision.bestMatch.correspondence._id
      : null,
    equalBestMatches: equalBestMatches.map((match) => ({
      correspondanceId: match.correspondence._id,
      score: match.score
    })),
    recalculatedMatches: recalculatedMatches.map((match) => ({
      correspondanceId: match.correspondence._id,
      score: match.score,
      confidence: match.confidence,
      methode: match.methode,
      breakdown: match.breakdown,
      statut: match.correspondence.statut
    })),
    message
  };
};

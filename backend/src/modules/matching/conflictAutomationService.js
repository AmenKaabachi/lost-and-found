import Correspondance from '../../models/Correspondance.js';
import ConflitMatching from '../../models/ConflitMatching.js';
import Declaration from '../../models/Declaration.js';
import Notification from '../../models/Notification.js';
import Utilisateur from '../../models/Utilisateur.js';
import {
  Role,
  StatutConflitMatching,
  StatutUtilisateur
} from '../../models/enums.js';

const AUTOMATIC_INFORMATION_QUESTION =
  'Veuillez fournir des informations complémentaires et vérifiables sur l’objet (marque, couleur, signes distinctifs, lieu ou date) afin de clarifier cette correspondance.';

const idString = (value) => {
  const id = value?._id ?? value;
  return id ? id.toString() : null;
};

export const getConflictParticipantIds = async (conflict) => {
  const correspondenceIds = (conflict.correspondanceIds || [])
    .map(idString)
    .filter(Boolean);
  const correspondences = correspondenceIds.length
    ? await Correspondance.find({ _id: { $in: correspondenceIds } })
      .select('declarationPerdueId declarationTrouveeId')
      .lean()
    : [];
  const declarationIds = new Set(
    [
      idString(conflict.declarationPerdueId),
      idString(conflict.declarationTrouveeId),
      ...correspondences.flatMap((correspondence) => [
        idString(correspondence.declarationPerdueId),
        idString(correspondence.declarationTrouveeId)
      ])
    ].filter(Boolean)
  );

  if (declarationIds.size === 0) {
    return [];
  }

  const declarations = await Declaration.find({
    _id: { $in: [...declarationIds] }
  }).select('declarantId').lean();

  return [
    ...new Set(
      declarations
        .map((declaration) => idString(declaration.declarantId))
        .filter(Boolean)
    )
  ];
};

const getAdminIds = async () => {
  const admins = await Utilisateur.find({
    role: { $in: [Role.ADMIN, Role.SUPER_ADMIN] },
    statut: StatutUtilisateur.ACTIF
  }).select('_id').lean();

  return admins.map((admin) => admin._id.toString());
};

const createConflictNotifications = async (
  conflict,
  recipientIds,
  { type, title, content, informationIds = new Map() }
) => {
  const uniqueRecipientIds = [...new Set(recipientIds)].filter(Boolean);
  if (uniqueRecipientIds.length === 0) return;

  await Notification.insertMany(
    uniqueRecipientIds.map((destinataireId) => ({
      destinataireId,
      type,
      titre: title,
      contenu: content,
      referenceId: conflict._id,
      referenceType: 'ConflitMatching',
      informationId: informationIds.get(destinataireId) || null,
      lue: false
    }))
  );
};

export const createAutomaticConflictInformationRequests = async (conflict) => {
  const participantIds = await getConflictParticipantIds(conflict);
  const previouslyAsked = new Set(
    (conflict.informationsSupplementaires || [])
      .map((information) => idString(information.destinataireId))
      .filter(Boolean)
  );
  const newRecipients = participantIds.filter(
    (participantId) => !previouslyAsked.has(participantId)
  );

  for (const destinataireId of newRecipients) {
    conflict.informationsSupplementaires.push({
      demandeParId: null,
      destinataireId,
      question: AUTOMATIC_INFORMATION_QUESTION,
      dateDemande: new Date()
    });
  }

  if (newRecipients.length > 0) {
    conflict.statut = StatutConflitMatching.INFORMATIONS_DEMANDEES;
    await conflict.save();
  }

  const automaticRequests = conflict.informationsSupplementaires.filter(
    (information) =>
      !information.demandeParId &&
      information.question === AUTOMATIC_INFORMATION_QUESTION
  );
  const automaticInformationIds = automaticRequests.map(
    (information) => information._id
  );
  const sentNotifications = automaticInformationIds.length
    ? await Notification.find({
      type: 'INFORMATION_CONFLIT_DEMANDEE',
      referenceId: conflict._id,
      referenceType: 'ConflitMatching',
      informationId: { $in: automaticInformationIds }
    }).select('informationId').lean()
    : [];
  const alreadyNotified = new Set(
    sentNotifications.map((notification) =>
      idString(notification.informationId)
    )
  );
  const requestsToNotify = automaticRequests.filter(
    (information) => !alreadyNotified.has(idString(information._id))
  );

  if (requestsToNotify.length === 0) return newRecipients.length;

  const informationIds = new Map(
    requestsToNotify.map((information) => [
      idString(information.destinataireId),
      information._id
    ])
  );

  await createConflictNotifications(
    conflict,
    requestsToNotify.map((information) =>
      idString(information.destinataireId)
    ),
    {
      type: 'INFORMATION_CONFLIT_DEMANDEE',
      title: 'Information complémentaire demandée',
      content: AUTOMATIC_INFORMATION_QUESTION,
      informationIds
    }
  );

  return newRecipients.length;
};

export const notifyConflictInformationRequested = async (
  conflict,
  information
) => {
  const recipientId = idString(information.destinataireId);
  if (!recipientId) return;

  await createConflictNotifications(conflict, [recipientId], {
    type: 'INFORMATION_CONFLIT_DEMANDEE',
    title: 'Information complémentaire demandée',
    content: information.question,
    informationIds: new Map([[recipientId, information._id]])
  });
};

export const notifyConflictNeedsAdministration = async (conflict) => {
  const [participantIds, adminIds] = await Promise.all([
    getConflictParticipantIds(conflict),
    getAdminIds()
  ]);
  const instructions =
    'Le conflit reste ouvert après réévaluation. Veuillez communiquer avec le bureau de l’administration; le statut de la correspondance devra être mis à jour si nécessaire.';

  await createConflictNotifications(
    conflict,
    [...participantIds, ...adminIds],
    {
      type: 'CONFLIT_INTERVENTION_ADMIN_REQUISE',
      title: 'Intervention administrative requise',
      content: instructions
    }
  );
};

export const notifyConflictAutomaticallyResumed = async (conflict) => {
  const participantIds = await getConflictParticipantIds(conflict);

  await createConflictNotifications(conflict, participantIds, {
    type: 'CONFLIT_REEVALUATION_TERMINEE',
    title: 'Correspondances de nouveau à examiner',
    content:
      'Le recalcul a levé l’égalité. Les correspondances sont de nouveau proposées; les déclarants doivent poursuivre leur décision habituelle. Aucune correspondance n’a été validée ou rejetée automatiquement.'
  });
};

export const notifyCorrespondencesCancelledByScore = async (
  conflict,
  cancelledMatches,
  minimumMatchScore
) => {
  if (cancelledMatches.length === 0) return;

  const [participantIds, adminIds] = await Promise.all([
    getConflictParticipantIds(conflict),
    getAdminIds()
  ]);
  const recipientIds = [...new Set([...participantIds, ...adminIds])];

  for (const match of cancelledMatches) {
    const content =
      `La correspondance a été annulée après réévaluation : son score (${match.score.toFixed(2)}) est inférieur au seuil minimal (${minimumMatchScore}).`;

    await Promise.all(
      recipientIds.map((destinataireId) =>
        Notification.findOneAndUpdate(
          {
            destinataireId,
            referenceId: match.correspondence._id,
            referenceType: 'Correspondance',
            informationId: null,
            type: 'CORRESPONDANCE_ANNULEE_SCORE_INSUFFISANT'
          },
          {
            $setOnInsert: {
              titre: 'Correspondance annulée',
              contenu: content,
              lue: false
            }
          },
          {
            upsert: true,
            new: true,
            setDefaultsOnInsert: true
          }
        )
      )
    );
  }
};

import {
  StatutCorrespondance,
  StatutReponseCorrespondance
} from '../../models/enums.js';

export const getCorrespondenceStatusFromResponses = (
  lostResponse,
  foundResponse
) => {
  const { ACCEPTEE, REFUSEE, INCERTAINE } = StatutReponseCorrespondance;

  if (lostResponse === REFUSEE && foundResponse === REFUSEE) {
    return StatutCorrespondance.REJETEE;
  }

  if (lostResponse === REFUSEE && foundResponse === INCERTAINE) {
    return StatutCorrespondance.ANNULEE;
  }

  if (
    (lostResponse === ACCEPTEE && foundResponse === ACCEPTEE) ||
    (lostResponse === ACCEPTEE && foundResponse === INCERTAINE) ||
    (lostResponse === INCERTAINE && foundResponse === ACCEPTEE)
  ) {
    return StatutCorrespondance.EN_DISCUSSION;
  }

  if (
    (lostResponse === ACCEPTEE && foundResponse === REFUSEE) ||
    (lostResponse === REFUSEE && foundResponse === ACCEPTEE) ||
    (lostResponse === INCERTAINE && foundResponse === REFUSEE)
  ) {
    return StatutCorrespondance.EN_CONFLIT;
  }

  if (lostResponse === INCERTAINE || foundResponse === INCERTAINE) {
    return StatutCorrespondance.INCERTAINE;
  }

  return StatutCorrespondance.EN_ATTENTE_REPONSE;
};

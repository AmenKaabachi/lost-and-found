import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  StatutCorrespondance,
  StatutReponseCorrespondance
} from '../backend/src/models/enums.js';
import {
  getCorrespondenceStatusFromResponses
} from '../backend/src/modules/matching/matchResponseStatus.js';

const { ACCEPTEE, EN_ATTENTE, INCERTAINE, REFUSEE } =
  StatutReponseCorrespondance;
const {
  ANNULEE,
  EN_ATTENTE_REPONSE,
  EN_CONFLIT,
  EN_DISCUSSION,
  INCERTAINE: MATCH_INCERTAINE,
  REJETEE
} = StatutCorrespondance;

const cases = [
  ['both accept', ACCEPTEE, ACCEPTEE, EN_DISCUSSION],
  ['accept and uncertain', ACCEPTEE, INCERTAINE, EN_DISCUSSION],
  ['uncertain and accept', INCERTAINE, ACCEPTEE, EN_DISCUSSION],
  ['uncertain while waiting', INCERTAINE, EN_ATTENTE, MATCH_INCERTAINE],
  ['lost declarant refuses while found declarant is uncertain', REFUSEE, INCERTAINE, ANNULEE],
  ['found declarant refuses while lost declarant is uncertain', INCERTAINE, REFUSEE, EN_CONFLIT],
  ['both refuse', REFUSEE, REFUSEE, REJETEE],
  ['one accepts while the other is still waiting', ACCEPTEE, EN_ATTENTE, EN_ATTENTE_REPONSE]
];

for (const [description, lostResponse, foundResponse, expectedStatus] of cases) {
  test(`correspondence status: ${description}`, () => {
    assert.equal(
      getCorrespondenceStatusFromResponses(lostResponse, foundResponse),
      expectedStatus
    );
  });
}

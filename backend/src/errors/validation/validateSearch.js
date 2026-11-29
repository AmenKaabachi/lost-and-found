// Comme validateRequest (de l'équipe), mais traduit en plus les codes de message
// du module Recherche (ex. 'SEARCH_INVALID_LATITUDE') dans la langue de la requête.
// On ne modifie pas validateRequest.js, qui est partagé par tous les binômes.
import { validateRequest } from './validateRequest.js';
import { searchValidationMessages } from '../localization/searchValidationTranslations.js';

export const validateSearch = (schema, source = 'body') => {
  const validate = validateRequest(schema, source);

  return (req, res, next) => {
    validate(req, res, (err) => {
      if (err?.details) {
        const m = searchValidationMessages(req);
        for (const champ of Object.keys(err.details)) {
          err.details[champ] = err.details[champ].map((msg) => m[msg] || msg);
        }
      }
      next(err);
    });
  };
};

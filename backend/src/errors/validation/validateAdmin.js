// Comme validateRequest (de l'équipe), mais traduit en plus les codes
// de message du binôme 4 (ex. 'INVALID_ID') dans la langue de la requête.
// On ne modifie pas validateRequest.js, qui est partagé par tous les binômes.
import { validateRequest } from "./validateRequest.js";
import { adminValidationMessages } from "../localization/adminValidationTranslations.js";

export const validateAdmin = (schema, source = "body") => {
  const validate = validateRequest(schema, source);

  return (req, res, next) => {
    validate(req, res, (err) => {
      if (err?.details) {
        const m = adminValidationMessages(req);
        for (const champ of Object.keys(err.details)) {
          err.details[champ] = err.details[champ].map((msg) => m[msg] || msg);
        }
      }
      next(err);
    });
  };
};

import JournalAudit from '../../models/JournalAudit.js';
import { sendSuccess } from '../../errors/core/responseHelpers.js';
import { asyncHandler } from '../../errors/middleware/asyncHandler.js';
import { statsAssistantMessages } from '../../errors/localization/statsAssistantTranslations.js';
import { repondreQuestion, Intention } from '../../modules/admin/statsAssistant.js';

// ─── POST /api/admin/stats/ask ───────────────────────────
// Body : { question }
export const ask = asyncHandler(async (req, res) => {
  const m = statsAssistantMessages(req);
  const resultat = await repondreQuestion(req.body.question);

  // Phrase de réponse construite par NOTRE code, dans la langue demandée
  let reponse;
  if (resultat.comprehension.intention === Intention.HORS_SUJET) reponse = m.horsSujet;
  else if (resultat.comprehension.intention === Intention.COMPTER) reponse = m.compter(resultat.resultat);
  else reponse = m.repartition(resultat.resultat);
  if (resultat.resultat?.filtresAppliques?.categorieInconnue) {
    reponse += m.categorieInconnue(resultat.resultat.filtresAppliques.categorieInconnue);
  }

  // Chaque question est tracée (qui, quoi, comment elle a été comprise)
  await JournalAudit.create({
    acteurId: req.user._id,
    action: resultat.tentativeInjectionDetectee ? 'AI_STATS_INJECTION_ATTEMPT' : 'AI_STATS_QUESTION',
    typeEntite: 'Statistiques',
    entiteId: req.user._id,
    details: {
      question: resultat.question,
      intention: resultat.comprehension.intention,
      source: resultat.source,
      total: resultat.resultat?.total ?? null
    }
  });

  sendSuccess(res, { ...resultat, reponse }, m.questionAnswered);
});

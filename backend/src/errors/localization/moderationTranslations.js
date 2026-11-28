// Messages de la modération des déclarations (binôme 4, étape 3) en en / fr / ar.
export const moderationTranslations = {
  en: {
    flaggedFetched: "Flagged declarations retrieved successfully",
    duplicatesFetched: "Possible duplicates retrieved successfully",
    bulkDone: (n) => `Action applied to ${n} declaration(s)`,
    defaultHideReason: "Hidden by an administrator (bulk action)",
    reportClosedDeleted: "Declaration deleted",
    reportClosedHidden: (motif) => `Declaration hidden: ${motif}`,
  },
  fr: {
    flaggedFetched: "Déclarations signalées récupérées avec succès",
    duplicatesFetched: "Doublons possibles récupérés avec succès",
    bulkDone: (n) => `Action appliquée à ${n} déclaration(s)`,
    defaultHideReason: "Masquée par un administrateur (action groupée)",
    reportClosedDeleted: "Déclaration supprimée",
    reportClosedHidden: (motif) => `Déclaration masquée : ${motif}`,
  },
  ar: {
    flaggedFetched: "تم جلب التصريحات المبلغ عنها بنجاح",
    duplicatesFetched: "تم جلب التصريحات المكررة المحتملة بنجاح",
    bulkDone: (n) => `تم تطبيق الإجراء على ${n} تصريح(ات)`,
    defaultHideReason: "تم الإخفاء من طرف مشرف (إجراء جماعي)",
    reportClosedDeleted: "تم حذف التصريح",
    reportClosedHidden: (motif) => `تم إخفاء التصريح: ${motif}`,
  },
};

export const moderationMessages = (req) =>
  moderationTranslations[req.locale] || moderationTranslations.en;

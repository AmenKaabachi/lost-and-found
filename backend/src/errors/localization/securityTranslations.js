// Messages des alertes de sécurité (binôme 4) en en / fr / ar.
export const securityTranslations = {
  en: {
    alertsFetched: (n) => `${n} security alert(s) detected`,
    scanDone: (n, k) => `Scan finished: ${n} alert(s), ${k} new alert(s) sent to the admins`,
    RAFALE_SIGNALEMENTS: (d) => `${d.nbSignalements} reports on this declaration in ${d.fenetreMinutes} minutes (${d.nbAuteurs} accounts)`,
    SIGNALEUR_EXCESSIF: (d) => `This account sent ${d.nbSignalements} reports in ${d.heures} hours`,
    SIGNALEUR_PEU_FIABLE: (d) => `${d.signalementsRejetes} of this account's ${d.signalementsTotal} reports were rejected (${d.tauxRejet}%)`,
    COMPTES_EN_SERIE: (d) => `${d.nbComptes} accounts created in ${d.fenetreMinutes} minutes`,
    MASQUAGE_AUTO: () => 'Declaration hidden automatically, waiting for an admin check'
  },
  fr: {
    alertsFetched: (n) => `${n} alerte(s) de sécurité détectée(s)`,
    scanDone: (n, k) => `Analyse terminée : ${n} alerte(s), ${k} nouvelle(s) alerte(s) envoyée(s) aux admins`,
    RAFALE_SIGNALEMENTS: (d) => `${d.nbSignalements} signalements sur cette déclaration en ${d.fenetreMinutes} minutes (${d.nbAuteurs} comptes)`,
    SIGNALEUR_EXCESSIF: (d) => `Ce compte a envoyé ${d.nbSignalements} signalements en ${d.heures} heures`,
    SIGNALEUR_PEU_FIABLE: (d) => `${d.signalementsRejetes} des ${d.signalementsTotal} signalements de ce compte ont été rejetés (${d.tauxRejet} %)`,
    COMPTES_EN_SERIE: (d) => `${d.nbComptes} comptes créés en ${d.fenetreMinutes} minutes`,
    MASQUAGE_AUTO: () => 'Déclaration masquée automatiquement, en attente de vérification par un admin'
  },
  ar: {
    alertsFetched: (n) => `تم رصد ${n} تنبيه(ات) أمنية`,
    scanDone: (n, k) => `انتهى الفحص: ${n} تنبيه(ات)، تم إرسال ${k} تنبيه(ات) جديدة إلى المشرفين`,
    RAFALE_SIGNALEMENTS: (d) => `${d.nbSignalements} بلاغات على هذا التصريح خلال ${d.fenetreMinutes} دقائق (${d.nbAuteurs} حسابات)`,
    SIGNALEUR_EXCESSIF: (d) => `أرسل هذا الحساب ${d.nbSignalements} بلاغات خلال ${d.heures} ساعة`,
    SIGNALEUR_PEU_FIABLE: (d) => `تم رفض ${d.signalementsRejetes} من أصل ${d.signalementsTotal} بلاغات لهذا الحساب (${d.tauxRejet}%)`,
    COMPTES_EN_SERIE: (d) => `تم إنشاء ${d.nbComptes} حسابات خلال ${d.fenetreMinutes} دقائق`,
    MASQUAGE_AUTO: () => 'تم إخفاء التصريح تلقائياً، في انتظار مراجعة المشرف'
  }
};

export const securityMessages = (req) =>
  securityTranslations[req.locale] || securityTranslations.en;

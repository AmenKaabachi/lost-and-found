// Messages de « mes notifications » (côté utilisateur, binôme 4) en en / fr / ar.
export const userNotificationTranslations = {
  en: {
    invalidId: "Invalid ID format",
    notificationNotFound: "Notification not found",
    myNotificationsFetched: "Your notifications were retrieved successfully",
    markedRead: "Notification marked as read",
    allMarkedRead: (n) => `${n} notification(s) marked as read`,
  },
  fr: {
    invalidId: "Format d'identifiant invalide",
    notificationNotFound: "Notification introuvable",
    myNotificationsFetched: "Vos notifications ont été récupérées",
    markedRead: "Notification marquée comme lue",
    allMarkedRead: (n) => `${n} notification(s) marquée(s) comme lue(s)`,
  },
  ar: {
    invalidId: "صيغة المعرف غير صالحة",
    notificationNotFound: "الإشعار غير موجود",
    myNotificationsFetched: "تم جلب إشعاراتك بنجاح",
    markedRead: "تم تعليم الإشعار كمقروء",
    allMarkedRead: (n) => `تم تعليم ${n} إشعار(ات) كمقروءة`,
  },
};

export const userNotificationMessages = (req) =>
  userNotificationTranslations[req.locale] || userNotificationTranslations.en;

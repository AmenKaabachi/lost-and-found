// Messages de l'assistant statistiques en langage naturel (binôme 4) en en / fr / ar.
// Les réponses sont construites par notre code (jamais par l'IA).
const listeFiltres = (f, t) => {
  const morceaux = [];
  if (f.type) morceaux.push(`${t.type}: ${f.type}`);
  if (f.categorie) morceaux.push(`${t.categorie}: ${f.categorie}`);
  if (f.lieu) morceaux.push(`${t.lieu}: « ${f.lieu} »`);
  if (f.statut) morceaux.push(`${t.statut}: ${f.statut}`);
  if (f.periode?.debut) morceaux.push(`${t.depuis} ${f.periode.debut}`);
  if (f.periode?.fin) morceaux.push(`${t.jusqua} ${f.periode.fin}`);
  return morceaux.length ? ` (${morceaux.join(', ')})` : '';
};

export const statsAssistantTranslations = {
  en: {
    questionAnswered: 'Question answered',
    type: 'type', categorie: 'category', lieu: 'place', statut: 'status', depuis: 'since', jusqua: 'until',
    compter: (r) => `${r.total} declaration(s) match${listeFiltres(r.filtresAppliques, statsAssistantTranslations.en)}.`,
    repartition: (r) => `${r.total} declaration(s), grouped by ${r.groupePar ?? 'category'}${listeFiltres(r.filtresAppliques, statsAssistantTranslations.en)}.`,
    categorieInconnue: (c) => ` Unknown category "${c}": filter ignored.`,
    horsSujet: 'I only answer statistics questions about declarations. Nothing was changed.'
  },
  fr: {
    questionAnswered: 'Réponse à la question',
    type: 'type', categorie: 'catégorie', lieu: 'lieu', statut: 'statut', depuis: 'depuis le', jusqua: "jusqu'au",
    compter: (r) => `${r.total} déclaration(s) correspondent${listeFiltres(r.filtresAppliques, statsAssistantTranslations.fr)}.`,
    repartition: (r) => `${r.total} déclaration(s), regroupées par ${r.groupePar ?? 'categorie'}${listeFiltres(r.filtresAppliques, statsAssistantTranslations.fr)}.`,
    categorieInconnue: (c) => ` Catégorie « ${c} » inconnue : filtre ignoré.`,
    horsSujet: "Je réponds uniquement aux questions de statistiques sur les déclarations. Rien n'a été modifié."
  },
  ar: {
    questionAnswered: 'تمت الإجابة على السؤال',
    type: 'النوع', categorie: 'الفئة', lieu: 'المكان', statut: 'الحالة', depuis: 'منذ', jusqua: 'حتى',
    compter: (r) => `${r.total} تصريح(ات) مطابقة${listeFiltres(r.filtresAppliques, statsAssistantTranslations.ar)}.`,
    repartition: (r) => `${r.total} تصريح(ات) مجمعة حسب ${r.groupePar ?? 'categorie'}${listeFiltres(r.filtresAppliques, statsAssistantTranslations.ar)}.`,
    categorieInconnue: (c) => ` الفئة « ${c} » غير معروفة: تم تجاهل هذا المرشح.`,
    horsSujet: 'أجيب فقط على أسئلة الإحصائيات حول التصريحات. لم يتم تعديل أي شيء.'
  }
};

export const statsAssistantMessages = (req) =>
  statsAssistantTranslations[req.locale] || statsAssistantTranslations.en;

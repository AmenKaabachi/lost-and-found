import logger from '../errors/logging/logger.js';

const SYSTEM_PROMPT = `Tu es un système de modération automatique de texte pour une plateforme universitaire d'objets perdus et trouvés ("LOST & FOUND") en Tunisie.
Analyse les champs textuels d'une déclaration (titre, description, lieu, catégorie, couleur, marque) et détermine si le contenu est conforme.

Langues et dialectes pris en charge :
- Français
- Arabe standard
- Dialecte tunisien (Derja) en caractères arabes ou latins (arabizi)
- Mélange de ces langues (code-switching)

Critères de modération TEXTE :
- Refuser toute présence d'insultes, de vulgarités, de propos obscènes, haineux, discriminatoires, violents, menaçants ou de harcèlement, dans toutes les langues et dialectes ci-dessus, y compris en cas de contournement orthographique (chiffres à la place de lettres, espaces insérés, etc.).
- Refuser tout contenu sexuellement explicite, promotion d'armes ou de substances illicites, arnaque, phishing ou spam publicitaire.
- Accepter les descriptions légitimes d'objets perdus ou trouvés sur le campus ainsi que les expressions familières tunisiennes courantes et respectueuses.

FORMAT DE RÉPONSE OBLIGATOIRE (JSON STRICT UNIQUEMENT) :
{
  "conforme": true | false,
  "source": "TEXTE" | null,
  "motif": string | null
}

Règles de décision :
- Si tout est conforme : { "conforme": true, "source": null, "motif": null }
- Si le texte enfreint les règles : { "conforme": false, "source": "TEXTE", "motif": "<Explication claire et concise en français de la raison du signalement>" }
`;

/**
 * Modère le texte d'une déclaration via l'API Gemini de Google (modération exclusivement textuelle).
 *
 * @param {Object} options
 * @param {Object} options.textFields - Champs texte (titre, description, lieuNom, zoneCampus, categorie, couleur, marque)
 * @param {number} [options.timeoutMs] - Délai max en ms avant timeout (par défaut 10000ms)
 * @returns {Promise<{ statut: 'ACTIVE' | 'EN_ATTENTE', reason: string | null, source: 'TEXTE' | null }>}
 */
export async function moderateDeclarationContent({ textFields = {}, timeoutMs = 10000 }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.GOOGLE_GENAI_API_KEY;

  if (!apiKey) {
    logger.warn('GEMINI_API_KEY non définie dans les variables d\'environnement. Mise en attente de la déclaration.');
    return {
      statut: 'EN_ATTENTE',
      reason: 'Service de modération IA non configuré (mise en attente pour vérification manuelle)',
      source: null
    };
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const configuredTimeout = Number(process.env.GEMINI_TIMEOUT_MS) || timeoutMs;

  // Préparation du texte (sans données de contact personnelles)
  const lines = [];
  if (textFields.titre) lines.push(`Titre : ${textFields.titre}`);
  if (textFields.description) lines.push(`Description : ${textFields.description}`);
  if (textFields.lieuNom) lines.push(`Lieu : ${textFields.lieuNom}`);
  if (textFields.zoneCampus) lines.push(`Zone du campus : ${textFields.zoneCampus}`);
  if (textFields.categorie) lines.push(`Catégorie : ${textFields.categorie}`);
  if (textFields.couleur) lines.push(`Couleur : ${textFields.couleur}`);
  if (textFields.marque) lines.push(`Marque : ${textFields.marque}`);

  const textPayload = lines.length > 0 ? lines.join('\n') : '(Aucun texte fourni)';

  const parts = [
    {
      text: `${SYSTEM_PROMPT}\n\n--- DÉCLARATION À ANALYSER ---\n${textPayload}`
    }
  ];

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const requestBody = {
    contents: [
      {
        role: 'user',
        parts
      }
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json'
    }
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), configuredTimeout);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal
    });

    clearTimeout(timer);

    if (!response.ok) {
      const errorText = await response.text();
      logger.error({ status: response.status, body: errorText }, 'Échec de l\'appel à l\'API Gemini');
      return {
        statut: 'EN_ATTENTE',
        reason: 'Service de modération IA temporairement indisponible (mise en attente pour vérification manuelle)',
        source: null
      };
    }

    const data = await response.json();

    // 1. Détection des blocages au niveau du prompt par les filtres de sécurité Google
    if (data?.promptFeedback?.blockReason) {
      logger.warn({ blockReason: data.promptFeedback.blockReason }, 'Prompt bloqué par la sécurité Gemini');
      return {
        statut: 'EN_ATTENTE',
        reason: `Contenu bloqué par les filtres de sécurité IA (${data.promptFeedback.blockReason})`,
        source: 'TEXTE'
      };
    }

    const firstCandidate = data?.candidates?.[0];

    // 2. Détection de blocage au niveau de la génération
    if (firstCandidate?.finishReason === 'SAFETY') {
      logger.warn('Génération arrêtée pour motif de sécurité par Gemini');
      return {
        statut: 'EN_ATTENTE',
        reason: 'Contenu signalé pour non-respect des critères de sécurité IA',
        source: 'TEXTE'
      };
    }

    const outputText = firstCandidate?.content?.parts?.[0]?.text;
    if (!outputText) {
      logger.warn({ data }, 'Réponse Gemini sans texte exploitable');
      return {
        statut: 'EN_ATTENTE',
        reason: 'Réponse de modération vide ou inexploitable',
        source: null
      };
    }

    // Parsing du JSON retourné
    let parsed;
    try {
      const cleaned = outputText.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      parsed = JSON.parse(cleaned);
    } catch (parseError) {
      logger.error({ parseError, outputText }, 'Erreur de décodage JSON de la réponse Gemini');
      return {
        statut: 'EN_ATTENTE',
        reason: 'Erreur d\'interprétation de l\'analyse IA',
        source: null
      };
    }

    if (parsed.conforme === true) {
      return {
        statut: 'ACTIVE',
        reason: null,
        source: null
      };
    }

    // Modération exclusivement textuelle : toute non-conformité est attribuée au texte.
    return {
      statut: 'EN_ATTENTE',
      reason: parsed.motif || 'Texte inapproprié détecté',
      source: 'TEXTE'
    };
  } catch (err) {
    clearTimeout(timer);
    if (err.name === 'AbortError') {
      logger.warn('Délai d\'analyse Gemini dépassé (timeout)');
      return {
        statut: 'EN_ATTENTE',
        reason: 'Délai d\'analyse IA dépassé : déclaration mise en attente pour examen',
        source: null
      };
    }

    logger.error({ err }, 'Exception réseau ou technique lors de l\'appel à Gemini');
    return {
      statut: 'EN_ATTENTE',
      reason: 'Erreur technique lors de la modération IA',
      source: null
    };
  }
}

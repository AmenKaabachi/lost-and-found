import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';

import {
  TypeConflitMatching,
  TypeDeclaration
} from '../src/models/enums.js';
import {
  calculateMatchScore
} from '../src/modules/matching/scoringService.js';
import {
  DEFAULT_MATCHING_SETTINGS
} from '../src/modules/matching/settingsService.js';
import {
  getConflictReevaluationDecision
} from '../src/modules/matching/conflictRelaunchService.js';
import { checkNlpHealth } from '../src/modules/matching/nlpClient.js';

const runs = Math.max(
  1,
  Number.parseInt(process.env.MATCH_BENCH_RUNS || '5', 10)
);
const candidateCounts = [1, 5, 10, 20];
const profile = {
  nomEtablissement: 'ISAMM',
  lieuResidence: 'Manouba',
  moyenTransport: 'BUS'
};

const declaration = ({
  type,
  title,
  description,
  category,
  details,
  date,
  location
}) => ({
  type,
  titre: title,
  description,
  categorieId: category,
  detailsObjet: details,
  dateEvenement: new Date(date),
  lieu: location,
  declarantId: { ...profile }
});

const location = {
  nomLieu: 'Bibliothèque',
  zone: 'Campus',
  latitude: 36.8301,
  longitude: 10.1043
};

const cases = [
  {
    name: 'fr-sac-a-dos',
    language: 'français',
    expected: 'positive',
    lost: declaration({
      type: TypeDeclaration.PERDU,
      title: 'Sac à dos noir perdu',
      description: 'Sac contenant un ordinateur portable et un cahier rouge.',
      category: 'sacs',
      details: { marque: 'Samsonite', couleur: 'noir', signesDistinctifs: 'petite déchirure sur la poche' },
      date: '2026-11-20',
      location
    }),
    found: declaration({
      type: TypeDeclaration.TROUVE,
      title: 'Sac noir retrouvé',
      description: 'Sac à dos avec laptop et cahier rouge trouvé à la bibliothèque.',
      category: 'sacs',
      details: { marque: 'Samsonite', couleur: 'noir', signesDistinctifs: 'déchirure sur la poche' },
      date: '2026-11-21',
      location
    })
  },
  {
    name: 'ar-wallet',
    language: 'arabe',
    expected: 'positive',
    lost: declaration({
      type: TypeDeclaration.PERDU,
      title: 'محفظة بنية ضاعت',
      description: 'محفظة صغيرة فيها بطاقة تعريف وبطاقة نقل.',
      category: 'portefeuilles',
      details: { couleur: 'بني', signesDistinctifs: 'بطاقة تعريف' },
      date: '2026-11-20',
      location
    }),
    found: declaration({
      type: TypeDeclaration.TROUVE,
      title: 'تم العثور على محفظة',
      description: 'محفظة بنية صغيرة تحتوي على بطاقة شخصية وبطاقة حافلة.',
      category: 'portefeuilles',
      details: { couleur: 'بني', signesDistinctifs: 'بطاقة تعريف' },
      date: '2026-11-21',
      location
    })
  },
  {
    name: 'en-headphones',
    language: 'anglais',
    expected: 'positive',
    lost: declaration({
      type: TypeDeclaration.PERDU,
      title: 'White wireless headphones',
      description: 'Lost a pair of white Bluetooth earbuds in a classroom.',
      category: 'audio',
      details: { marque: 'Sony', couleur: 'white', modele: 'WF-C500' },
      date: '2026-11-20',
      location
    }),
    found: declaration({
      type: TypeDeclaration.TROUVE,
      title: 'Écouteurs blancs trouvés',
      description: 'White Sony wireless earbuds found in a lecture room.',
      category: 'audio',
      details: { marque: 'Sony', couleur: 'white', modele: 'WF-C500' },
      date: '2026-11-21',
      location
    })
  },
  {
    name: 'darija-phone',
    language: 'darija/arabe',
    expected: 'positive',
    lost: declaration({
      type: TypeDeclaration.PERDU,
      title: 'تليفون Samsung ضاع',
      description: 'ضعت تليفوني سامسونغ في المكتبة، لونو أزرق وعندو coque شفافة.',
      category: 'telephones',
      details: { marque: 'Samsung', couleur: 'bleu', signesDistinctifs: 'coque transparente' },
      date: '2026-11-20',
      location
    }),
    found: declaration({
      type: TypeDeclaration.TROUVE,
      title: 'هاتف سامسونغ أزرق',
      description: 'تم العثور على téléphone Samsung أزرق avec coque transparente près de la bibliothèque.',
      category: 'telephones',
      details: { marque: 'Samsung', couleur: 'bleu', signesDistinctifs: 'coque transparente' },
      date: '2026-11-21',
      location
    })
  },
  {
    name: 'negative-different-phones',
    language: 'français',
    expected: 'negative',
    lost: declaration({
      type: TypeDeclaration.PERDU,
      title: 'iPhone 13 noir perdu',
      description: 'Téléphone avec écran fissuré et coque en cuir.',
      category: 'telephones',
      details: { marque: 'Apple', couleur: 'noir', modele: 'iPhone 13', signesDistinctifs: 'écran fissuré' },
      date: '2026-11-20',
      location
    }),
    found: declaration({
      type: TypeDeclaration.TROUVE,
      title: 'Samsung Galaxy retrouvé',
      description: 'Téléphone récent avec écran intact trouvé au stade.',
      category: 'telephones',
      details: { marque: 'Samsung', couleur: 'noir', modele: 'Galaxy A15', signesDistinctifs: 'écran intact' },
      date: '2026-11-21',
      location: { ...location, nomLieu: 'Stade', latitude: 36.9001, longitude: 10.2201 }
    })
  },
  {
    name: 'negative-unrelated-objects',
    language: 'anglais/français',
    expected: 'negative',
    lost: declaration({
      type: TypeDeclaration.PERDU,
      title: 'Laptop lost',
      description: 'Gray computer with a damaged corner and a blue sticker.',
      category: 'ordinateurs',
      details: { marque: 'HP', couleur: 'gris', modele: 'ProBook', signesDistinctifs: 'coin abîmé' },
      date: '2026-09-01',
      location: { ...location, nomLieu: 'Laboratoire', latitude: 36.8301, longitude: 10.1043 }
    }),
    found: declaration({
      type: TypeDeclaration.TROUVE,
      title: 'محفظة حمراء عثر عليها',
      description: 'Small red wallet with a bus card found at the sports field.',
      category: 'portefeuilles',
      details: { couleur: 'rouge', signesDistinctifs: 'carte de bus' },
      date: '2026-11-25',
      location: { ...location, nomLieu: 'Terrain de sport', latitude: 36.9501, longitude: 10.3001 }
    })
  }
];

const percentile = (values, fraction) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
};

const measureScenario = async (testCase) => {
  await calculateMatchScore(
    testCase.lost,
    testCase.found,
    DEFAULT_MATCHING_SETTINGS
  );

  const latencies = [];
  const scores = [];
  let latestResult;

  for (let index = 0; index < runs; index += 1) {
    const startedAt = performance.now();
    latestResult = await calculateMatchScore(
      testCase.lost,
      testCase.found,
      DEFAULT_MATCHING_SETTINGS
    );
    latencies.push(performance.now() - startedAt);
    scores.push(latestResult.score);
  }

  return {
    name: testCase.name,
    language: testCase.language,
    expected: testCase.expected,
    score: latestResult.score,
    predictedMatch: latestResult.score >= DEFAULT_MATCHING_SETTINGS.minimumMatchScore,
    confidence: latestResult.confidence,
    semanticScore: latestResult.breakdown.semantic.score,
    nlpAvailable: latestResult.breakdown.semantic.available,
    averageMs: latencies.reduce((sum, value) => sum + value, 0) / latencies.length,
    p95Ms: percentile(latencies, 0.95),
    minScore: Math.min(...scores),
    maxScore: Math.max(...scores)
  };
};

const measureBatch = async (count) => {
  const startedAt = performance.now();

  for (let index = 0; index < count; index += 1) {
    const testCase = cases[index % cases.length];
    await calculateMatchScore(
      testCase.lost,
      testCase.found,
      DEFAULT_MATCHING_SETTINGS
    );
  }

  const totalMs = performance.now() - startedAt;
  return {
    candidates: count,
    totalMs,
    averageMsPerCandidate: totalMs / count
  };
};

const main = async () => {
  let nlpAvailable = true;
  let nlpStatus;

  try {
    nlpStatus = await checkNlpHealth();
  } catch (error) {
    nlpAvailable = false;
    console.warn(`Service NLP indisponible : ${error.message}`);
    console.warn('Le moteur utilisera ses critères disponibles sans le score sémantique.');
  }

  const results = [];
  for (const testCase of cases) {
    results.push(await measureScenario(testCase));
  }

  const positiveAverage = results
    .filter((result) => result.expected === 'positive')
    .reduce((sum, result, _, selected) => sum + result.score / selected.length, 0);
  const negativeAverage = results
    .filter((result) => result.expected === 'negative')
    .reduce((sum, result, _, selected) => sum + result.score / selected.length, 0);
  const confusion = results.reduce((counts, result) => {
    const predictedMatch = result.predictedMatch;
    if (result.expected === 'positive' && predictedMatch) counts.truePositive += 1;
    else if (result.expected === 'positive') counts.falseNegative += 1;
    else if (predictedMatch) counts.falsePositive += 1;
    else counts.trueNegative += 1;
    return counts;
  }, {
    truePositive: 0,
    falsePositive: 0,
    trueNegative: 0,
    falseNegative: 0
  });

  const tieScore = results.find((result) => result.expected === 'positive').score;
  const tieDecision = getConflictReevaluationDecision(
    TypeConflitMatching.EGALITE_SCORE,
    [{ score: tieScore }, { score: tieScore }],
    DEFAULT_MATCHING_SETTINGS.minimumMatchScore
  );
  const resolvedTieDecision = getConflictReevaluationDecision(
    TypeConflitMatching.EGALITE_SCORE,
    [{ score: tieScore }, { score: 0 }],
    DEFAULT_MATCHING_SETTINGS.minimumMatchScore
  );
  const disagreementDecision = getConflictReevaluationDecision(
    TypeConflitMatching.DESACCORD_UTILISATEURS,
    [{ score: tieScore }],
    DEFAULT_MATCHING_SETTINGS.minimumMatchScore
  );
  const lowScore = results.find((result) => result.name === 'negative-unrelated-objects').score;
  const belowThresholdDecision = getConflictReevaluationDecision(
    TypeConflitMatching.EGALITE_SCORE,
    [{ score: lowScore }],
    DEFAULT_MATCHING_SETTINGS.minimumMatchScore
  );

  assert.equal(tieDecision.shouldResumeProposals, false);
  assert.equal(resolvedTieDecision.shouldResumeProposals, true);
  assert.equal(disagreementDecision.shouldResumeProposals, false);
  assert.ok(
    lowScore < DEFAULT_MATCHING_SETTINGS.minimumMatchScore,
    'Le scénario sans correspondance doit rester sous le seuil minimal.'
  );
  assert.equal(
    belowThresholdDecision.allBelowThreshold,
    lowScore < DEFAULT_MATCHING_SETTINGS.minimumMatchScore
  );

  const scalingResults = [];
  for (const count of candidateCounts) {
    scalingResults.push(await measureBatch(count));
  }

  console.log(JSON.stringify({
    mode: 'synthetic-in-memory-no-database-writes',
    nlp: {
      available: nlpAvailable,
      model: nlpStatus?.model ?? null
    },
    settings: {
      minimumMatchScore: DEFAULT_MATCHING_SETTINGS.minimumMatchScore,
      highConfidenceThreshold: DEFAULT_MATCHING_SETTINGS.highConfidenceThreshold,
      runsPerScenario: runs
    },
    summary: {
      positiveAverageScore: Number(positiveAverage.toFixed(2)),
      negativeAverageScore: Number(negativeAverage.toFixed(2)),
      positiveNegativeGap: Number((positiveAverage - negativeAverage).toFixed(2)),
      confusionAtMinimumThreshold: confusion
    },
    scenarios: results,
    conflictScenarios: {
      equalScoresKeepConflictOpen: !tieDecision.shouldResumeProposals,
      uniqueQualifiedBestResumesProposals: resolvedTieDecision.shouldResumeProposals,
      userDisagreementStaysOpen: !disagreementDecision.shouldResumeProposals,
      belowThresholdScore: lowScore,
      belowThresholdCancels: belowThresholdDecision.allBelowThreshold
    },
    scaling: scalingResults
  }, null, 2));
};

main().catch((error) => {
  console.error('Échec du benchmark matching :', error);
  process.exitCode = 1;
});

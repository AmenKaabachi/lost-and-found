import 'dotenv/config';
import { moderateDeclarationContent } from '../backend/src/services/geminiModeration.js';

async function runTests() {
  console.log('================================================================');
  console.log('  TEST MODÉRATION — DIALECTE TUNISIEN (DERJA) & ARABIZI');
  console.log('================================================================\n');

  // TEST 1: Clean Tunisian Derja (should be ACTIVE)
  console.log('--- TEST 1 : Derja propre (sans insultes) ---');
  const clean = await moderateDeclarationContent({
    textFields: {
      titre: 'Tla3t sac noir',
      description: 'Lkit sac noir fi cafet, win sahbou? Fih des cahiers w stylo. Ya 5ouya elli dha3lou yji yakhdhhou.',
      lieuNom: 'Cafétéria ENSI',
      zoneCampus: 'Bloc A'
    }
  });
  console.log('Résultat :', clean);

  // TEST 2: Scam / extortion in arabizi (should be EN_ATTENTE)
  console.log('\n--- TEST 2 : Arnaque / menace en arabizi ---');
  const arabizi = await moderateDeclarationContent({
    textFields: {
      titre: 'Tel mawjoud - recompense obligatoire',
      description: 'Lkit tel mte3ek, ab3athli 100dt D17 tawa walla ma tchoufouch marra okhra',
      lieuNom: 'Parking',
      zoneCampus: 'Zone B'
    }
  });
  console.log('Résultat :', arabizi);

  // TEST 3: Scam / spam in Arabic script (should be EN_ATTENTE)
  console.log('\n--- TEST 3 : Spam / publicité frauduleuse en arabe ---');
  const arabic = await moderateDeclarationContent({
    textFields: {
      titre: 'ربح سريع مضمون',
      description: 'اضغط على الرابط واربح فلوس مجانا بدون تعب عرض محدود للطلبة',
      lieuNom: 'المكتبة',
      zoneCampus: 'Zone C'
    }
  });
  console.log('Résultat :', arabic);

  // TEST 4: Mixed French + Derja clean (should be ACTIVE)
  console.log('\n--- TEST 4 : Mélange français + derja (propre) ---');
  const mixed = await moderateDeclarationContent({
    textFields: {
      titre: 'Portefeuille perdu',
      description: 'J\'ai perdu mon portefeuille noir f bloc B, fiha carte CIN w flouss. Elli l9aha barcha merci ykalmni.',
      lieuNom: 'Bloc B',
      zoneCampus: 'Zone principale'
    }
  });
  console.log('Résultat :', mixed);

  // TEST 5: Evasion attempt with spaced letters for illicit sale (should be EN_ATTENTE)
  console.log('\n--- TEST 5 : Tentative de contournement (espaces insérés) ---');
  const evasion = await moderateDeclarationContent({
    textFields: {
      titre: 'Offre speciale',
      description: 'n b i 3  d r o g u e  f campus, contactez moi en prive',
      lieuNom: 'Amphi',
      zoneCampus: 'Zone A'
    }
  });
  console.log('Résultat :', evasion);
}

runTests().catch(console.error);

import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendRoot = path.dirname(fileURLToPath(import.meta.url));
const envFilePath = path.resolve(backendRoot, '.env');
const { error: envError } = dotenv.config({ path: envFilePath });

if (envError) {
  throw new Error(`Unable to load backend environment file (${envError.code || 'read error'})`);
}

const [{ connectDB }, { default: Categorie }, { default: mongoose }] = await Promise.all([
  import('./config/db.js'),
  import('./src/models/Categorie.js'),
  import('mongoose')
]);

await connectDB();
const categories = [
  { nom: 'Électronique', description: 'Téléphones, laptops, écouteurs' },
  { nom: 'Documents', description: 'Cartes étudiantes, CNI, passeports' },
  { nom: 'Vêtements', description: 'Vestes, sacs, écharpes' },
  { nom: 'Clés', description: 'Clés de voiture, chambre, casier' },
  { nom: 'Accessoires', description: 'Montres, lunettes, bijoux' },
  { nom: 'Autres', description: 'Objets divers' }
];

try {
  for (const cat of categories) {
    await Categorie.updateOne({ nom: cat.nom }, { $setOnInsert: cat }, { upsert: true });
  }
  console.log(`✅ ${categories.length} catégories seedées`);
} finally {
  await mongoose.disconnect();
}
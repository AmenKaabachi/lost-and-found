import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  destinataireId: { type: mongoose.Schema.Types.ObjectId, ref: 'Utilisateur', required: true },
  type: { type: String, required: true },
  titre: { type: String, required: true },
  contenu: { type: String, required: true },
  referenceId: { type: mongoose.Schema.Types.ObjectId, default: null },
  referenceType: { type: String, default: null },
  informationId: { type: mongoose.Schema.Types.ObjectId, default: null },
  lue: { type: Boolean, default: false },
  // ── Ajouts binôme 4 (administration) : optionnels, null par défaut ──
  emetteurId: { type: mongoose.Schema.Types.ObjectId, ref: 'Utilisateur', default: null },
  audience: { type: String, enum: ['USERS', 'ADMINS', 'ALL', 'USER', null], default: null },
  archivedAt: { type: Date, default: null }
}, { timestamps: true });

notificationSchema.index({ destinataireId: 1, lue: 1 });
notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ audience: 1, type: 1 });
notificationSchema.index(
  { destinataireId: 1, referenceId: 1, type: 1 },
  {
    unique: true,
    partialFilterExpression: { type: 'NOUVELLE_CORRESPONDANCE' }
  }
);
notificationSchema.index(
  { referenceId: 1, destinataireId: 1, type: 1, informationId: 1 },
  {
    unique: true,
    partialFilterExpression: { type: 'INFORMATION_CONFLIT_DEMANDEE' }
  }
);
notificationSchema.index(
  { destinataireId: 1, referenceId: 1, informationId: 1, type: 1 },
  {
    unique: true,
    partialFilterExpression: {
      type: 'CORRESPONDANCE_ANNULEE_SCORE_INSUFFISANT'
    }
  }
);

export default mongoose.model('Notification', notificationSchema);
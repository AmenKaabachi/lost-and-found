import test from 'node:test';
import assert from 'node:assert/strict';

process.env.RESEND_API_KEY = 're_test_saved_search';

const [{ resend }, { sendSavedSearchMatchEmail }, { notifySavedSearchMatches }, models] = await Promise.all([
  import('../../src/services/resend.js'),
  import('../../src/services/email.js'),
  import('../../src/services/search/declarationSearchService.js'),
  Promise.all([
    import('../../src/models/RechercheEnregistree.js'),
    import('../../src/models/Declaration.js'),
    import('../../src/models/Notification.js')
  ])
]);

const [RechercheEnregistree, Declaration, Notification] = models.map(({ default: model }) => model);

const makeOwner = (overrides = {}) => ({
  _id: 'owner-1',
  email: 'member@example.test',
  prenom: 'Member',
  emailVerifie: true,
  statut: 'ACTIF',
  notificationsEmail: true,
  ...overrides
});

const makeSavedSearch = (overrides = {}) => ({
  _id: 'saved-search-1',
  nom: 'Green wallet',
  alerteEmail: true,
  utilisateurId: makeOwner(),
  filtres: { q: 'wallet' },
  ...overrides
});

const makeDeclaration = (overrides = {}) => ({
  _id: 'declaration-1',
  declarantId: 'author-1',
  titre: 'Green wallet',
  statut: 'ACTIVE',
  isDeleted: false,
  archivedAt: null,
  ...overrides
});

const installModelStubs = (t, savedSearches, { matches = true } = {}) => {
  const originals = {
    savedFind: RechercheEnregistree.find,
    declarationExists: Declaration.exists,
    notificationExists: Notification.exists,
    notificationCreate: Notification.create
  };
  const notifications = new Set();
  const calls = { find: null, create: [], matchQueries: [] };

  RechercheEnregistree.find = (filter) => {
    calls.find = filter;
    return {
      populate() { return this; },
      limit() { return this; },
      lean: async () => savedSearches.filter((search) => search.alerteEmail === filter.alerteEmail)
    };
  };
  Declaration.exists = async (filter) => {
    calls.matchQueries.push(filter);
    return matches ? { _id: filter._id } : null;
  };
  Notification.exists = async (filter) => notifications.has(`${filter.destinataireId}:${filter.referenceId}`)
    ? { _id: 'existing-notification' }
    : null;
  Notification.create = async (payload) => {
    calls.create.push(payload);
    notifications.add(`${payload.destinataireId}:${payload.referenceId}`);
    return payload;
  };

  t.after(() => {
    RechercheEnregistree.find = originals.savedFind;
    Declaration.exists = originals.declarationExists;
    Notification.exists = originals.notificationExists;
    Notification.create = originals.notificationCreate;
  });

  return calls;
};

test('A matching opted-in search creates an in-app notification and sends one email', async (t) => {
  const calls = installModelStubs(t, [makeSavedSearch()]);
  const originalSend = resend.emails.send;
  const sent = [];
  resend.emails.send = async (payload, options) => {
    sent.push({ payload, options });
    return { data: { id: 'mock-email-id' }, error: null };
  };
  t.after(() => { resend.emails.send = originalSend; });

  await notifySavedSearchMatches(makeDeclaration());

  assert.deepEqual(calls.find, { alerteEmail: true });
  assert.equal(calls.create.length, 1);
  assert.equal(calls.create[0].destinataireId, 'owner-1');
  assert.equal(calls.create[0].referenceId, 'declaration-1');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].payload.to, 'member@example.test');
  assert.equal(sent[0].payload.subject, 'A saved search found a matching declaration');
  assert.match(sent[0].payload.html, /Green wallet/);
  assert.equal(sent[0].options.idempotencyKey, 'saved-search-match/saved-search-1/declaration-1');
});

test('A saved search with email alerts disabled is not selected for notifications or email', async (t) => {
  const calls = installModelStubs(t, [makeSavedSearch({ alerteEmail: false })]);
  const originalSend = resend.emails.send;
  let sendCount = 0;
  resend.emails.send = async () => {
    sendCount += 1;
    return { data: { id: 'mock-email-id' }, error: null };
  };
  t.after(() => { resend.emails.send = originalSend; });

  await notifySavedSearchMatches(makeDeclaration());

  assert.deepEqual(calls.find, { alerteEmail: true });
  assert.equal(calls.create.length, 0);
  assert.equal(sendCount, 0);
});

test('Repeated matching does not create duplicate in-app notifications or send duplicate email', async (t) => {
  const calls = installModelStubs(t, [makeSavedSearch()]);
  const originalSend = resend.emails.send;
  let sendCount = 0;
  resend.emails.send = async () => {
    sendCount += 1;
    return { data: { id: 'mock-email-id' }, error: null };
  };
  t.after(() => { resend.emails.send = originalSend; });

  await notifySavedSearchMatches(makeDeclaration());
  await notifySavedSearchMatches(makeDeclaration());

  assert.equal(calls.create.length, 1);
  assert.equal(sendCount, 1);
});

test('The declaration author and users who disabled account email are not emailed', async (t) => {
  const calls = installModelStubs(t, [
    makeSavedSearch({ utilisateurId: makeOwner({ _id: 'author-1' }) }),
    makeSavedSearch({
      _id: 'saved-search-2',
      utilisateurId: makeOwner({ _id: 'owner-2', notificationsEmail: false })
    })
  ]);
  const originalSend = resend.emails.send;
  const sent = [];
  resend.emails.send = async (payload) => {
    sent.push(payload);
    return { data: { id: 'mock-email-id' }, error: null };
  };
  t.after(() => { resend.emails.send = originalSend; });

  await notifySavedSearchMatches(makeDeclaration());

  assert.equal(calls.create.length, 1);
  assert.equal(calls.create[0].destinataireId, 'owner-2');
  assert.equal(sent.length, 0);
});

test('Inactive, deleted, or archived declarations do not trigger saved-search lookups', async (t) => {
  const calls = installModelStubs(t, [makeSavedSearch()]);

  for (const declaration of [
    makeDeclaration({ statut: 'EN_ATTENTE' }),
    makeDeclaration({ isDeleted: true }),
    makeDeclaration({ archivedAt: new Date() })
  ]) {
    await notifySavedSearchMatches(declaration);
  }

  assert.equal(calls.find, null);
  assert.equal(calls.matchQueries.length, 0);
  assert.equal(calls.create.length, 0);
});

test('Email provider failures do not reject alert processing', async (t) => {
  const calls = installModelStubs(t, [makeSavedSearch()]);
  const originalSend = resend.emails.send;
  resend.emails.send = async () => ({ data: null, error: new Error('mock provider failure') });
  t.after(() => { resend.emails.send = originalSend; });

  await assert.doesNotReject(() => notifySavedSearchMatches(makeDeclaration()));
  assert.equal(calls.create.length, 1);
});

test('Saved-search email templates support EN, FR, and Arabic RTL', async (t) => {
  const originalSend = resend.emails.send;
  const sent = [];
  resend.emails.send = async (payload) => {
    sent.push(payload);
    return { data: { id: 'mock-email-id' }, error: null };
  };
  t.after(() => { resend.emails.send = originalSend; });

  for (const locale of ['en', 'fr', 'ar']) {
    await sendSavedSearchMatchEmail({
      to: 'member@example.test',
      name: 'Member',
      savedSearchName: 'Saved <script>',
      declarationTitle: 'Wallet & keys',
      locale,
      idempotencyKey: `saved-search-match/${locale}`
    });
  }

  assert.equal(sent[0].subject, 'A saved search found a matching declaration');
  assert.match(sent[0].html, /lang="en" dir="ltr"/);
  assert.equal(sent[1].subject, 'Une recherche enregistrée a trouvé une déclaration correspondante');
  assert.match(sent[1].html, /lang="fr" dir="ltr"/);
  assert.equal(sent[2].subject, 'عثر بحثك المحفوظ على إعلان مطابق');
  assert.match(sent[2].html, /lang="ar" dir="rtl"/);
  for (const email of sent) {
    assert.match(email.html, /Saved &lt;script&gt;/);
    assert.match(email.html, /Wallet &amp; keys/);
  }
});

test('Missing Resend configuration is reported as an email failure, not an exception', async (t) => {
  const originalKey = process.env.RESEND_API_KEY;
  const originalSend = resend.emails.send;
  delete process.env.RESEND_API_KEY;
  t.after(() => {
    process.env.RESEND_API_KEY = originalKey;
    resend.emails.send = originalSend;
  });

  const result = await sendSavedSearchMatchEmail({
    to: 'member@example.test',
    name: 'Member',
    savedSearchName: 'Keys',
    declarationTitle: 'Key ring',
    idempotencyKey: 'saved-search-match/no-key'
  });
  assert.equal(result.success, false);
});

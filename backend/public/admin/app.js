const $ = (id) => document.getElementById(id);
const state = { token: sessionStorage.getItem('cm_admin_token'), user: null };

async function api(method, path, body, raw = false) {
  const headers = {};
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (res.status === 401) { showLogin('Session expired. Sign in again.'); logout(); throw new Error('Unauthorized'); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json?.error?.message || `HTTP ${res.status}`);
  return json.data;
}
function show(id, value) { $(id).textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2); }
function toast(message) { $('toast').textContent = message; $('toast').classList.remove('hidden'); setTimeout(() => $('toast').classList.add('hidden'), 3500); }
function showLogin(message) { $('login').classList.remove('hidden'); $('console').classList.add('hidden'); if (message) $('loginError').textContent = message; }
function logout() { state.token = null; state.user = null; sessionStorage.removeItem('cm_admin_token'); showLogin(); }
function formValues(form) { return Object.fromEntries(new FormData(form).entries()); }

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault(); $('loginError').textContent = '';
  try {
    const data = await api('POST', '/auth/login', { emailOrUsername: $('loginEmail').value, password: $('loginPassword').value });
    if (data.user.role !== 'admin') throw new Error('This account is not an administrator');
    state.token = data.session.accessToken; state.user = data.user;
    sessionStorage.setItem('cm_admin_token', state.token);
    $('adminName').textContent = data.user.displayName;
    $('login').classList.add('hidden'); $('console').classList.remove('hidden');
    refreshAll();
  } catch (err) { $('loginError').textContent = err.message; }
});
$('logoutBtn').addEventListener('click', logout);

$('tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-tab]'); if (!btn) return;
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('active', b === btn));
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.id === `tab-${btn.dataset.tab}`));
});

async function refreshAll() {
  try {
    const analytics = await api('GET', '/admin/analytics'); show('analytics', analytics);
    show('status', await api('GET', '/health'));
    const cats = await api('GET', '/categories'); show('categoryList', cats.categories);
    await loadChallenges(); await loadReview(); await loadCompetitions(); await loadSubmissions(); await loadRewards();
  } catch (e) { toast(e.message); }
}

async function loadChallenges(status = '') {
  const data = await api('GET', `/admin/challenges${status ? `?status=${status}` : ''}`); show('challengeList', data.challenges);
}
async function loadReview() { show('reviewList', (await api('GET', '/admin/review')).challenges); }
async function loadCompetitions() { show('competitionList', (await api('GET', '/competitions')).competitions); }
async function loadSubmissions() { show('submissionList', (await api('GET', '/admin/submissions?status=pending')).submissions); }
async function loadRewards() { show('rewardList', (await api('GET', '/admin/rewards')).competitions); }

$('categoryForm').addEventListener('submit', async (e) => {
  e.preventDefault(); try {
    const v = formValues(e.target); v.active = !!v.active; v.sortOrder = Number(v.sortOrder || 0);
    show('categoryResult', await api('POST', '/admin/categories', v)); toast('Category saved');
  } catch (err) { show('categoryResult', { error: err.message }); }
});
$('challengeForm').addEventListener('submit', async (e) => {
  e.preventDefault(); try {
    const v = formValues(e.target);
    v.difficulty = Number(v.difficulty); v.evaluationCriteria = v.evaluationCriteria.split(',').map((s) => s.trim()).filter(Boolean);
    if (!v.subcategoryId) v.subcategoryId = null;
    v.referenceImages = v.referenceImages ? v.referenceImages.split(',').map((s) => s.trim()).filter(Boolean) : [];
    if (!v.coverImageUrl) delete v.coverImageUrl;
    if (v.submissionFormat) v.submissionSpec = { format: v.submissionFormat.trim() };
    delete v.submissionFormat;
    show('challengeResult', await api('POST', '/admin/challenges', v)); toast('Challenge created'); loadChallenges();
  } catch (err) { show('challengeResult', { error: err.message }); }
});
$('listChallenges').addEventListener('click', () => loadChallenges().catch((e) => toast(e.message)));
$('listArchived').addEventListener('click', () => loadChallenges('archived').catch((e) => toast(e.message)));
$('archiveBtn').addEventListener('click', async () => { try { show('challengeResult', await api('POST', `/admin/challenges/${$('archiveId').value}/archive`)); loadChallenges(); } catch (e) { toast(e.message); } });
$('generateBtn').addEventListener('click', async () => { try { show('generateResult', await api('POST', '/admin/generate', { categoryId: $('genCategory').value, difficulty: Number($('genDifficulty').value) })); loadReview(); } catch (e) { toast(e.message); } });
$('refreshReview').addEventListener('click', () => loadReview().catch((e) => toast(e.message)));
$('publishBtn').addEventListener('click', async () => { try { show('generateResult', await api('POST', `/admin/review/${$('publishId').value}/publish`)); loadReview(); } catch (e) { toast(e.message); } });
$('competitionForm').addEventListener('submit', async (e) => {
  e.preventDefault(); try {
    const v = formValues(e.target);
    v.startsAt = new Date(v.startsAt).toISOString(); v.endsAt = new Date(v.endsAt).toISOString();
    v.challengeIds = v.challengeIds ? v.challengeIds.split(',').map((s) => s.trim()) : [];
    show('competitionResult', await api('POST', '/admin/competitions', v)); loadCompetitions();
  } catch (err) { show('competitionResult', { error: err.message }); }
});
$('refreshCompetitions').addEventListener('click', () => loadCompetitions().catch((e) => toast(e.message)));
$('finalizeBtn').addEventListener('click', async () => { try { show('finalizeResult', await api('POST', `/admin/competitions/${$('finalizeId').value}/finalize`)); loadCompetitions(); } catch (e) { toast(e.message); } });
$('refreshSubmissions').addEventListener('click', () => loadSubmissions().catch((e) => toast(e.message)));
$('evaluateBtn').addEventListener('click', async () => { try {
  show('evaluateResult', await api('POST', `/admin/submissions/${$('evaluateId').value}/evaluate`, { score: Number($('evaluateScore').value), note: $('evaluateNote').value }));
  loadSubmissions();
} catch (e) { toast(e.message); } });
$('rewardForm').addEventListener('submit', async (e) => {
  e.preventDefault(); try {
    const v = formValues(e.target);
    v.totalBudgetMinor = Number(v.totalBudgetMinor);
    v.allocations = v.allocations.split(',').map((pair) => { const [position, amountMinor] = pair.split(':').map(Number); return { position, amountMinor }; });
    show('rewardResult', await api('POST', '/admin/rewards', v)); loadRewards();
  } catch (err) { show('rewardResult', { error: err.message }); }
});
$('refreshRewards').addEventListener('click', () => loadRewards().catch((e) => toast(e.message)));
$('publishReward').addEventListener('click', async () => { try { show('rewardActionResult', await api('POST', `/admin/rewards/${$('rewardActionId').value}/publish`)); loadRewards(); } catch (e) { toast(e.message); } });
$('approveReward').addEventListener('click', async () => { try { show('rewardActionResult', await api('POST', `/admin/rewards/${$('rewardActionId').value}/approve`)); loadRewards(); } catch (e) { toast(e.message); } });
$('recordPayment').addEventListener('click', async () => { try { show('rewardActionResult', await api('POST', `/admin/rewards/awards/${$('awardId').value}/payment`, { reference: $('paymentRef').value })); loadRewards(); } catch (e) { toast(e.message); } });
$('markPaid').addEventListener('click', async () => { try { show('rewardActionResult', await api('POST', `/admin/rewards/awards/${$('awardId').value}/pay`)); loadRewards(); } catch (e) { toast(e.message); } });
$('searchUsers').addEventListener('click', async () => { try { show('userList', (await api('GET', `/admin/users?q=${encodeURIComponent($('userQuery').value)}`)).users); } catch (e) { toast(e.message); } });
async function setUserStatus(status) { try { show('userResult', await api('POST', `/admin/users/${$('userId').value}/status`, { status, reason: $('userReason').value })); } catch (e) { toast(e.message); } }
$('suspendUser').addEventListener('click', () => setUserStatus('suspended'));
$('restoreUser').addEventListener('click', () => setUserStatus('active'));
$('refreshReports').addEventListener('click', async () => { try { show('reportList', (await api('GET', '/admin/reports')).reports); } catch (e) { toast(e.message); } });
$('resolveReport').addEventListener('click', async () => { try { show('reportResult', await api('POST', `/admin/reports/${$('reportId').value}/resolve`, { action: $('reportAction').value, note: $('reportNote').value })); $('refreshReports').click(); } catch (e) { toast(e.message); } });
$('refreshAudit').addEventListener('click', async () => { try { show('auditList', (await api('GET', '/admin/audit')).entries); } catch (e) { toast(e.message); } });

if (state.token) {
  api('GET', '/me').then((d) => {
    if (d.user.role !== 'admin') return logout();
    state.user = d.user; $('adminName').textContent = d.user.displayName;
    $('login').classList.add('hidden'); $('console').classList.remove('hidden'); refreshAll();
  }).catch(() => logout());
} else showLogin();

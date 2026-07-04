/* NeuroScan — main.js */

const API = '';   // same origin; replace with 'http://localhost:5000' if running separately

/* ─── Tab Navigation ─── */
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${target}`).classList.add('active');
  });
});

/* ─── Feature Labels (friendly names) ─── */
const LABELS = {
  'MDVP:Fo(Hz)':   'Avg Vocal Freq (Hz)',
  'MDVP:Fhi(Hz)':  'Max Vocal Freq (Hz)',
  'MDVP:Flo(Hz)':  'Min Vocal Freq (Hz)',
  'MDVP:Jitter(%)':'Jitter (%)',
  'MDVP:Jitter(Abs)':'Jitter (Abs)',
  'MDVP:RAP':      'RAP',
  'MDVP:PPQ':      'PPQ',
  'Jitter:DDP':    'Jitter DDP',
  'MDVP:Shimmer':  'Shimmer',
  'MDVP:Shimmer(dB)':'Shimmer (dB)',
  'Shimmer:APQ3':  'Shimmer APQ3',
  'Shimmer:APQ5':  'Shimmer APQ5',
  'MDVP:APQ':      'MDVP APQ',
  'Shimmer:DDA':   'Shimmer DDA',
  'NHR':           'Noise-to-Harmonics Ratio',
  'HNR':           'Harmonics-to-Noise Ratio',
  'RPDE':          'RPDE',
  'DFA':           'DFA',
  'spread1':       'Spread 1',
  'spread2':       'Spread 2',
  'D2':            'D2',
  'PPE':           'PPE',
};

/* Sample data from a Parkinson's patient in the dataset */
const SAMPLE_PARKINSONS = {
  'MDVP:Fo(Hz)': 119.992, 'MDVP:Fhi(Hz)': 157.302, 'MDVP:Flo(Hz)': 74.997,
  'MDVP:Jitter(%)': 0.00784, 'MDVP:Jitter(Abs)': 0.00007, 'MDVP:RAP': 0.0037,
  'MDVP:PPQ': 0.00554, 'Jitter:DDP': 0.01109, 'MDVP:Shimmer': 0.04374,
  'MDVP:Shimmer(dB)': 0.426, 'Shimmer:APQ3': 0.02182, 'Shimmer:APQ5': 0.0313,
  'MDVP:APQ': 0.02971, 'Shimmer:DDA': 0.06545, 'NHR': 0.02211, 'HNR': 21.033,
  'RPDE': 0.414783, 'DFA': 0.815285, 'spread1': -4.813031, 'spread2': 0.266482,
  'D2': 2.301442, 'PPE': 0.284654
};

/* ─── Load Feature Columns & Build Form ─── */
let featureColumns = [];

async function loadFeatures() {
  try {
    const res = await fetch(`${API}/api/feature-columns`);
    const data = await res.json();
    featureColumns = data.features;
    buildForm(featureColumns);
    fetchHeroAccuracy();
  } catch (e) {
    document.getElementById('featureForm').innerHTML =
      '<p style="color:var(--danger)">Failed to load features. Is the Flask server running?</p>';
  }
}

function buildForm(cols) {
  const grid = document.getElementById('featureForm');
  grid.innerHTML = '';
  cols.forEach(col => {
    const group = document.createElement('div');
    group.className = 'field-group';
    group.innerHTML = `
      <label for="f_${sanitize(col)}">${LABELS[col] || col}</label>
      <input type="number" step="any" id="f_${sanitize(col)}" name="${col}" placeholder="0.0" />
    `;
    grid.appendChild(group);
  });
}

function sanitize(str) {
  return str.replace(/[^a-zA-Z0-9]/g, '_');
}

function getFormValues() {
  const vals = {};
  featureColumns.forEach(col => {
    const el = document.getElementById(`f_${sanitize(col)}`);
    vals[col] = el ? parseFloat(el.value) : 0;
  });
  return vals;
}

/* Fill sample data */
document.getElementById('fillSampleBtn').addEventListener('click', () => {
  featureColumns.forEach(col => {
    const el = document.getElementById(`f_${sanitize(col)}`);
    if (el && SAMPLE_PARKINSONS[col] !== undefined) {
      el.value = SAMPLE_PARKINSONS[col];
    }
  });
});

/* ─── Predict ─── */
document.getElementById('predictBtn').addEventListener('click', async () => {
  const btn = document.getElementById('predictBtn');
  btn.innerHTML = '<span class="spinner"></span> Analysing…';
  btn.disabled = true;

  const vals = getFormValues();
  const hasEmpty = featureColumns.some(col => {
    const el = document.getElementById(`f_${sanitize(col)}`);
    return !el || el.value === '';
  });

  if (hasEmpty) {
    showToast('Please fill all fields or use "Fill Sample Data".');
    btn.innerHTML = 'Run Analysis';
    btn.disabled = false;
    return;
  }

  try {
    const res = await fetch(`${API}/api/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(vals)
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    showResult(data);
  } catch (e) {
    showToast(`Error: ${e.message}`);
  }

  btn.innerHTML = 'Run Analysis';
  btn.disabled = false;
});

function showResult(data) {
  const panel = document.getElementById('resultPanel');
  const placeholder = panel.querySelector('.result-placeholder');
  const content = document.getElementById('resultContent');
  const verdict = document.getElementById('resultVerdict');

  placeholder.classList.add('hidden');
  content.classList.remove('hidden');

  const isPD = data.prediction === 1;

  verdict.className = `result-verdict ${isPD ? 'danger-bg' : 'healthy-bg'}`;
  document.getElementById('verdictIcon').textContent = isPD ? '⚠' : '✓';
  document.getElementById('verdictLabel').textContent = data.label;
  document.getElementById('verdictLabel').style.color = isPD ? 'var(--danger)' : 'var(--healthy)';
  document.getElementById('verdictConfidence').textContent = `${data.confidence}% confidence`;

  animateBar('barHealthy',    'pctHealthy',    data.probability_healthy);
  animateBar('barParkinsons', 'pctParkinsons', data.probability_parkinsons);
}

function animateBar(barId, pctId, value) {
  const bar = document.getElementById(barId);
  const pct = document.getElementById(pctId);
  setTimeout(() => { bar.style.width = value + '%'; }, 50);
  pct.textContent = value + '%';
}

/* ─── Hero Accuracy (from model comparison) ─── */
async function fetchHeroAccuracy() {
  try {
    const res = await fetch(`${API}/api/model-comparison`);
    const data = await res.json();
    const svm = data.models.find(m => m.model === 'SVM (Linear)');
    if (svm) {
      document.getElementById('hero-accuracy').textContent = svm.test_accuracy + '%';
    }
  } catch { /* silent */ }
}

/* ─── Model Comparison ─── */
document.getElementById('loadCompareBtn').addEventListener('click', async () => {
  const btn = document.getElementById('loadCompareBtn');
  btn.innerHTML = '<span class="spinner"></span> Loading…';
  btn.disabled = true;
  try {
    const res = await fetch(`${API}/api/model-comparison`);
    const data = await res.json();
    renderComparison(data.models);
  } catch (e) {
    document.getElementById('comparisonContent').innerHTML =
      `<p style="color:var(--danger)">Error: ${e.message}</p>`;
  }
});

function renderComparison(models) {
  const best = Math.max(...models.map(m => m.test_accuracy));
  const rows = models.map(m => {
    const isBest = m.test_accuracy === best;
    return `
      <tr class="${isBest ? 'best-row' : ''}">
        <td>${m.model}${isBest ? ' <span style="color:var(--accent);font-size:.7rem">★ best</span>' : ''}</td>
        <td><span class="acc-pill ${pillClass(m.train_accuracy)}">${m.train_accuracy}%</span></td>
        <td><span class="acc-pill ${pillClass(m.test_accuracy)}">${m.test_accuracy}%</span></td>
        <td style="color:var(--muted)">${m.kappa_score}</td>
      </tr>`;
  }).join('');

  document.getElementById('comparisonContent').innerHTML = `
    <table class="compare-table">
      <thead>
        <tr>
          <th>Model</th>
          <th>Train Accuracy</th>
          <th>Test Accuracy</th>
          <th>Kappa Score</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function pillClass(acc) {
  if (acc >= 95) return 'acc-high';
  if (acc >= 80) return 'acc-mid';
  return 'acc-low';
}

/* ─── Dataset Stats ─── */
document.getElementById('loadStatsBtn').addEventListener('click', async () => {
  const btn = document.getElementById('loadStatsBtn');
  btn.innerHTML = '<span class="spinner"></span> Loading…';
  btn.disabled = true;
  try {
    const res = await fetch(`${API}/api/dataset-stats`);
    const data = await res.json();
    renderStats(data);
  } catch (e) {
    document.getElementById('statsContent').innerHTML =
      `<p style="color:var(--danger)">Error: ${e.message}</p>`;
  }
});

function renderStats(data) {
  const pdPct = ((data.parkinsons / data.total) * 100).toFixed(1);
  const hPct  = ((data.healthy   / data.total) * 100).toFixed(1);

  const featureRows = data.features.map(f => {
    const diff = (f.parkinsons_mean - f.healthy_mean).toFixed(4);
    const cls  = parseFloat(diff) > 0 ? 'diff-higher' : 'diff-lower';
    const sign = parseFloat(diff) > 0 ? '+' : '';
    return `
      <tr>
        <td>${f.feature}</td>
        <td style="color:var(--healthy)">${f.healthy_mean}</td>
        <td style="color:var(--danger)">${f.parkinsons_mean}</td>
        <td><span class="diff-badge ${cls}">${sign}${diff}</span></td>
      </tr>`;
  }).join('');

  document.getElementById('statsContent').innerHTML = `
    <div class="stats-overview">
      <div class="stat-box">
        <div class="stat-num">${data.total}</div>
        <div class="stat-label">Total Records</div>
      </div>
      <div class="stat-box" style="border-color:rgba(240,101,90,.3)">
        <div class="stat-num" style="color:var(--danger)">${data.parkinsons}</div>
        <div class="stat-label">Parkinson's (${pdPct}%)</div>
      </div>
      <div class="stat-box" style="border-color:rgba(62,207,142,.3)">
        <div class="stat-num" style="color:var(--healthy)">${data.healthy}</div>
        <div class="stat-label">Healthy (${hPct}%)</div>
      </div>
    </div>

    <h3 style="font-family:var(--font-disp);font-size:1.1rem;margin-bottom:14px;color:#fff">
      Key Feature Means by Status
    </h3>
    <table class="feature-table">
      <thead>
        <tr>
          <th>Feature</th>
          <th style="color:var(--healthy)">Healthy Mean</th>
          <th style="color:var(--danger)">Parkinson's Mean</th>
          <th>Difference</th>
        </tr>
      </thead>
      <tbody>${featureRows}</tbody>
    </table>`;
}

/* ─── Toast ─── */
function showToast(msg) {
  const t = document.createElement('div');
  t.textContent = msg;
  Object.assign(t.style, {
    position: 'fixed', bottom: '24px', left: '50%', transform: 'translateX(-50%)',
    background: '#2a2f42', color: '#e8eaf2', padding: '12px 24px',
    borderRadius: '8px', fontSize: '.875rem', zIndex: '9999',
    border: '1px solid var(--border)', boxShadow: '0 4px 20px rgba(0,0,0,.4)'
  });
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

/* ─── Init ─── */
loadFeatures();

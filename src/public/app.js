document.addEventListener('DOMContentLoaded', () => {
  // Set default date input to today
  document.getElementById('mealDate').value = new Date().toISOString().split('T')[0];

  // Tab Navigation
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      const target = document.getElementById(`tab-${btn.dataset.tab}`);
      if (target) target.classList.add('active');
    });
  });

  // Load all initial data
  loadDashboard();

  // Add Meal Form
  document.getElementById('addMealForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      date: document.getElementById('mealDate').value,
      meal_type: document.getElementById('mealType').value,
      description: document.getElementById('mealDesc').value,
      calories: document.getElementById('mealCal').value ? parseInt(document.getElementById('mealCal').value) : null,
      protein: document.getElementById('mealProtein').value ? parseFloat(document.getElementById('mealProtein').value) : null,
      carbs: document.getElementById('mealCarbs').value ? parseFloat(document.getElementById('mealCarbs').value) : null,
      fat: document.getElementById('mealFat').value ? parseFloat(document.getElementById('mealFat').value) : null,
    };

    try {
      const res = await fetch('/api/meals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        document.getElementById('mealDesc').value = '';
        document.getElementById('mealCal').value = '';
        document.getElementById('mealProtein').value = '';
        document.getElementById('mealCarbs').value = '';
        document.getElementById('mealFat').value = '';
        loadDashboard();
      }
    } catch (err) {
      alert('Error adding meal: ' + err.message);
    }
  });

  // Export Buttons
  document.getElementById('copyClipboardBtn').addEventListener('click', async () => {
    const res = await fetch('/api/shopping-list?format=markdown');
    const text = await res.text();
    await navigator.clipboard.writeText(text);
    alert('📋 Shopping list copied to clipboard!');
  });

  document.getElementById('downloadNotesBtn').addEventListener('click', async () => {
    const res = await fetch('/api/shopping-list?format=apple_notes');
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BiteBoard-ShoppingList-${new Date().toISOString().split('T')[0]}.txt`;
    a.click();
  });

  // UK Search
  document.getElementById('ukSearchBtn').addEventListener('click', async () => {
    const q = document.getElementById('ukQuery').value.trim();
    if (!q) return;
    const res = await fetch(`/api/lookup?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    const resultBox = document.getElementById('ukResult');
    resultBox.style.display = 'block';

    if (data.product_name) {
      const n = data.nutriments || {};
      resultBox.innerHTML = `
        <h4 style="color:#fff; font-size:16px; margin-bottom:6px;">${data.product_name}</h4>
        <p style="font-size:12px; color:#94a3b8; margin-bottom:8px;">Brand: ${data.brand || 'N/A'} ${data.barcode ? '• Barcode: ' + data.barcode : ''}</p>
        <div style="display:flex; gap:12px; font-size:13px; color:#93c5fd;">
          <div>Calories: <strong>${n["energy-kcal_100g"] || '--'} kcal/100g</strong></div>
          <div>Protein: <strong>${n["proteins_100g"] || 0}g</strong></div>
          <div>Carbs: <strong>${n["carbohydrates_100g"] || 0}g</strong></div>
          <div>Fat: <strong>${n["fat_100g"] || 0}g</strong></div>
        </div>
      `;
    } else {
      resultBox.innerHTML = `<p style="color:#ef4444;">No UK product matches found.</p>`;
    }
  });

  // Email Trigger
  document.getElementById('triggerEmailBtn').addEventListener('click', async () => {
    const btn = document.getElementById('triggerEmailBtn');
    btn.disabled = true;
    btn.innerHTML = '<span>⏳</span> Sending...';
    try {
      const res = await fetch('/api/email/trigger', { method: 'POST' });
      const data = await res.json();
      alert('📧 Email report compiled and sent successfully!');
    } catch (err) {
      alert('Failed to send email: ' + err.message);
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<span>📧</span> Send Weekly Email';
    }
  });

  // Settings Modal
  const settingsModal = document.getElementById('settingsModal');
  document.getElementById('openSettingsBtn').addEventListener('click', async () => {
    const res = await fetch('/api/settings');
    const settings = await res.json();
    document.getElementById('setCal').value = settings.target_calories || 2600;
    document.getElementById('setProtein').value = settings.target_protein || 100;
    document.getElementById('setFiber').value = settings.target_fiber || 38;
    document.getElementById('setEmail').value = settings.email_recipient || 'Saad2379@gmail.com';
    settingsModal.classList.add('active');
  });

  document.getElementById('closeSettingsBtn').addEventListener('click', () => {
    settingsModal.classList.remove('active');
  });

  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      target_calories: document.getElementById('setCal').value,
      target_protein: document.getElementById('setProtein').value,
      target_fiber: document.getElementById('setFiber').value,
      email_recipient: document.getElementById('setEmail').value,
    };
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    settingsModal.classList.remove('active');
    loadDashboard();
  });
});

async function loadDashboard() {
  await Promise.all([
    fetchSummary(),
    fetchMeals(),
    fetchRecommendations(),
    fetchShoppingList()
  ]);
}

async function fetchSummary() {
  const res = await fetch('/api/summary');
  const data = await res.json();

  if (data && data.health_grade) {
    document.getElementById('completenessVal').innerText = `${data.completeness_score}%`;
    document.getElementById('completenessSub').innerText = `${data.calories_days_count} / 7 Days Logged`;

    document.getElementById('gradeVal').innerText = data.health_grade;
    document.getElementById('avgCalVal').innerText = `~${data.avg_calories}`;
    document.getElementById('avgCalSub').innerText = `Target: ${data.targets?.calories || 2600} kcal`;

    document.getElementById('plantScoreVal').innerHTML = `${data.plant_diversity_count} <span class="unit">/ 30</span>`;

    // Macro bars
    document.getElementById('barCarbs').style.width = `${data.pct_carbs}%`;
    document.getElementById('barCarbs').innerText = `Carbs ${data.pct_carbs}%`;
    document.getElementById('barProtein').style.width = `${data.pct_protein}%`;
    document.getElementById('barProtein').innerText = `Protein ${data.pct_protein}%`;
    document.getElementById('barFat').style.width = `${data.pct_fat}%`;
    document.getElementById('barFat').innerText = `Fat ${data.pct_fat}%`;

    document.getElementById('carbsGrams').innerText = `${data.avg_carbs}g`;
    document.getElementById('carbsPct').innerText = `${data.pct_carbs}%`;
    document.getElementById('proteinGrams').innerText = `${data.avg_protein}g`;
    document.getElementById('proteinPct').innerText = `${data.pct_protein}%`;
    document.getElementById('fatGrams').innerText = `${data.avg_fat}g`;
    document.getElementById('fatPct').innerText = `${data.pct_fat}%`;
    document.getElementById('fiberGrams').innerText = `${data.avg_fiber}g`;
  }
}

async function fetchMeals() {
  const res = await fetch('/api/meals');
  const meals = await res.json();
  const tbody = document.getElementById('mealsTableBody');

  if (!meals || meals.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#94a3b8;">No meals logged yet. Use the form above or ask OpenClaw!</td></tr>`;
    return;
  }

  tbody.innerHTML = meals.map(m => {
    const flagsHtml = [];
    if (m.flags?.fruit) flagsHtml.push(`<span class="tag-badge">Fruit</span>`);
    if (m.flags?.vegetable) flagsHtml.push(`<span class="tag-badge">Veggie</span>`);
    if (m.flags?.omega3) flagsHtml.push(`<span class="tag-badge">Omega-3</span>`);
    if (m.flags?.legume) flagsHtml.push(`<span class="tag-badge">Legume</span>`);

    const estTag = m.estimated ? `<span style="font-size:11px; color:#94a3b8;"> (est)</span>` : '';
    const calText = m.calories ? `<strong>${m.calories}</strong> kcal${estTag}` : `<span style="color:#ef4444;">--</span>`;
    const macroText = (m.protein || m.carbs || m.fat) ? `${m.protein || 0}g / ${m.carbs || 0}g / ${m.fat || 0}g / ${m.fiber || 0}g` : '--';

    return `
      <tr>
        <td><strong>${m.date}</strong></td>
        <td>${m.meal_type}</td>
        <td>${m.description} ${m.brand ? `<small style="color:#94a3b8;">(${m.brand})</small>` : ''}</td>
        <td>${calText}</td>
        <td><small style="color:#cbd5e1;">${macroText}</small></td>
        <td>${flagsHtml.join('') || '<small style="color:#64748b;">Standard</small>'}</td>
        <td><button onclick="deleteMeal('${m.id}')" class="btn btn-secondary" style="padding:4px 8px; font-size:12px;">🗑️</button></td>
      </tr>
    `;
  }).join('');
}

async function deleteMeal(id) {
  if (confirm('Delete this meal entry?')) {
    await fetch(`/api/meals/${id}`, { method: 'DELETE' });
    loadDashboard();
  }
}

async function fetchRecommendations() {
  const res = await fetch('/api/recommendations');
  const recs = await res.json();
  const container = document.getElementById('recsContainer');

  container.innerHTML = recs.map(r => `
    <div class="rec-card">
      <div class="rec-title">${r.title}</div>
      <div class="rec-meta">
        <span>${r.meal_type} • ${r.prep_time}</span>
        <span style="color:#10b981; font-weight:bold;">~${r.macros.calories} kcal</span>
      </div>
      <p style="font-size:13px; color:#cbd5e1; line-height:1.4;">${r.description}</p>
      <div>
        ${r.tags.map(t => `<span class="tag-badge">${t}</span>`).join('')}
      </div>
      <button onclick="quickAddRec('${r.meal_type}', '${r.title.replace(/'/g, "\\'")}', ${r.macros.calories}, ${r.macros.protein}, ${r.macros.carbs}, ${r.macros.fat})" class="btn btn-secondary" style="font-size:12px; margin-top:6px;">➕ Log This Meal</button>
    </div>
  `).join('');
}

async function quickAddRec(meal_type, description, calories, protein, carbs, fat) {
  const date = new Date().toISOString().split('T')[0];
  await fetch('/api/meals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ date, meal_type, description, calories, protein, carbs, fat })
  });
  loadDashboard();
}

async function fetchShoppingList() {
  const res = await fetch('/api/shopping-list');
  const listObj = await res.json();
  const container = document.getElementById('shoppingContainer');

  container.innerHTML = `
    <div class="shopping-section">
      <h4>🥦 Fresh Produce</h4>
      <ul class="shopping-list-ul">
        ${listObj.produce.map(i => `<li>[ ] ${i}</li>`).join('')}
      </ul>
    </div>
    <div class="shopping-section">
      <h4>🥩 Chilled & Proteins</h4>
      <ul class="shopping-list-ul">
        ${listObj.chilled.map(i => `<li>[ ] ${i}</li>`).join('')}
      </ul>
    </div>
    <div class="shopping-section">
      <h4>🌾 Grains & Seeds</h4>
      <ul class="shopping-list-ul">
        ${listObj.pantry.map(i => `<li>[ ] ${i}</li>`).join('')}
      </ul>
    </div>
    <div class="shopping-section">
      <h4>🥫 Storecupboard</h4>
      <ul class="shopping-list-ul">
        ${listObj.storecupboard.map(i => `<li>[ ] ${i}</li>`).join('')}
      </ul>
    </div>
  `;
}

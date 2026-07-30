const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DATABASE_PATH || path.join(__dirname, '../../data/biteboard.db');

// Ensure directory exists
const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

let db = null;
let isNative = false;

try {
  const { DatabaseSync } = require('node:sqlite');
  db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  isNative = true;
} catch (e1) {
  try {
    const Database = require('better-sqlite3');
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    isNative = true;
  } catch (e2) {
    console.log('[Database] Native sqlite modules unavailable. Operating on JSON File Storage mode.');
  }
}

// JSON Store Fallback File
const JSON_STORE_PATH = path.join(dbDir, 'biteboard_data.json');

function loadJsonStore() {
  if (!fs.existsSync(JSON_STORE_PATH)) {
    const defaultData = {
      meals: [],
      meal_categories: [],
      user_settings: {
        target_calories: '2600',
        target_protein: '100',
        target_fiber: '38',
        target_carbs: '325',
        target_fat: '85',
        email_recipient: 'Saad2379@gmail.com',
        user_name: 'Saad Imran',
        user_age: '27',
      },
      weekly_summaries: [],
      next_meal_id: 1,
    };
    fs.writeFileSync(JSON_STORE_PATH, JSON.stringify(defaultData, null, 2));
    return defaultData;
  }
  try {
    return JSON.parse(fs.readFileSync(JSON_STORE_PATH, 'utf8'));
  } catch {
    return { meals: [], user_settings: {}, weekly_summaries: [], next_meal_id: 1 };
  }
}

function saveJsonStore(store) {
  fs.writeFileSync(JSON_STORE_PATH, JSON.stringify(store, null, 2));
}

function initDb() {
  if (isNative) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS meals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        meal_type TEXT NOT NULL,
        description TEXT NOT NULL,
        barcode TEXT,
        brand TEXT,
        calories INTEGER,
        carbs REAL,
        protein REAL,
        fat REAL,
        fiber REAL,
        estimated INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS meal_categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        meal_id INTEGER NOT NULL,
        fruit INTEGER DEFAULT 0,
        vegetable INTEGER DEFAULT 0,
        omega3 INTEGER DEFAULT 0,
        legume INTEGER DEFAULT 0,
        plant_name TEXT,
        FOREIGN KEY (meal_id) REFERENCES meals(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS user_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS weekly_summaries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        week_start TEXT NOT NULL UNIQUE,
        completeness_score INTEGER,
        health_grade TEXT,
        avg_calories INTEGER,
        avg_carbs REAL,
        avg_protein REAL,
        avg_fat REAL,
        avg_fiber REAL,
        plant_diversity_count INTEGER,
        summary_json TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const insertSetting = db.prepare('INSERT OR IGNORE INTO user_settings (key, value) VALUES (?, ?)');
    insertSetting.run('target_calories', '2600');
    insertSetting.run('target_protein', '100');
    insertSetting.run('target_fiber', '38');
    insertSetting.run('target_carbs', '325');
    insertSetting.run('target_fat', '85');
    insertSetting.run('email_recipient', 'Saad2379@gmail.com');
    insertSetting.run('user_name', 'Saad Imran');
    insertSetting.run('user_age', '27');
  } else {
    loadJsonStore();
  }
}

function addMeal({ date, meal_type, description, barcode, brand, calories, carbs, protein, fat, fiber, estimated, flags, plant_names }) {
  if (isNative) {
    const insertMealStmt = db.prepare(`
      INSERT INTO meals (date, meal_type, description, barcode, brand, calories, carbs, protein, fat, fiber, estimated)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const info = insertMealStmt.run(
      date, meal_type, description, barcode || null, brand || null,
      calories != null ? calories : null,
      carbs != null ? carbs : null,
      protein != null ? protein : null,
      fat != null ? fat : null,
      fiber != null ? fiber : null,
      estimated ? 1 : 0
    );
    const mealId = info.lastInsertRowid;

    if (flags) {
      const insertCat = db.prepare(`
        INSERT INTO meal_categories (meal_id, fruit, vegetable, omega3, legume, plant_name)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const plantNameStr = Array.isArray(plant_names) ? plant_names.join(',') : (plant_names || '');
      insertCat.run(mealId, flags.fruit ? 1 : 0, flags.vegetable ? 1 : 0, flags.omega3 ? 1 : 0, flags.legume ? 1 : 0, plantNameStr);
    }
    return getMealById(mealId);
  } else {
    const store = loadJsonStore();
    const mealId = store.next_meal_id++;
    const now = new Date().toISOString();
    const mealRecord = {
      id: mealId,
      date,
      meal_type,
      description,
      barcode: barcode || null,
      brand: brand || null,
      calories: calories != null ? calories : null,
      carbs: carbs != null ? carbs : null,
      protein: protein != null ? protein : null,
      fat: fat != null ? fat : null,
      fiber: fiber != null ? fiber : null,
      estimated: Boolean(estimated),
      flags: flags || { fruit: false, vegetable: false, omega3: false, legume: false },
      plant_names: Array.isArray(plant_names) ? plant_names : [],
      created_at: now,
      updated_at: now,
    };
    store.meals.push(mealRecord);
    saveJsonStore(store);
    return mealRecord;
  }
}

function getMealById(id) {
  if (isNative) {
    const meal = db.prepare('SELECT * FROM meals WHERE id = ?').get(id);
    if (!meal) return null;
    const categories = db.prepare('SELECT * FROM meal_categories WHERE meal_id = ?').get(id);
    return {
      ...meal,
      estimated: Boolean(meal.estimated),
      flags: categories ? {
        fruit: Boolean(categories.fruit),
        vegetable: Boolean(categories.vegetable),
        omega3: Boolean(categories.omega3),
        legume: Boolean(categories.legume),
      } : { fruit: false, vegetable: false, omega3: false, legume: false },
      plant_names: categories && categories.plant_name ? categories.plant_name.split(',').filter(Boolean) : []
    };
  } else {
    const store = loadJsonStore();
    return store.meals.find(m => m.id === id) || null;
  }
}

function updateMeal(id, updates) {
  if (isNative) {
    const current = getMealById(id);
    if (!current) return null;
    const newMeal = { ...current, ...updates, updated_at: new Date().toISOString() };
    const updateStmt = db.prepare(`
      UPDATE meals
      SET date = ?, meal_type = ?, description = ?, barcode = ?, brand = ?, calories = ?, carbs = ?, protein = ?, fat = ?, fiber = ?, estimated = ?, updated_at = ?
      WHERE id = ?
    `);
    updateStmt.run(
      newMeal.date, newMeal.meal_type, newMeal.description, newMeal.barcode || null, newMeal.brand || null,
      newMeal.calories != null ? newMeal.calories : null,
      newMeal.carbs != null ? newMeal.carbs : null,
      newMeal.protein != null ? newMeal.protein : null,
      newMeal.fat != null ? newMeal.fat : null,
      newMeal.fiber != null ? newMeal.fiber : null,
      newMeal.estimated ? 1 : 0, newMeal.updated_at, id
    );
    if (updates.flags) {
      db.prepare('DELETE FROM meal_categories WHERE meal_id = ?').run(id);
      const insertCat = db.prepare(`
        INSERT INTO meal_categories (meal_id, fruit, vegetable, omega3, legume, plant_name)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const plantNameStr = Array.isArray(updates.plant_names) ? updates.plant_names.join(',') : '';
      insertCat.run(id, updates.flags.fruit ? 1 : 0, updates.flags.vegetable ? 1 : 0, updates.flags.omega3 ? 1 : 0, updates.flags.legume ? 1 : 0, plantNameStr);
    }
    return getMealById(id);
  } else {
    const store = loadJsonStore();
    const idx = store.meals.findIndex(m => m.id === id);
    if (idx === -1) return null;
    store.meals[idx] = { ...store.meals[idx], ...updates, updated_at: new Date().toISOString() };
    saveJsonStore(store);
    return store.meals[idx];
  }
}

function deleteMeal(id) {
  if (isNative) {
    const result = db.prepare('DELETE FROM meals WHERE id = ?').run(id);
    return result.changes > 0;
  } else {
    const store = loadJsonStore();
    const initialLen = store.meals.length;
    store.meals = store.meals.filter(m => m.id !== id);
    if (store.meals.length !== initialLen) {
      saveJsonStore(store);
      return true;
    }
    return false;
  }
}

function getMealsByDateRange(startDate, endDate) {
  if (isNative) {
    const rows = db.prepare('SELECT id FROM meals WHERE date >= ? AND date <= ? ORDER BY date ASC, id ASC').all(startDate, endDate);
    return rows.map(r => getMealById(r.id));
  } else {
    const store = loadJsonStore();
    return store.meals.filter(m => m.date >= startDate && m.date <= endDate);
  }
}

function getAllMeals() {
  if (isNative) {
    const rows = db.prepare('SELECT id FROM meals ORDER BY date DESC, id DESC').all();
    return rows.map(r => getMealById(r.id));
  } else {
    const store = loadJsonStore();
    return [...store.meals].sort((a, b) => b.date.localeCompare(a.date));
  }
}

function getSettings() {
  if (isNative) {
    const rows = db.prepare('SELECT key, value FROM user_settings').all();
    const settings = {};
    for (const r of rows) settings[r.key] = r.value;
    return settings;
  } else {
    const store = loadJsonStore();
    return store.user_settings || {};
  }
}

function setSetting(key, value) {
  if (isNative) {
    db.prepare('INSERT OR REPLACE INTO user_settings (key, value) VALUES (?, ?)').run(key, String(value));
  } else {
    const store = loadJsonStore();
    if (!store.user_settings) store.user_settings = {};
    store.user_settings[key] = String(value);
    saveJsonStore(store);
  }
}

function saveWeeklySummary(summaryData) {
  if (isNative) {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO weekly_summaries (week_start, completeness_score, health_grade, avg_calories, avg_carbs, avg_protein, avg_fat, avg_fiber, plant_diversity_count, summary_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      summaryData.week_start, summaryData.completeness_score, summaryData.health_grade,
      summaryData.avg_calories, summaryData.avg_carbs, summaryData.avg_protein,
      summaryData.avg_fat, summaryData.avg_fiber, summaryData.plant_diversity_count,
      JSON.stringify(summaryData)
    );
  } else {
    const store = loadJsonStore();
    if (!store.weekly_summaries) store.weekly_summaries = [];
    const idx = store.weekly_summaries.findIndex(s => s.week_start === summaryData.week_start);
    if (idx !== -1) store.weekly_summaries[idx] = summaryData;
    else store.weekly_summaries.push(summaryData);
    saveJsonStore(store);
  }
}

function getWeeklySummaries() {
  if (isNative) {
    const rows = db.prepare('SELECT * FROM weekly_summaries ORDER BY week_start DESC').all();
    return rows.map(r => ({
      ...r,
      summary_json: r.summary_json ? JSON.parse(r.summary_json) : null
    }));
  } else {
    const store = loadJsonStore();
    return store.weekly_summaries || [];
  }
}

initDb();

module.exports = {
  db,
  initDb,
  addMeal,
  getMealById,
  updateMeal,
  deleteMeal,
  getMealsByDateRange,
  getAllMeals,
  getSettings,
  setSetting,
  saveWeeklySummary,
  getWeeklySummaries,
};

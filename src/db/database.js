const { getFirestore } = require('firebase-admin/firestore');
const { initializeApp, getApps } = require('firebase-admin/app');

// Ensure firebase-admin is initialized
if (getApps().length === 0) {
  initializeApp();
}

const db = getFirestore();

// Helper to convert Firestore timestamp to ISO string
function formatDoc(doc) {
  if (!doc.exists) return null;
  const data = doc.data();
  return { id: doc.id, ...data };
}

async function addMeal({ date, meal_type, description, barcode, brand, calories, carbs, protein, fat, fiber, estimated, flags, plant_names }) {
  const now = new Date().toISOString();
  
  const mealData = {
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
    plant_names: Array.isArray(plant_names) ? plant_names : (plant_names ? plant_names.split(',').filter(Boolean) : []),
    created_at: now,
    updated_at: now
  };

  const docRef = await db.collection('meals').add(mealData);
  const doc = await docRef.get();
  return formatDoc(doc);
}

async function getMealById(id) {
  const doc = await db.collection('meals').doc(id).get();
  return formatDoc(doc);
}

async function updateMeal(id, updates) {
  const docRef = db.collection('meals').doc(id);
  const now = new Date().toISOString();
  
  const updatesWithTime = { ...updates, updated_at: now };
  await docRef.set(updatesWithTime, { merge: true });
  
  const updatedDoc = await docRef.get();
  return formatDoc(updatedDoc);
}

async function deleteMeal(id) {
  await db.collection('meals').doc(id).delete();
  return true; 
}

async function getMealsByDateRange(startDate, endDate) {
  const snapshot = await db.collection('meals')
    .where('date', '>=', startDate)
    .where('date', '<=', endDate)
    .orderBy('date', 'asc')
    .get();
    
  return snapshot.docs.map(formatDoc);
}

async function getAllMeals() {
  const snapshot = await db.collection('meals')
    .orderBy('date', 'desc')
    .get();
    
  return snapshot.docs.map(formatDoc);
}

async function getSettings() {
  const doc = await db.collection('user_settings').doc('settings').get();
  if (!doc.exists) {
    const defaultSettings = {
      target_calories: '2600',
      target_protein: '100',
      target_fiber: '38',
      target_carbs: '325',
      target_fat: '85',
      email_recipient: 'Saad2379@gmail.com',
      user_name: 'Saad Imran',
      user_age: '27'
    };
    await db.collection('user_settings').doc('settings').set(defaultSettings);
    return defaultSettings;
  }
  return doc.data();
}

async function setSetting(key, value) {
  const docRef = db.collection('user_settings').doc('settings');
  await docRef.set({ [key]: String(value) }, { merge: true });
}

async function saveWeeklySummary(summaryData) {
  await db.collection('weekly_summaries')
    .doc(summaryData.week_start)
    .set(summaryData);
}

async function getWeeklySummaries() {
  const snapshot = await db.collection('weekly_summaries')
    .orderBy('week_start', 'desc')
    .get();
    
  return snapshot.docs.map(formatDoc);
}

module.exports = {
  db,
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

const { getFirestore } = require('firebase-admin/firestore');
const { initializeApp } = require('firebase-admin/app');

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';

initializeApp({ projectId: 'biteboard-cfea5' });
const db = getFirestore();

async function seed() {
  const meals = [
    {
      date: new Date().toISOString().split('T')[0],
      meal_type: 'Breakfast',
      description: 'Oatmeal with berries',
      calories: 350,
      carbs: 60,
      protein: 10,
      fat: 5,
      fiber: 8,
      created_at: new Date().toISOString()
    },
    {
      date: new Date().toISOString().split('T')[0],
      meal_type: 'Lunch',
      description: 'Grilled Chicken Salad',
      calories: 450,
      carbs: 20,
      protein: 40,
      fat: 15,
      fiber: 5,
      created_at: new Date().toISOString()
    },
    {
      date: new Date().toISOString().split('T')[0],
      meal_type: 'Dinner',
      description: 'Salmon with Quinoa',
      calories: 600,
      carbs: 45,
      protein: 35,
      fat: 25,
      fiber: 6,
      created_at: new Date().toISOString()
    }
  ];

  for (const meal of meals) {
    await db.collection('meals').add(meal);
  }
  
  await db.collection('user_settings').doc('settings').set({
    target_calories: '2000',
    target_protein: '150',
    target_fiber: '30',
    target_carbs: '250',
    target_fat: '60',
    email_recipient: 'test@example.com',
    user_name: 'Test User'
  });
  
  console.log('Dummy data seeded successfully.');
}

seed().catch(console.error);

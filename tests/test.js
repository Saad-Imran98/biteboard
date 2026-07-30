const assert = require('assert');
const path = require('path');
const fs = require('fs');

// Set test DB path
process.env.DATABASE_PATH = path.join(__dirname, 'test_biteboard.db');

const db = require('../src/db/database');
const { resolveMealData, extractGrammage } = require('../src/services/nutritionApi');
const { analyzeWeekNutrition } = require('../src/services/analyzer');
const { generateMealRecommendations } = require('../src/services/recommender');
const { generateShoppingList, formatShoppingListMarkdown } = require('../src/services/shoppingList');
const { createMcpServer } = require('../src/mcp/mcpServer');

async function runTests() {
  console.log('🧪 Running BiteBoard test suite...');

  // Test 1: Database CRUD
  const meal = db.addMeal({
    date: '2026-01-05',
    meal_type: 'Breakfast',
    description: 'Oats with blueberries and walnuts',
    calories: 450,
    protein: 15,
    carbs: 60,
    fat: 12,
    fiber: 8,
    flags: { fruit: true, vegetable: false, omega3: true, legume: false },
    plant_names: ['oats', 'blueberries', 'walnuts']
  });

  assert.strictEqual(meal.description, 'Oats with blueberries and walnuts');
  assert.strictEqual(meal.calories, 450);
  assert.strictEqual(meal.flags.fruit, true);
  assert.strictEqual(meal.flags.omega3, true);
  console.log('✅ DB Meal Insertion & Flag storage passed');

  // Test 2: Grammage extraction
  assert.strictEqual(extractGrammage('150g salmon fillet'), 150);
  assert.strictEqual(extractGrammage('0.5kg chicken'), 500);
  assert.strictEqual(extractGrammage('bowl of berries'), 300);
  console.log('✅ Grammage Extraction passed');

  // Test 3: Nutrition Analyzer
  const meals = db.getAllMeals();
  const summary = analyzeWeekNutrition(meals, { target_calories: '2600', target_protein: '100' });
  assert.strictEqual(summary.logged_days_count, 1);
  assert.strictEqual(summary.avg_calories, 450);
  assert.strictEqual(summary.pct_carbs + summary.pct_protein + summary.pct_fat, 100);
  assert.strictEqual(summary.plant_diversity_count, 3);
  console.log('✅ Nutrition Analyzer & Macro sum passed');

  // Test 4: Meal Recommendations
  const recs = generateMealRecommendations(summary);
  assert.ok(recs.length > 0);
  console.log('✅ Smart Meal Recommender passed');

  // Test 5: Shopping List Exporter
  const shopObj = generateShoppingList(summary);
  const shopMd = formatShoppingListMarkdown(shopObj);
  assert.ok(shopMd.includes('Fresh Produce'));
  console.log('✅ Shopping List Exporter passed');

  // Test 6: MCP Server
  const mcp = createMcpServer();
  assert.ok(mcp);
  console.log('✅ MCP Server Initialization passed');

  // Cleanup test DB
  if (fs.existsSync(process.env.DATABASE_PATH)) {
    fs.unlinkSync(process.env.DATABASE_PATH);
  }

  console.log('🎉 ALL 6 TEST SUITES PASSED CLEANLY!');
}

runTests().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});

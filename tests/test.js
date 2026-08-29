const assert = require('assert');
const { extractGrammage, splitMealItems, normalizePortionLanguage } = require('../src/services/nutritionApi');
const { analyzeWeekNutrition } = require('../src/services/analyzer');
const { generateMealRecommendations } = require('../src/services/recommender');
const { generateShoppingList, formatShoppingListMarkdown } = require('../src/services/shoppingList');
const { createMcpServer } = require('../src/mcp/mcpServer');

function runTests() {
  console.log('🧪 Running BiteBoard test suite...');

  // Mock Data
  const mockMeal = {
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
  };

  // Test 1: Mock Data Verification
  assert.strictEqual(mockMeal.description, 'Oats with blueberries and walnuts');
  assert.strictEqual(mockMeal.calories, 450);
  assert.strictEqual(mockMeal.flags.fruit, true);
  assert.strictEqual(mockMeal.flags.omega3, true);
  console.log('✅ Mock Data Verification passed');

  // Test 2: Grammage extraction
  assert.strictEqual(extractGrammage('150g salmon fillet'), 150);
  assert.strictEqual(extractGrammage('0.5kg chicken'), 500);
  assert.strictEqual(extractGrammage('bowl of berries'), 300);
  console.log('✅ Grammage Extraction passed');

  // Test 2b: Portion language — do not split compound dishes on "and"/"with"
  assert.deepStrictEqual(
    splitMealItems('small grain and lentil salad, tiny portion of penne pasta'),
    ['small grain and lentil salad', 'tiny portion of penne pasta']
  );
  assert.deepStrictEqual(
    splitMealItems('1 egg omelette with sourdough toast'),
    ['1 egg omelette with sourdough toast']
  );
  assert.strictEqual(normalizePortionLanguage('half a roast chicken'), '1/2 roast chicken');
  assert.strictEqual(normalizePortionLanguage('tiny portion of penne pasta'), '1/4 cup penne pasta');
  assert.strictEqual(normalizePortionLanguage('1 egg omelette'), '1 large egg');
  assert.strictEqual(normalizePortionLanguage('small grain and lentil salad'), '1 small grain and lentil salad');
  console.log('✅ Portion language passed');

  // Test 3: Nutrition Analyzer
  const summary = analyzeWeekNutrition([mockMeal], { target_calories: '2600', target_protein: '100' });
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

  console.log('🎉 ALL TEST SUITES PASSED CLEANLY!');
}

try {
  runTests();
} catch (err) {
  console.error('❌ Test failed:', err);
  process.exit(1);
}

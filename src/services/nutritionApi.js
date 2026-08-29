const https = require('https');
const http = require('http');

const DEFAULT_TIMEOUT = 5000;
const USER_AGENT = 'BiteBoard-NutritionEngine/2.0 (github.com/saad-imran98/openclaw)';

function fetchJson(url, options = {}) {
  return new Promise((resolve) => {
    const client = url.startsWith('https') ? https : http;
    const reqOptions = {
      headers: { 'User-Agent': USER_AGENT, ...(options.headers || {}) },
      timeout: DEFAULT_TIMEOUT,
      method: options.method || 'GET'
    };

    const req = client.request(url, reqOptions, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

const FRUIT_TAG_PREFIXES = ["en:fruits", "en:berries", "en:apples", "en:bananas", "en:citrus-fruits", "en:grapes", "en:melons", "en:peaches", "en:pears", "en:plums", "en:cherries", "en:strawberries", "en:blueberries", "en:raspberries", "en:mangos", "en:pineapples"];
const VEGETABLE_TAG_PREFIXES = ["en:vegetables", "en:salads", "en:tomatoes", "en:cabbages", "en:squashes", "en:mushrooms", "en:broccolis", "en:spinachs", "en:carrots", "en:cucumbers", "en:lettuces", "en:peppers", "en:onions"];
const LEGUME_TAG_PREFIXES = ["en:legumes", "en:pulses", "en:beans", "en:chickpeas", "en:lentils", "en:peas", "en:soybeans", "en:tofu", "en:tempeh", "en:edamame", "en:hummus"];
const OMEGA3_TAG_PREFIXES = ["en:fatty-fishes", "en:salmons", "en:mackerels", "en:sardines", "en:herrings", "en:anchovies", "en:trouts", "en:tunas", "en:walnuts", "en:chia-seeds", "en:flax-seeds", "en:linseeds", "en:fish-oils", "en:omega-3-fatty-acids"];

const FRUIT_KEYWORDS = ['fruit', 'apple', 'banana', 'berries', 'berry', 'orange', 'grape', 'melon', 'strawberry', 'blueberry', 'raspberry', 'blackberry', 'mango', 'peach', 'pear', 'cherry', 'plum', 'kiwi', 'pineapple', 'fig', 'date', 'grapefruit'];
const OMEGA3_KEYWORDS = ['salmon', 'mackerel', 'sardine', 'tuna', 'trout', 'herring', 'anchovy', 'chia', 'flax', 'linseed', 'walnut', 'omega', 'fish oil'];
const VEGGIE_KEYWORDS = ['spinach', 'broccoli', 'veggie', 'vegetable', 'lettuce', 'tomato', 'cucumber', 'carrot', 'kale', 'salad', 'zucchini', 'asparagus', 'cauliflower', 'cabbage', 'pepper', 'celery', 'onion', 'mushroom', 'squash'];
const LEGUME_KEYWORDS = ['lentil', 'chickpea', 'bean', 'pea', 'edamame', 'tofu', 'tempeh', 'soybean', 'hummus'];

function hasTagPrefix(tags = [], prefixes = []) {
  return tags.some(t => prefixes.some(p => typeof t === 'string' && t.startsWith(p)));
}

function classifyTags(tags = []) {
  return {
    fruit: hasTagPrefix(tags, FRUIT_TAG_PREFIXES),
    vegetable: hasTagPrefix(tags, VEGETABLE_TAG_PREFIXES),
    omega3: hasTagPrefix(tags, OMEGA3_TAG_PREFIXES),
    legume: hasTagPrefix(tags, LEGUME_TAG_PREFIXES),
  };
}

function classifyKeywords(text = '') {
  const lowered = text.toLowerCase();
  return {
    fruit: FRUIT_KEYWORDS.some(k => lowered.includes(k)),
    vegetable: VEGGIE_KEYWORDS.some(k => lowered.includes(k)),
    omega3: OMEGA3_KEYWORDS.some(k => lowered.includes(k)),
    legume: LEGUME_KEYWORDS.some(k => lowered.includes(k)),
  };
}

function extractPlantNames(text = '', tags = []) {
  const plants = new Set();
  const allWords = [...FRUIT_KEYWORDS, ...VEGGIE_KEYWORDS, ...LEGUME_KEYWORDS, 'oats', 'quinoa', 'rice', 'barley', 'chia', 'flax', 'walnut', 'almond', 'cashew', 'sunflower'];
  const lowered = text.toLowerCase();
  for (const word of allWords) {
    if (word !== 'fruit' && word !== 'veggie' && word !== 'vegetable' && word !== 'salad' && lowered.includes(word)) {
      plants.add(word);
    }
  }
  return Array.from(plants);
}

function extractGrammage(text = '') {
  const s = String(text).toLowerCase();
  const kg = s.match(/(\d+(?:\.\d+)?)\s*kg\b/);
  if (kg) return Math.round(parseFloat(kg[1]) * 1000);
  const g = s.match(/(\d+(?:\.\d+)?)\s*g(?:rams?)?\b/);
  if (g) return Math.round(parseFloat(g[1]));
  if (/\bbowl\b/.test(s)) return 300;
  return null;
}

// Split only on commas / plus. "and" and "with" are part of dish names
// ("grain and lentil salad", "omelette with toast") and must stay intact.
function splitMealItems(mealDescription = '') {
  return String(mealDescription)
    .split(/\s*(?:,|;|\+|\/|\bplus\b)\s*/i)
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

function hasLeadingQuantity(text = '') {
  return /^\s*(\d|1\/\d|a\b|an\b|one\b|two\b|three\b|four\b)/i.test(text);
}

function normalizePortionLanguage(item = '') {
  let s = String(item).trim();

  s = s.replace(/\b(one|1)\s+eggs?\s+omelettes?\b/gi, '1 large egg');
  s = s.replace(/\b(\d+)\s+eggs?\s+omelettes?\b/gi, '$1 large eggs');

  s = s.replace(/\bhalf\s+(?:of\s+)?(?:a|an)\s+/gi, '1/2 ');
  s = s.replace(/\bhalf\s+(?=[a-z])/gi, '1/2 ');

  s = s.replace(/\btiny\s+(?:portion|serving|bit|side)\s+(?:of\s+)?/gi, '1/4 cup ');
  s = s.replace(/\bsmall\s+(?:portion|serving|bowl|side|plate)\s+(?:of\s+)?/gi, '1/2 cup ');

  if (!hasLeadingQuantity(s) && /^\s*small\s+/i.test(s)) {
    s = s.replace(/^\s*small\s+/i, '1 small ');
  }
  if (!hasLeadingQuantity(s) && /^\s*large\s+/i.test(s)) {
    s = s.replace(/^\s*large\s+/i, '1 large ');
  }

  return s.replace(/\s+/g, ' ').trim();
}

async function resolveViaEdamam(mealDescription) {
  const appId = process.env.EDAMAM_APP_ID;
  const appKey = process.env.EDAMAM_APP_KEY;
  if (!appId || !appKey) return null;

  const items = splitMealItems(mealDescription).map(normalizePortionLanguage);

  let calories = 0, carbs = 0, protein = 0, fat = 0, fiber = 0;
  let parsedAny = false;
  let combinedTags = [];

  for (const itemStr of items) {
    const url = `https://api.edamam.com/api/nutrition-data?app_id=${appId}&app_key=${appKey}&nutrition-type=logging&ingr=${encodeURIComponent(itemStr)}`;
    const payload = await fetchJson(url);

    if (payload && payload.ingredients && payload.ingredients.length > 0) {
      for (const item of payload.ingredients) {
        if (item.parsed && item.parsed.length > 0) {
          const parsed = item.parsed[0];
          const nut = parsed.nutrients || {};

          parsedAny = true;
          if (nut.ENERC_KCAL) calories += nut.ENERC_KCAL.quantity;
          if (nut.CHOCDF) carbs += nut.CHOCDF.quantity;
          if (nut.PROCNT) protein += nut.PROCNT.quantity;
          if (nut.FAT) fat += nut.FAT.quantity;
          if (nut.FIBTG) fiber += nut.FIBTG.quantity;
          if (parsed.food) combinedTags.push(parsed.food.toLowerCase());
        }
      }
    }
  }

  if (!parsedAny) return null;

  const flags = classifyKeywords(mealDescription);
  const plantNames = extractPlantNames(mealDescription, combinedTags);

  return {
    estimated: true,
    calories: Math.round(calories),
    carbs: parseFloat(carbs.toFixed(1)),
    protein: parseFloat(protein.toFixed(1)),
    fat: parseFloat(fat.toFixed(1)),
    fiber: parseFloat(fiber.toFixed(1)),
    brand: 'Edamam',
    barcode: null,
    flags,
    plant_names: plantNames,
  };
}

let fatSecretToken = null;
let fatSecretTokenExpiry = 0;

async function getFatSecretToken() {
  const clientId = process.env.FATSECRET_CLIENT_ID;
  const clientSecret = process.env.FATSECRET_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  if (fatSecretToken && Date.now() < fatSecretTokenExpiry) {
    return fatSecretToken;
  }

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const body = 'grant_type=client_credentials&scope=basic';
  const url = 'https://oauth.fatsecret.com/connect/token';

  const payload = await fetchJson(url, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body
  });

  if (payload && payload.access_token) {
    fatSecretToken = payload.access_token;
    fatSecretTokenExpiry = Date.now() + (payload.expires_in * 1000) - 60000;
    return fatSecretToken;
  }
  return null;
}

function macrosFromFatSecretDescription(desc = '', query = '') {
  const calMatch = desc.match(/Calories:\s*(\d+)kcal/i);
  if (!calMatch) return null;

  let calories = parseInt(calMatch[1], 10);
  let fat = (desc.match(/Fat:\s*([\d.]+)g/i) || [])[1];
  let carbs = (desc.match(/Carbs:\s*([\d.]+)g/i) || [])[1];
  let protein = (desc.match(/Protein:\s*([\d.]+)g/i) || [])[1];
  fat = fat ? parseFloat(fat) : 0;
  carbs = carbs ? parseFloat(carbs) : 0;
  protein = protein ? parseFloat(protein) : 0;

  const grams = extractGrammage(query);
  if (grams && /per\s*100\s*g/i.test(desc)) {
    const factor = grams / 100;
    calories *= factor;
    fat *= factor;
    carbs *= factor;
    protein *= factor;
  } else if (/^1\/2\b/.test(query) && !/per\s*100\s*g/i.test(desc)) {
    calories *= 0.5;
    fat *= 0.5;
    carbs *= 0.5;
    protein *= 0.5;
  }

  return { calories, fat, carbs, protein };
}

async function resolveViaFatSecret(mealDescription) {
  const token = await getFatSecretToken();
  if (!token) return null;

  const items = splitMealItems(mealDescription).map(normalizePortionLanguage);
  let calories = 0, carbs = 0, protein = 0, fat = 0;
  let parsedAny = false;
  let brand = 'FatSecret';

  for (const itemStr of items) {
    const searchUrl = `https://platform.fatsecret.com/rest/server.api?method=foods.search&search_expression=${encodeURIComponent(itemStr)}&format=json&max_results=1`;
    const searchPayload = await fetchJson(searchUrl, {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!searchPayload || searchPayload.error || !searchPayload.foods || !searchPayload.foods.food) {
      continue;
    }

    const foods = Array.isArray(searchPayload.foods.food) ? searchPayload.foods.food : [searchPayload.foods.food];
    if (foods.length === 0) continue;

    const topFood = foods[0];
    const parsed = macrosFromFatSecretDescription(topFood.food_description || '', itemStr);
    if (!parsed) continue;

    parsedAny = true;
    calories += parsed.calories;
    carbs += parsed.carbs;
    protein += parsed.protein;
    fat += parsed.fat;
    if (topFood.brand_name) brand = topFood.brand_name;
  }

  if (!parsedAny) return null;

  const flags = classifyKeywords(mealDescription);
  const plantNames = extractPlantNames(mealDescription, []);

  return {
    estimated: true,
    calories: Math.round(calories),
    carbs: parseFloat(carbs.toFixed(1)),
    protein: parseFloat(protein.toFixed(1)),
    fat: parseFloat(fat.toFixed(1)),
    fiber: 0,
    brand,
    barcode: null,
    flags,
    plant_names: plantNames,
  };
}

async function resolveMealData(mealDescription) {
  let resolved = await resolveViaEdamam(mealDescription);
  if (resolved) return resolved;

  resolved = await resolveViaFatSecret(mealDescription);
  if (resolved) return resolved;

  const flags = classifyKeywords(mealDescription);
  const plantNames = extractPlantNames(mealDescription, []);

  return {
    estimated: false,
    calories: null, carbs: null, protein: null, fat: null, fiber: null,
    brand: null, barcode: null,
    flags,
    plant_names: plantNames,
  };
}

async function lookupFoodProduct(query) {
    return null;
}

module.exports = {
  lookupFoodProduct,
  resolveMealData,
  classifyTags,
  classifyKeywords,
  extractPlantNames,
  extractGrammage,
  splitMealItems,
  normalizePortionLanguage,
};

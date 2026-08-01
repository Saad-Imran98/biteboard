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

// Keep the classification logic untouched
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

// Edamam Nutrition API logic
async function resolveViaEdamam(mealDescription) {
  const appId = process.env.EDAMAM_APP_ID;
  const appKey = process.env.EDAMAM_APP_KEY;
  if (!appId || !appKey) return null;

  // Split by comma, "and", "with", or "plus" to handle multiple items from AI breakdown
  const items = mealDescription.split(/,|\band\b|\bwith\b|\bplus\b/i).map(s => s.trim()).filter(s => s.length > 0);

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

// FatSecret API Fallback logic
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

async function resolveViaFatSecret(mealDescription) {
  const token = await getFatSecretToken();
  if (!token) return null;

  // Search for the food
  const searchUrl = `https://platform.fatsecret.com/rest/server.api?method=foods.search&search_expression=${encodeURIComponent(mealDescription)}&format=json&max_results=1`;
  const searchPayload = await fetchJson(searchUrl, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  if (!searchPayload || searchPayload.error || !searchPayload.foods || !searchPayload.foods.food) {
    return null; // IP restricted or no results
  }
  
  // FatSecret returns food array or single object
  const foods = Array.isArray(searchPayload.foods.food) ? searchPayload.foods.food : [searchPayload.foods.food];
  if (foods.length === 0) return null;
  
  const topFood = foods[0];
  
  // Example topFood.food_description: "Per 100g - Calories: 165kcal | Fat: 3.57g | Carbs: 0.00g | Protein: 31.02g"
  // Let's parse this directly since we don't have exact portion multipliers. We assume standard portion for now.
  const desc = topFood.food_description || '';
  const calMatch = desc.match(/Calories:\s*(\d+)kcal/i);
  const fatMatch = desc.match(/Fat:\s*([\d\.]+)g/i);
  const carbMatch = desc.match(/Carbs:\s*([\d\.]+)g/i);
  const protMatch = desc.match(/Protein:\s*([\d\.]+)g/i);

  if (!calMatch) return null;

  const flags = classifyKeywords(mealDescription); 
  const plantNames = extractPlantNames(mealDescription, []);

  return {
    estimated: true,
    calories: parseInt(calMatch[1], 10),
    carbs: carbMatch ? parseFloat(carbMatch[1]) : 0,
    protein: protMatch ? parseFloat(protMatch[1]) : 0,
    fat: fatMatch ? parseFloat(fatMatch[1]) : 0,
    fiber: 0, // Fiber not readily in search summary
    brand: topFood.brand_name || 'FatSecret',
    barcode: null,
    flags,
    plant_names: plantNames,
  };
}

// Main exported function
async function resolveMealData(mealDescription) {
  // Try Edamam
  let resolved = await resolveViaEdamam(mealDescription);
  if (resolved) return resolved;

  // Fallback to FatSecret
  resolved = await resolveViaFatSecret(mealDescription);
  if (resolved) return resolved;

  // Complete fallback: return empty macros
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
    // We can keep this generic or wire it to FatSecret/Edamam if we want specific barcode lookups later
    return null;
}

module.exports = {
  lookupFoodProduct,
  resolveMealData,
  classifyTags,
  classifyKeywords,
  extractPlantNames,
};

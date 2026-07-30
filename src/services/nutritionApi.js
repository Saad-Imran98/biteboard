const https = require('https');
const http = require('http');

const DEFAULT_TIMEOUT = 5000;
const USER_AGENT = 'BiteBoard-UK-NutritionEngine/1.0 (github.com/saad-imran98/openclaw)';

const FRUIT_TAG_PREFIXES = [
  "en:fruits", "en:fresh-fruits", "en:canned-fruits", "en:frozen-fruits", "en:dried-fruits",
  "en:berries", "en:apples", "en:bananas", "en:citrus-fruits", "en:grapes", "en:melons",
  "en:peaches", "en:pears", "en:plums", "en:cherries", "en:strawberries", "en:blueberries",
  "en:raspberries", "en:mangos", "en:pineapples", "en:figs", "en:dates", "en:fruit-based-foods"
];

const VEGETABLE_TAG_PREFIXES = [
  "en:vegetables", "en:fresh-vegetables", "en:leaf-vegetables", "en:root-vegetables", "en:tomatoes",
  "en:canned-vegetables", "en:frozen-vegetables", "en:salads", "en:cabbages", "en:squashes",
  "en:mushrooms", "en:broccolis", "en:spinachs", "en:carrots", "en:cucumbers", "en:lettuces",
  "en:peppers", "en:onions", "en:vegetable-based-foods"
];

const LEGUME_TAG_PREFIXES = [
  "en:legumes", "en:pulses", "en:beans", "en:chickpeas", "en:lentils", "en:peas",
  "en:soybeans", "en:tofu", "en:tempeh", "en:edamame", "en:hummus"
];

const OMEGA3_TAG_PREFIXES = [
  "en:fatty-fishes", "en:salmons", "en:mackerels", "en:sardines", "en:herrings",
  "en:anchovies", "en:trouts", "en:tunas", "en:walnuts", "en:chia-seeds", "en:flax-seeds",
  "en:linseeds", "en:fish-oils", "en:omega-3-fatty-acids"
];

const FRUIT_KEYWORDS = [
  'fruit', 'apple', 'banana', 'berries', 'berry', 'orange', 'grape', 'melon',
  'strawberry', 'blueberry', 'raspberry', 'blackberry', 'mango', 'peach', 'pear',
  'cherry', 'plum', 'kiwi', 'pineapple', 'fig', 'date', 'grapefruit'
];

const OMEGA3_KEYWORDS = [
  'salmon', 'mackerel', 'sardine', 'tuna', 'trout', 'herring', 'anchovy',
  'chia', 'flax', 'linseed', 'walnut', 'omega', 'fish oil'
];

const VEGGIE_KEYWORDS = [
  'spinach', 'broccoli', 'veggie', 'vegetable', 'lettuce', 'tomato', 'cucumber',
  'carrot', 'kale', 'salad', 'zucchini', 'asparagus', 'cauliflower', 'cabbage',
  'pepper', 'celery', 'onion', 'mushroom', 'squash'
];

const LEGUME_KEYWORDS = [
  'lentil', 'chickpea', 'bean', 'pea', 'edamame', 'tofu', 'tempeh', 'soybean', 'hummus'
];

const UK_SUPERMARKETS = ['tesco', 'sainsbury', 'waitrose', 'asda', 'm&s', 'morrisons', 'aldic', 'lidl'];

function fetchJson(url) {
  return new Promise((resolve) => {
    const client = url.startsWith('https') ? https : http;
    const req = client.get(url, { headers: { 'User-Agent': USER_AGENT }, timeout: DEFAULT_TIMEOUT }, (res) => {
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
  });
}

function normalizeQuery(text) {
  if (!text) return '';
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^(breakfast|lunch|dinner|snack|supper|brunch)\s*:\s*/i, '');
  cleaned = cleaned.replace(/^(breakfast|lunch|dinner|snack|supper|brunch)\b\s*/i, '');
  return cleaned.replace(/\s+/g, ' ').toLowerCase();
}

function extractGrammage(text) {
  if (!text) return 300;
  const kgMatch = text.match(/(\d+(?:\.\d+)?)\s*kg\b/i);
  if (kgMatch) return parseFloat(kgMatch[1]) * 1000;
  const gMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:g|ml|gram|grams)\b/i);
  if (gMatch) return parseFloat(gMatch[1]);
  return 300; // default 300g
}

function hasTagPrefix(tags = [], prefixes = []) {
  return tags.some(t => prefixes.some(p => t.startsWith(p)));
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

async function lookupBarcode(barcode) {
  if (!barcode) return null;
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`;
  const payload = await fetchJson(url);
  if (!payload || !payload.product) return null;

  const p = payload.product;
  const nutriments = p.nutriments || {};
  const tags = p.categories_tags || [];
  return {
    product_name: p.product_name || p.product_name_en || 'Scanned Product',
    brand: p.brands || '',
    barcode: p.code || barcode,
    categories_tags: tags,
    nutriments: {
      "energy-kcal_100g": nutriments["energy-kcal_100g"] || nutriments["energy-kcal"] || null,
      "proteins_100g": nutriments["proteins_100g"] || null,
      "carbohydrates_100g": nutriments["carbohydrates_100g"] || null,
      "fat_100g": nutriments["fat_100g"] || null,
      "fiber_100g": nutriments["fiber_100g"] || null,
    }
  };
}

async function lookupFoodProduct(query) {
  const cleaned = normalizeQuery(query);
  if (!cleaned) return null;

  // Check if barcode input (digits only)
  if (/^\d{8,14}$/.test(cleaned)) {
    return await lookupBarcode(cleaned);
  }

  // Detect UK store context
  const isUkStore = UK_SUPERMARKETS.some(s => cleaned.includes(s));
  const baseUrl = isUkStore
    ? "https://uk.openfoodfacts.org/cgi/search.pl"
    : "https://world.openfoodfacts.org/cgi/search.pl";

  const params = new URLSearchParams({
    search_terms: cleaned,
    search_simple: "1",
    action: "process",
    json: "1",
    page_size: "3",
    fields: "product_name,brands,categories_tags,nutriments,code"
  });

  const payload = await fetchJson(`${baseUrl}?${params.toString()}`);
  const products = payload?.products || [];

  if (products.length > 0) {
    const p = products[0];
    const nutriments = p.nutriments || {};
    return {
      product_name: p.product_name || cleaned,
      brand: p.brands || (isUkStore ? "UK Supermarket" : ""),
      barcode: p.code || null,
      categories_tags: p.categories_tags || [],
      nutriments: {
        "energy-kcal_100g": nutriments["energy-kcal_100g"] || null,
        "proteins_100g": nutriments["proteins_100g"] || null,
        "carbohydrates_100g": nutriments["carbohydrates_100g"] || null,
        "fat_100g": nutriments["fat_100g"] || null,
        "fiber_100g": nutriments["fiber_100g"] || null,
      }
    };
  }

  // Fallback to component dish lookups (e.g. "salmon with spinach")
  const parts = cleaned.split(/\b(?:with|and|\+|\&)\b|,/).map(s => s.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const combinedTags = new Set();
    const combinedNutriments = { "energy-kcal_100g": 0, "proteins_100g": 0, "carbohydrates_100g": 0, "fat_100g": 0, "fiber_100g": 0 };
    let foundAny = false;

    for (const part of parts) {
      if (part === cleaned) continue;
      const subRes = await lookupFoodProduct(part);
      if (subRes) {
        foundAny = true;
        (subRes.categories_tags || []).forEach(t => combinedTags.add(t));
        const n = subRes.nutriments || {};
        if (n["energy-kcal_100g"]) combinedNutriments["energy-kcal_100g"] += n["energy-kcal_100g"];
        if (n["proteins_100g"]) combinedNutriments["proteins_100g"] += n["proteins_100g"];
        if (n["carbohydrates_100g"]) combinedNutriments["carbohydrates_100g"] += n["carbohydrates_100g"];
        if (n["fat_100g"]) combinedNutriments["fat_100g"] += n["fat_100g"];
        if (n["fiber_100g"]) combinedNutriments["fiber_100g"] += n["fiber_100g"];
      }
    }

    if (foundAny) {
      return {
        product_name: cleaned,
        brand: "Composite Dish",
        categories_tags: Array.from(combinedTags),
        nutriments: combinedNutriments
      };
    }
  }

  return null;
}

async function resolveMealData(mealDescription) {
  const servingGrams = extractGrammage(mealDescription);
  const factor = servingGrams / 100.0;

  const offRecord = await lookupFoodProduct(mealDescription);
  const plantNames = extractPlantNames(mealDescription, offRecord?.categories_tags);

  if (offRecord && offRecord.nutriments && offRecord.nutriments["energy-kcal_100g"] != null) {
    const n = offRecord.nutriments;
    const flags = classifyTags(offRecord.categories_tags);
    return {
      estimated: true,
      calories: Math.round(n["energy-kcal_100g"] * factor),
      carbs: n["carbohydrates_100g"] != null ? parseFloat((n["carbohydrates_100g"] * factor).toFixed(1)) : null,
      protein: n["proteins_100g"] != null ? parseFloat((n["proteins_100g"] * factor).toFixed(1)) : null,
      fat: n["fat_100g"] != null ? parseFloat((n["fat_100g"] * factor).toFixed(1)) : null,
      fiber: n["fiber_100g"] != null ? parseFloat((n["fiber_100g"] * factor).toFixed(1)) : null,
      brand: offRecord.brand || null,
      barcode: offRecord.barcode || null,
      flags,
      plant_names: plantNames,
    };
  }

  // Keyword fallback classification
  const flags = classifyKeywords(mealDescription);
  return {
    estimated: false,
    calories: null, carbs: null, protein: null, fat: null, fiber: null,
    brand: null, barcode: null,
    flags,
    plant_names: plantNames,
  };
}

module.exports = {
  lookupFoodProduct,
  lookupBarcode,
  resolveMealData,
  classifyTags,
  classifyKeywords,
  extractGrammage,
  extractPlantNames,
};

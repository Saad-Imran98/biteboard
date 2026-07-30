const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const db = require('./db/database');
const { resolveMealData, lookupFoodProduct } = require('./services/nutritionApi');
const { analyzeWeekNutrition } = require('./services/analyzer');
const { generateMealRecommendations } = require('./services/recommender');
const { generateShoppingList, formatShoppingListMarkdown, formatAppleNotesText } = require('./services/shoppingList');
const { startCronScheduler, runWeeklyEmailJob } = require('./services/scheduler');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// Initialize DB
db.initDb();

// Start background cron scheduler
startCronScheduler();

// Helper to serve static files
function serveStatic(req, res, filePath) {
  const ext = path.extname(filePath);
  const mimeTypes = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
  };
  const contentType = mimeTypes[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    }
  });
}

// JSON response helper
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(data));
}

// Text response helper
function sendText(res, statusCode, text, contentType = 'text/plain') {
  res.writeHead(statusCode, {
    'Content-Type': contentType,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(text);
}

// Read body helper
function readJsonBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const method = req.method.toUpperCase();

  // Handle CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    return res.end();
  }

  // Health check
  if (pathname === '/health') {
    return sendJson(res, 200, { status: 'ok', app: 'BiteBoard', timestamp: new Date().toISOString() });
  }

  // REST API Routes
  if (pathname === '/api/meals') {
    if (method === 'GET') {
      const { start, end } = parsedUrl.query;
      const meals = (start && end) ? db.getMealsByDateRange(start, end) : db.getAllMeals();
      return sendJson(res, 200, meals);
    }

    if (method === 'POST') {
      const body = await readJsonBody(req);
      let { date, meal_type, description, barcode, brand, calories, carbs, protein, fat, fiber } = body;
      date = date || new Date().toISOString().split('T')[0];

      let resolved = {};
      if (calories == null && description) {
        resolved = await resolveMealData(description);
      }

      const mealData = {
        date,
        meal_type: meal_type || 'Dinner',
        description: description || 'Meal',
        barcode: barcode || resolved.barcode,
        brand: brand || resolved.brand,
        calories: calories != null ? calories : resolved.calories,
        carbs: carbs != null ? carbs : resolved.carbs,
        protein: protein != null ? protein : resolved.protein,
        fat: fat != null ? fat : resolved.fat,
        fiber: fiber != null ? fiber : resolved.fiber,
        estimated: resolved.estimated || false,
        flags: resolved.flags,
        plant_names: resolved.plant_names,
      };

      const meal = db.addMeal(mealData);
      return sendJson(res, 201, meal);
    }
  }

  if (pathname.startsWith('/api/meals/')) {
    const id = parseInt(pathname.split('/')[3], 10);
    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const updated = db.updateMeal(id, body);
      if (!updated) return sendJson(res, 404, { error: 'Meal not found' });
      return sendJson(res, 200, updated);
    }

    if (method === 'DELETE') {
      const ok = db.deleteMeal(id);
      if (!ok) return sendJson(res, 404, { error: 'Meal not found' });
      return sendJson(res, 200, { success: true, message: 'Meal deleted' });
    }
  }

  if (pathname === '/api/summary' && method === 'GET') {
    const meals = db.getAllMeals();
    const settings = db.getSettings();
    const summary = analyzeWeekNutrition(meals, settings);
    return sendJson(res, 200, summary || { message: 'No meals logged' });
  }

  if (pathname === '/api/recommendations' && method === 'GET') {
    const meals = db.getAllMeals();
    const settings = db.getSettings();
    const summary = analyzeWeekNutrition(meals, settings);
    const recs = generateMealRecommendations(summary);
    return sendJson(res, 200, recs);
  }

  if (pathname === '/api/shopping-list' && method === 'GET') {
    const format = parsedUrl.query.format || 'json';
    const meals = db.getAllMeals();
    const settings = db.getSettings();
    const summary = analyzeWeekNutrition(meals, settings);
    const listObj = generateShoppingList(summary);

    if (format === 'markdown') {
      return sendText(res, 200, formatShoppingListMarkdown(listObj), 'text/markdown');
    } else if (format === 'apple_notes') {
      return sendText(res, 200, formatAppleNotesText(listObj), 'text/plain');
    } else {
      return sendJson(res, 200, listObj);
    }
  }

  if (pathname === '/api/lookup' && method === 'GET') {
    const query = parsedUrl.query.q;
    if (!query) return sendJson(res, 400, { error: 'Query required' });
    const product = await lookupFoodProduct(query);
    return sendJson(res, 200, product || { message: 'No product found' });
  }

  if (pathname === '/api/email/trigger' && method === 'POST') {
    const body = await readJsonBody(req);
    const result = await runWeeklyEmailJob(body.recipient);
    return sendJson(res, 200, result);
  }

  if (pathname === '/api/settings') {
    if (method === 'GET') {
      return sendJson(res, 200, db.getSettings());
    }
    if (method === 'POST') {
      const body = await readJsonBody(req);
      for (const [k, v] of Object.entries(body)) {
        db.setSetting(k, v);
      }
      return sendJson(res, 200, db.getSettings());
    }
  }

  // MCP JSON-RPC 2.0 HTTP Endpoint
  if (pathname === '/api/mcp' && method === 'POST') {
    const body = await readJsonBody(req);
    const { jsonrpc, id, method: mcpMethod, params } = body;

    if (jsonrpc !== '2.0') {
      return sendJson(res, 400, { jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid Request' } });
    }

    if (mcpMethod === 'tools/list') {
      return sendJson(res, 200, {
        jsonrpc: '2.0', id,
        result: {
          tools: [
            { name: 'add_meal', description: 'Add a new meal to BiteBoard. Automatically fetches UK supermarket & Open Food Facts nutritional data if macros are omitted.', inputSchema: { type: 'object', properties: { date: { type: 'string' }, meal_type: { type: 'string', enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack'] }, description: { type: 'string' }, calories: { type: 'number' }, carbs: { type: 'number' }, protein: { type: 'number' }, fat: { type: 'number' }, fiber: { type: 'number' } }, required: ['meal_type', 'description'] } },
            { name: 'update_meal', description: 'Update an existing meal entry by ID.', inputSchema: { type: 'object', properties: { id: { type: 'number' }, description: { type: 'string' } }, required: ['id'] } },
            { name: 'delete_meal', description: 'Delete a meal entry by ID.', inputSchema: { type: 'object', properties: { id: { type: 'number' } }, required: ['id'] } },
            { name: 'list_meals', description: 'List all logged meals or filter by date range.', inputSchema: { type: 'object', properties: { start_date: { type: 'string' }, end_date: { type: 'string' } } } },
            { name: 'get_weekly_summary', description: 'Get comprehensive weekly nutrition summary, health grade, macro breakdown, and recommendations.', inputSchema: { type: 'object', properties: {} } },
            { name: 'get_meal_recommendations', description: 'Get smart healthier meal recommendations tailored to current missing nutrients and gaps.', inputSchema: { type: 'object', properties: {} } },
            { name: 'get_shopping_list', description: 'Generate an aisle-categorized grocery shopping list exportable to Apple Notes, Google Keep, or Markdown.', inputSchema: { type: 'object', properties: { format: { type: 'string', enum: ['markdown', 'apple_notes', 'json'] } } } },
            { name: 'lookup_uk_food_product', description: 'Directly search UK supermarket databases (Tesco, Sainsbury\'s, etc.) or scan barcodes for accurate macro information.', inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
            { name: 'send_weekly_email', description: 'Trigger the weekly nutrition summary HTML email report.', inputSchema: { type: 'object', properties: { recipient: { type: 'string' } } } }
          ]
        }
      });
    }

    if (mcpMethod === 'tools/call') {
      const toolName = params?.name;
      const args = params?.arguments || {};

      if (toolName === 'add_meal') {
        const date = args.date || new Date().toISOString().split('T')[0];
        let mealData = { date, meal_type: args.meal_type || 'Dinner', description: args.description, calories: args.calories, carbs: args.carbs, protein: args.protein, fat: args.fat, fiber: args.fiber };
        if (mealData.calories == null && args.description) {
          const resolved = await resolveMealData(args.description);
          mealData = { ...mealData, ...resolved };
        }
        const meal = db.addMeal(mealData);
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(meal, null, 2) }] } });
      }

      if (toolName === 'get_weekly_summary') {
        const meals = db.getAllMeals();
        const settings = db.getSettings();
        const summary = analyzeWeekNutrition(meals, settings);
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] } });
      }

      if (toolName === 'get_meal_recommendations') {
        const meals = db.getAllMeals();
        const settings = db.getSettings();
        const summary = analyzeWeekNutrition(meals, settings);
        const recs = generateMealRecommendations(summary);
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(recs, null, 2) }] } });
      }

      if (toolName === 'get_shopping_list') {
        const meals = db.getAllMeals();
        const settings = db.getSettings();
        const summary = analyzeWeekNutrition(meals, settings);
        const listObj = generateShoppingList(summary);
        const format = args.format || 'markdown';
        let text = format === 'apple_notes' ? formatAppleNotesText(listObj) : (format === 'json' ? JSON.stringify(listObj, null, 2) : formatShoppingListMarkdown(listObj));
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } });
      }

      if (toolName === 'lookup_uk_food_product') {
        const product = await lookupFoodProduct(args.query);
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(product || { message: 'No product found' }, null, 2) }] } });
      }

      if (toolName === 'list_meals') {
        const meals = db.getAllMeals();
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(meals, null, 2) }] } });
      }

      if (toolName === 'delete_meal') {
        const ok = db.deleteMeal(args.id);
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: ok ? `Deleted meal ${args.id}` : 'Meal not found' }] } });
      }

      if (toolName === 'send_weekly_email') {
        const result = await runWeeklyEmailJob(args.recipient);
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] } });
      }
    }

    return sendJson(res, 404, { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } });
  }

  // Serve static files from public/
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    return serveStatic(req, res, filePath);
  }

  // Fallback 404
  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`[BiteBoard] Application server running on http://localhost:${PORT}`);
});

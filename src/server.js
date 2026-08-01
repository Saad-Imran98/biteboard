const { onRequest } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const db = require('./db/database');
const { resolveMealData, lookupFoodProduct } = require('./services/nutritionApi');
const { analyzeWeekNutrition } = require('./services/analyzer');
const { generateMealRecommendations } = require('./services/recommender');
const { generateShoppingList, formatShoppingListMarkdown, formatAppleNotesText } = require('./services/shoppingList');
const { runWeeklyEmailJob } = require('./services/scheduler');

// JSON response helper
function sendJson(res, statusCode, data) {
  res.status(statusCode).set({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  }).json(data);
}

function sendText(res, statusCode, text, contentType = 'text/plain') {
  res.status(statusCode).set({
    'Content-Type': contentType,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  }).send(text);
}

exports.api = onRequest({ cors: true, maxInstances: 10 }, async (req, res) => {
  const method = req.method.toUpperCase();
  const pathname = req.path;
  
  if (method === 'OPTIONS') {
    return res.status(204).set({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    }).send();
  }

  if (pathname === '/api/health') {
    return sendJson(res, 200, { status: 'ok', app: 'BiteBoard (Firebase)', timestamp: new Date().toISOString() });
  }

  // REST API Routes
  if (pathname === '/api/meals') {
    if (method === 'GET') {
      const { start, end } = req.query;
      const meals = (start && end) ? await db.getMealsByDateRange(start, end) : await db.getAllMeals();
      return sendJson(res, 200, meals);
    }

    if (method === 'POST') {
      let { date, meal_type, description, barcode, brand, calories, carbs, protein, fat, fiber } = req.body;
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

      const meal = await db.addMeal(mealData);
      return sendJson(res, 201, meal);
    }
  }

  if (pathname.startsWith('/api/meals/')) {
    const id = pathname.split('/')[3]; // string ID for Firestore
    if (method === 'PUT') {
      const updated = await db.updateMeal(id, req.body);
      if (!updated) return sendJson(res, 404, { error: 'Meal not found' });
      return sendJson(res, 200, updated);
    }

    if (method === 'DELETE') {
      const ok = await db.deleteMeal(id);
      if (!ok) return sendJson(res, 404, { error: 'Meal not found' });
      return sendJson(res, 200, { success: true, message: 'Meal deleted' });
    }
  }

  if (pathname === '/api/summary' && method === 'GET') {
    const meals = await db.getAllMeals();
    const settings = await db.getSettings();
    const summary = analyzeWeekNutrition(meals, settings);
    return sendJson(res, 200, summary || { message: 'No meals logged' });
  }

  if (pathname === '/api/recommendations' && method === 'GET') {
    const meals = await db.getAllMeals();
    const settings = await db.getSettings();
    const summary = analyzeWeekNutrition(meals, settings);
    const recs = generateMealRecommendations(summary);
    return sendJson(res, 200, recs);
  }

  if (pathname === '/api/shopping-list' && method === 'GET') {
    const format = req.query.format || 'json';
    const meals = await db.getAllMeals();
    const settings = await db.getSettings();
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
    const query = req.query.q;
    if (!query) return sendJson(res, 400, { error: 'Query required' });
    const product = await lookupFoodProduct(query);
    return sendJson(res, 200, product || { message: 'No product found' });
  }

  if (pathname === '/api/email/trigger' && method === 'POST') {
    const result = await runWeeklyEmailJob(req.body.recipient);
    return sendJson(res, 200, result);
  }

  if (pathname === '/api/settings') {
    if (method === 'GET') {
      return sendJson(res, 200, await db.getSettings());
    }
    if (method === 'POST') {
      for (const [k, v] of Object.entries(req.body)) {
        await db.setSetting(k, v);
      }
      return sendJson(res, 200, await db.getSettings());
    }
  }

  // MCP JSON-RPC 2.0 HTTP Endpoint
  if (pathname === '/api/mcp' && method === 'POST') {
    const { jsonrpc, id, method: mcpMethod, params } = req.body;

    if (jsonrpc !== '2.0') {
      return sendJson(res, 400, { jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid Request' } });
    }

    if (mcpMethod === 'tools/list') {
      return sendJson(res, 200, {
        jsonrpc: '2.0', id,
        result: {
          tools: [
            { name: 'add_meal', description: 'Add a new meal to BiteBoard. Automatically fetches Edamam & FatSecret nutritional data if macros are omitted. IMPORTANT: If the user provides a complex or branded combo meal (e.g. "4 piece KFC meal with diet pepsi"), you MUST use your reasoning to break it down into generic, individual ingredients (e.g. "4 fried chicken tenders, 1 diet cola") before passing it into the description argument.', inputSchema: { type: 'object', properties: { date: { type: 'string' }, meal_type: { type: 'string', enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack'] }, description: { type: 'string' }, calories: { type: 'number' }, carbs: { type: 'number' }, protein: { type: 'number' }, fat: { type: 'number' }, fiber: { type: 'number' } }, required: ['meal_type', 'description'] } },
            { name: 'update_meal', description: 'Update an existing meal entry by ID.', inputSchema: { type: 'object', properties: { id: { type: 'string' }, date: { type: 'string' }, meal_type: { type: 'string' }, description: { type: 'string' }, calories: { type: 'number' }, carbs: { type: 'number' }, protein: { type: 'number' }, fat: { type: 'number' }, fiber: { type: 'number' } }, required: ['id'] } },
            { name: 'delete_meal', description: 'Delete a meal entry by ID.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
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
        const meal = await db.addMeal(mealData);
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(meal, null, 2) }] } });
      }

      if (toolName === 'get_weekly_summary') {
        const meals = await db.getAllMeals();
        const settings = await db.getSettings();
        const summary = analyzeWeekNutrition(meals, settings);
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] } });
      }

      if (toolName === 'get_meal_recommendations') {
        const meals = await db.getAllMeals();
        const settings = await db.getSettings();
        const summary = analyzeWeekNutrition(meals, settings);
        const recs = generateMealRecommendations(summary);
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(recs, null, 2) }] } });
      }

      if (toolName === 'get_shopping_list') {
        const meals = await db.getAllMeals();
        const settings = await db.getSettings();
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
        const meals = await db.getAllMeals();
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(meals, null, 2) }] } });
      }

      if (toolName === 'delete_meal') {
        const ok = await db.deleteMeal(args.id);
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: ok ? `Deleted meal ${args.id}` : 'Meal not found' }] } });
      }

      if (toolName === 'update_meal') {
        const updated = await db.updateMeal(args.id, args);
        if (!updated) {
          return sendJson(res, 404, { jsonrpc: '2.0', id, error: { code: -32602, message: 'Meal not found' } });
        }
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `Meal ID ${args.id} updated:\n${JSON.stringify(updated, null, 2)}` }] } });
      }

      if (toolName === 'send_weekly_email') {
        const result = await runWeeklyEmailJob(args.recipient);
        return sendJson(res, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] } });
      }
    }

    return sendJson(res, 404, { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } });
  }

  sendJson(res, 404, { error: 'Not found' });
});

exports.weeklyEmail = onSchedule('every sunday 09:00', async (event) => {
  console.log("Running scheduled weekly email job...");
  const settings = await db.getSettings();
  if (settings.email_recipient) {
    await runWeeklyEmailJob(settings.email_recipient);
    console.log("Weekly email sent to", settings.email_recipient);
  }
});

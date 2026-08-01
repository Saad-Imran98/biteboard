const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { CallToolRequestSchema, ListToolsRequestSchema } = require('@modelcontextprotocol/sdk/types.js');
const db = require('../db/database');
const { resolveMealData, lookupFoodProduct } = require('../services/nutritionApi');
const { analyzeWeekNutrition } = require('../services/analyzer');
const { generateMealRecommendations } = require('../services/recommender');
const { generateShoppingList, formatShoppingListMarkdown, formatAppleNotesText } = require('../services/shoppingList');
const { runWeeklyEmailJob } = require('../services/scheduler');

function createMcpServer() {
  const server = new Server(
    { name: 'BiteBoard-MCP', version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: 'add_meal',
          description: 'Add a new meal to BiteBoard. Automatically fetches Edamam & FatSecret nutritional data if macros are omitted. IMPORTANT: If the user provides a complex or branded combo meal (e.g. "4 piece KFC meal with diet pepsi"), you MUST use your reasoning to break it down into generic, individual comma seperated ingredients (e.g. "4 fried chicken tenders, 1 diet cola") before passing it into the description argument.',
          inputSchema: {
            type: 'object',
            properties: {
              date: { type: 'string', description: 'Date in YYYY-MM-DD format (defaults to today)' },
              meal_type: { type: 'string', enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack'], description: 'Type of meal' },
              description: { type: 'string', description: 'Meal description or UK food item (e.g., "Tesco stir fry pepper veggies packet", "150g grilled salmon")' },
              calories: { type: 'number', description: 'Calories (optional)' },
              carbs: { type: 'number', description: 'Carbohydrates in grams (optional)' },
              protein: { type: 'number', description: 'Protein in grams (optional)' },
              fat: { type: 'number', description: 'Fat in grams (optional)' },
              fiber: { type: 'number', description: 'Fiber in grams (optional)' },
            },
            required: ['meal_type', 'description'],
          },
        },
        {
          name: 'update_meal',
          description: 'Update an existing meal entry in BiteBoard by ID.',
          inputSchema: {
            type: 'object',
            properties: {
              id: { type: 'string', description: 'Meal ID to update' },
              date: { type: 'string' },
              meal_type: { type: 'string' },
              description: { type: 'string' },
              calories: { type: 'number' },
              carbs: { type: 'number' },
              protein: { type: 'number' },
              fat: { type: 'number' },
              fiber: { type: 'number' },
            },
            required: ['id'],
          },
        },
        {
          name: 'delete_meal',
          description: 'Delete a meal entry from BiteBoard by ID.',
          inputSchema: {
            type: 'object',
            properties: {
              id: { type: 'string', description: 'Meal ID to delete' },
            },
            required: ['id'],
          },
        },
        {
          name: 'list_meals',
          description: 'List all logged meals or filter by date range.',
          inputSchema: {
            type: 'object',
            properties: {
              start_date: { type: 'string', description: 'Start date YYYY-MM-DD' },
              end_date: { type: 'string', description: 'End date YYYY-MM-DD' },
            },
          },
        },
        {
          name: 'get_weekly_summary',
          description: 'Get comprehensive weekly nutrition summary, health grade, macro breakdown, and recommendations.',
          inputSchema: {
            type: 'object',
            properties: {
              start_date: { type: 'string' },
              end_date: { type: 'string' },
            },
          },
        },
        {
          name: 'get_meal_recommendations',
          description: 'Get smart healthier meal recommendations tailored to current missing nutrients and gaps.',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'get_shopping_list',
          description: 'Generate an aisle-categorized grocery shopping list exportable to Apple Notes, Google Keep, or Markdown.',
          inputSchema: {
            type: 'object',
            properties: {
              format: { type: 'string', enum: ['markdown', 'apple_notes', 'json'], description: 'Format of the shopping list' },
            },
          },
        },
        {
          name: 'lookup_uk_food_product',
          description: 'Directly search UK supermarket databases (Tesco, Sainsbury\'s, etc.) or scan barcodes for accurate macro information.',
          inputSchema: {
            type: 'object',
            properties: {
              query: { type: 'string', description: 'Product query or barcode (e.g. "tesco stir fry pepper veggies packet")' },
            },
            required: ['query'],
          },
        },
        {
          name: 'send_weekly_email',
          description: 'Trigger the weekly nutrition summary HTML email report.',
          inputSchema: {
            type: 'object',
            properties: {
              recipient: { type: 'string', description: 'Recipient email address (optional)' },
            },
          },
        },
      ],
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      if (name === 'add_meal') {
        const date = args.date || new Date().toISOString().split('T')[0];
        let mealData = {
          date,
          meal_type: args.meal_type,
          description: args.description,
          calories: args.calories,
          carbs: args.carbs,
          protein: args.protein,
          fat: args.fat,
          fiber: args.fiber,
        };

        // If macros not provided, resolve via UK / OFF API
        if (mealData.calories == null) {
          const resolved = await resolveMealData(args.description);
          mealData = { ...mealData, ...resolved };
        }

        const meal = db.addMeal(mealData);
        return {
          content: [
            {
              type: 'text',
              text: `Meal successfully added to BiteBoard:\n${JSON.stringify(meal, null, 2)}`,
            },
          ],
        };
      }

      if (name === 'update_meal') {
        const updated = db.updateMeal(args.id, args);
        if (!updated) {
          return { content: [{ type: 'text', text: `Error: Meal with ID ${args.id} not found.` }], isError: true };
        }
        return { content: [{ type: 'text', text: `Meal ID ${args.id} updated:\n${JSON.stringify(updated, null, 2)}` }] };
      }

      if (name === 'delete_meal') {
        const success = db.deleteMeal(args.id);
        return { content: [{ type: 'text', text: success ? `Meal ID ${args.id} deleted successfully.` : `Meal ID ${args.id} not found.` }] };
      }

      if (name === 'list_meals') {
        const meals = (args.start_date && args.end_date)
          ? db.getMealsByDateRange(args.start_date, args.end_date)
          : db.getAllMeals();
        return { content: [{ type: 'text', text: JSON.stringify(meals, null, 2) }] };
      }

      if (name === 'get_weekly_summary') {
        const meals = db.getAllMeals();
        const settings = db.getSettings();
        const summary = analyzeWeekNutrition(meals, settings);
        return { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] };
      }

      if (name === 'get_meal_recommendations') {
        const meals = db.getAllMeals();
        const settings = db.getSettings();
        const summary = analyzeWeekNutrition(meals, settings);
        const recs = generateMealRecommendations(summary);
        return { content: [{ type: 'text', text: JSON.stringify(recs, null, 2) }] };
      }

      if (name === 'get_shopping_list') {
        const meals = db.getAllMeals();
        const settings = db.getSettings();
        const summary = analyzeWeekNutrition(meals, settings);
        const listObj = generateShoppingList(summary);

        const format = args.format || 'markdown';
        let text = '';
        if (format === 'apple_notes') text = formatAppleNotesText(listObj);
        else if (format === 'json') text = JSON.stringify(listObj, null, 2);
        else text = formatShoppingListMarkdown(listObj);

        return { content: [{ type: 'text', text }] };
      }

      if (name === 'lookup_uk_food_product') {
        const result = await lookupFoodProduct(args.query);
        return { content: [{ type: 'text', text: JSON.stringify(result || { message: 'No product found' }, null, 2) }] };
      }

      if (name === 'send_weekly_email') {
        const res = await runWeeklyEmailJob(args.recipient);
        return { content: [{ type: 'text', text: `Weekly email execution result:\n${JSON.stringify(res, null, 2)}` }] };
      }

      throw new Error(`Unknown tool: ${name}`);
    } catch (err) {
      return {
        content: [{ type: 'text', text: `Error executing ${name}: ${err.message}` }],
        isError: true,
      };
    }
  });

  return server;
}

module.exports = {
  createMcpServer,
};

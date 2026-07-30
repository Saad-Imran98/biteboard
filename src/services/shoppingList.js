function generateShoppingList(analysis, customItems = []) {
  const produce = new Set();
  const chilled = new Set();
  const pantry = new Set();
  const storecupboard = new Set();

  // Add groceries from analysis
  const baseGroceries = analysis?.groceries || [];
  for (const item of baseGroceries) {
    categorizeItem(item, produce, chilled, pantry, storecupboard);
  }

  // Add custom items
  for (const item of customItems) {
    categorizeItem(item, produce, chilled, pantry, storecupboard);
  }

  // Ensure defaults if sparse
  if (produce.size === 0) produce.add("Baby Spinach").add("Broccoli Crowns").add("Fresh Blueberries");
  if (chilled.size === 0) chilled.add("Fresh Salmon Fillets").add("Greek Yogurt (0% Fat)");
  if (pantry.size === 0) pantry.add("Chia Seeds").add("Red Lentils").add("Rolled Oats");

  return {
    produce: Array.from(produce),
    chilled: Array.from(chilled),
    pantry: Array.from(pantry),
    storecupboard: Array.from(storecupboard),
  };
}

function categorizeItem(item, produce, chilled, pantry, storecupboard) {
  const lower = item.toLowerCase();
  if (lower.includes('spinach') || lower.includes('broccoli') || lower.includes('pepper') || lower.includes('berry') || lower.includes('blueberry') || lower.includes('strawberry') || lower.includes('apple') || lower.includes('banana') || lower.includes('lemon') || lower.includes('avocado') || lower.includes('greens') || lower.includes('veggie') || lower.includes('stir fry')) {
    produce.add(item);
  } else if (lower.includes('yogurt') || lower.includes('chicken') || lower.includes('salmon') || lower.includes('tofu') || lower.includes('turkey') || lower.includes('egg') || lower.includes('meat') || lower.includes('fish') || lower.includes('cheese')) {
    chilled.add(item);
  } else if (lower.includes('oats') || lower.includes('rice') || lower.includes('bread') || lower.includes('sourdough') || lower.includes('lentil') || lower.includes('chickpea') || lower.includes('bean') || lower.includes('seed') || lower.includes('chia') || lower.includes('flax') || lower.includes('quinoa')) {
    pantry.add(item);
  } else {
    storecupboard.add(item);
  }
}

function formatShoppingListMarkdown(listObj, title = "BiteBoard Grocery Shopping List") {
  let md = `# 🛒 ${title}\n\n`;
  md += `*Generated automatically by BiteBoard based on your weekly nutrition goals & gap analysis.*\n\n`;

  if (listObj.produce.length) {
    md += `### 🥦 Fresh Produce\n`;
    listObj.produce.forEach(i => md += `- [ ] ${i}\n`);
    md += `\n`;
  }
  if (listObj.chilled.length) {
    md += `### 🥩 Chilled & Proteins\n`;
    listObj.chilled.forEach(i => md += `- [ ] ${i}\n`);
    md += `\n`;
  }
  if (listObj.pantry.length) {
    md += `### 🌾 Grains, Pulses & Seeds\n`;
    listObj.pantry.forEach(i => md += `- [ ] ${i}\n`);
    md += `\n`;
  }
  if (listObj.storecupboard.length) {
    md += `### 🥫 Oils, Nuts & Storecupboard\n`;
    listObj.storecupboard.forEach(i => md += `- [ ] ${i}\n`);
    md += `\n`;
  }

  return md;
}

function formatAppleNotesText(listObj) {
  let text = `🛒 BiteBoard Shopping List\n\n`;
  if (listObj.produce.length) {
    text += `PRODUCE:\n` + listObj.produce.map(i => `• ${i}`).join('\n') + `\n\n`;
  }
  if (listObj.chilled.length) {
    text += `CHILLED & PROTEINS:\n` + listObj.chilled.map(i => `• ${i}`).join('\n') + `\n\n`;
  }
  if (listObj.pantry.length) {
    text += `GRAINS & SEEDS:\n` + listObj.pantry.map(i => `• ${i}`).join('\n') + `\n\n`;
  }
  if (listObj.storecupboard.length) {
    text += `STORECUPBOARD:\n` + listObj.storecupboard.map(i => `• ${i}`).join('\n') + `\n\n`;
  }
  return text;
}

module.exports = {
  generateShoppingList,
  formatShoppingListMarkdown,
  formatAppleNotesText,
};

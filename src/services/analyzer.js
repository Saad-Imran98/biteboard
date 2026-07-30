function analyzeWeekNutrition(meals = [], userSettings = {}) {
  const targetCalories = parseInt(userSettings.target_calories || '2600', 10);
  const targetProtein = parseInt(userSettings.target_protein || '100', 10);
  const targetFiber = parseInt(userSettings.target_fiber || '38', 10);

  // Group meals by date
  const dayMap = {};
  for (const meal of meals) {
    if (!dayMap[meal.date]) {
      dayMap[meal.date] = [];
    }
    dayMap[meal.date].push(meal);
  }

  const days = Object.keys(dayMap);
  const totalLoggedDays = days.length;

  if (totalLoggedDays === 0) {
    return null;
  }

  let loggedCaloriesDays = 0;
  let totalCalories = 0;
  let totalCarbs = 0;
  let totalProtein = 0;
  let totalFat = 0;
  let totalFiber = 0;
  let estimatedMeals = 0;

  let fruitDays = 0;
  let veggieDays = 0;
  let omega3Days = 0;
  let legumeDays = 0;

  const plantSet = new Set();

  for (const date of days) {
    const dayMeals = dayMap[date];
    let dayCalories = 0;
    let dayCarbs = 0;
    let dayProtein = 0;
    let dayFat = 0;
    let dayFiber = 0;
    let hasCalories = false;

    let dayHasFruit = false;
    let dayHasVeggie = false;
    let dayHasOmega3 = false;
    let dayHasLegume = false;

    for (const m of dayMeals) {
      const flags = m.flags || { fruit: false, vegetable: false, omega3: false, legume: false };
      if (flags.fruit) dayHasFruit = true;
      if (flags.vegetable) dayHasVeggie = true;
      if (flags.omega3) dayHasOmega3 = true;
      if (flags.legume) dayHasLegume = true;

      if (m.estimated) estimatedMeals++;

      if (m.plant_names && Array.isArray(m.plant_names)) {
        m.plant_names.forEach(p => plantSet.add(p));
      }

      if (m.calories != null) {
        dayCalories += m.calories;
        hasCalories = true;
        if (m.carbs != null) dayCarbs += m.carbs;
        if (m.protein != null) dayProtein += m.protein;
        if (m.fat != null) dayFat += m.fat;
        if (m.fiber != null) dayFiber += m.fiber;
      }
    }

    if (hasCalories) {
      loggedCaloriesDays++;
      totalCalories += dayCalories;
      totalCarbs += dayCarbs;
      totalProtein += dayProtein;
      totalFat += dayFat;
      totalFiber += dayFiber;
    }

    if (dayHasFruit) fruitDays++;
    if (dayHasVeggie) veggieDays++;
    if (dayHasOmega3) omega3Days++;
    if (dayHasLegume) legumeDays++;
  }

  const avgCalories = loggedCaloriesDays > 0 ? Math.round(totalCalories / loggedCaloriesDays) : 0;
  const avgCarbs = loggedCaloriesDays > 0 ? Math.round(totalCarbs / loggedCaloriesDays) : 0;
  const avgProtein = loggedCaloriesDays > 0 ? Math.round(totalProtein / loggedCaloriesDays) : 0;
  const avgFat = loggedCaloriesDays > 0 ? Math.round(totalFat / loggedCaloriesDays) : 0;
  const avgFiber = loggedCaloriesDays > 0 ? Math.round(totalFiber / loggedCaloriesDays) : 0;

  // Macro energy distribution (guaranteed 100% total)
  const macroKcal = (avgCarbs * 4) + (avgProtein * 4) + (avgFat * 9);
  let pctCarbs = 0, pctProtein = 0, pctFat = 0;
  if (macroKcal > 0) {
    pctCarbs = Math.round((avgCarbs * 4 / macroKcal) * 100);
    pctProtein = Math.round((avgProtein * 4 / macroKcal) * 100);
    pctFat = Math.round((avgFat * 9 / macroKcal) * 100);
  }

  const completenessScore = Math.min(100, Math.round((loggedCaloriesDays / 7.0) * 100));

  // Health Grade algorithm
  let gradePoints = 100;
  if (avgCalories > 0) {
    if (avgCalories > 3000 || avgCalories < 1800) gradePoints -= 15;
    else if (avgCalories > 2800 || avgCalories < 2200) gradePoints -= 5;
  } else {
    gradePoints -= 20;
  }

  if (avgProtein > 0) {
    if (avgProtein < targetProtein - 20) gradePoints -= 10;
  } else gradePoints -= 10;

  if (avgFiber > 0) {
    if (avgFiber < 20) gradePoints -= 10;
    else if (avgFiber < targetFiber - 8) gradePoints -= 5;
  } else gradePoints -= 10;

  if (veggieDays < 5) gradePoints -= 10;
  if (fruitDays < 4) gradePoints -= 10;
  if (omega3Days < 2) gradePoints -= 10;
  if (legumeDays < 2) gradePoints -= 5;

  let healthGrade = 'F';
  if (gradePoints >= 95) healthGrade = 'A+';
  else if (gradePoints >= 90) healthGrade = 'A';
  else if (gradePoints >= 85) healthGrade = 'B+';
  else if (gradePoints >= 80) healthGrade = 'B';
  else if (gradePoints >= 75) healthGrade = 'B-';
  else if (gradePoints >= 70) healthGrade = 'C+';
  else if (gradePoints >= 65) healthGrade = 'C';
  else if (gradePoints >= 60) healthGrade = 'C-';
  else if (gradePoints >= 50) healthGrade = 'D';

  // Recommendations & Groceries
  const recs = [];
  const groceries = [];

  if (fruitDays < 4) {
    recs.append?.("Increase Fruit Intake: Logged on " + fruitDays + " days. Add blueberries, bananas, or apples for micronutrients.");
    groceries.push("Fresh Blueberries/Strawberries", "Bananas", "Crisp Apples");
  } else {
    recs.push("Great job on fruits! Logged on " + fruitDays + " days.");
  }

  if (veggieDays < 5) {
    recs.push("Boost Vegetable Servings: Included on " + veggieDays + " days. Aim for 2.5-3 cups daily (e.g. spinach, broccoli, peppers).");
    groceries.push("Baby Spinach", "Broccoli Crowns", "Mixed Bell Peppers");
  } else {
    recs.push("Excellent veggie intake! Logged on " + veggieDays + " days.");
  }

  if (legumeDays < 2) {
    recs.push("Incorporate Legumes & Pulses: Logged on " + legumeDays + " days. Add lentils, chickpeas, or tofu for gut prebiotic fiber.");
    groceries.push("Red/Black Lentils", "Organic Chickpeas", "Tofu or Tempeh");
  }

  if (omega3Days < 2) {
    recs.push("Target Omega-3 Fatty Acids: Missing or scarce this week. Include salmon, mackerel, chia seeds, or walnuts.");
    groceries.push("Fresh/Canned Salmon or Mackerel", "Chia Seeds / Flaxseeds", "Walnuts");
  } else {
    recs.push("Omega-3 intake looks healthy! Included rich sources this week.");
  }

  if (avgFiber < targetFiber - 5) {
    recs.push("Focus on Dietary Fiber: Tracked average of " + avgFiber + "g is below target " + targetFiber + "g/day.");
    groceries.push("Rolled Oats / Bran Flakes", "Whole Wheat Bread");
  }

  if (avgProtein < targetProtein - 10) {
    recs.push("Increase Daily Protein: Average " + avgProtein + "g is below target " + targetProtein + "g/day.");
    groceries.push("Greek Yogurt (0% Fat)", "Chicken Breast", "Eggs");
  }

  return {
    logged_days_count: totalLoggedDays,
    calories_days_count: loggedCaloriesDays,
    avg_calories: avgCalories,
    avg_carbs: avgCarbs,
    avg_protein: avgProtein,
    avg_fat: avgFat,
    avg_fiber: avgFiber,
    pct_carbs: pctCarbs,
    pct_protein: pctProtein,
    pct_fat: pctFat,
    completeness_score: completenessScore,
    health_grade: healthGrade,
    fruit_days: fruitDays,
    veggie_days: veggieDays,
    omega3_days: omega3Days,
    legume_days: legumeDays,
    plant_diversity_count: plantSet.size,
    plant_list: Array.from(plantSet),
    estimated_meals: estimatedMeals,
    recommendations: recs,
    groceries: Array.from(new Set(groceries)),
    targets: {
      calories: targetCalories,
      protein: targetProtein,
      fiber: targetFiber,
    }
  };
}

module.exports = {
  analyzeWeekNutrition,
};

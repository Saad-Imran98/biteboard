function generateMealRecommendations(analysis) {
  const recommendations = [];

  if (!analysis) {
    return [
      {
        title: "Balanced Greek Yogurt & Berry Bowl",
        meal_type: "Breakfast",
        description: "0% Greek yogurt topped with fresh blueberries, 1 tbsp chia seeds, and chopped walnuts.",
        prep_time: "5 mins",
        macros: { calories: 350, protein: 28, carbs: 32, fat: 12, fiber: 7 },
        tags: ["High Protein", "Omega-3", "Fiber"]
      },
      {
        title: "Grilled Salmon with Quinoa & Steamed Broccoli",
        meal_type: "Dinner",
        description: "150g grilled salmon fillet over cooked quinoa with garlic steamed broccoli and lemon.",
        prep_time: "20 mins",
        macros: { calories: 580, protein: 42, carbs: 45, fat: 22, fiber: 8 },
        tags: ["Omega-3 Rich", "High Protein", "Veggies"]
      }
    ];
  }

  // Protein gap recommendation
  if (analysis.avg_protein < (analysis.targets?.protein || 100)) {
    recommendations.push({
      title: "Lemon Herb Chicken Breast & Lentil Salad",
      meal_type: "Lunch",
      description: "180g grilled chicken breast served over warm brown lentils, baby spinach, cucumber, and olive oil dressing.",
      prep_time: "15 mins",
      macros: { calories: 520, protein: 48, carbs: 38, fat: 14, fiber: 10 },
      tags: ["Protein Target", "Legumes", "Low GI"]
    });
  }

  // Omega-3 gap recommendation
  if (analysis.omega3_days < 2) {
    recommendations.push({
      title: "Smoked Mackerel & Avocado on Whole Wheat Sourdough",
      meal_type: "Breakfast",
      description: "Peppered smoked mackerel fillets flaked over toasted sourdough with sliced avocado and chia seeds.",
      prep_time: "10 mins",
      macros: { calories: 440, protein: 24, carbs: 28, fat: 26, fiber: 8 },
      tags: ["Omega-3 Boost", "Heart Healthy", "Healthy Fats"]
    });
  }

  // Fiber / Legume gap recommendation
  if (analysis.avg_fiber < (analysis.targets?.fiber || 38) || analysis.legume_days < 2) {
    recommendations.push({
      title: "Spiced Chickpea & Spinach Coconut Dahl",
      meal_type: "Dinner",
      description: "Simmered red lentils, chickpeas, fresh spinach, turmeric, ginger, and light coconut milk with brown rice.",
      prep_time: "25 mins",
      macros: { calories: 490, protein: 22, carbs: 68, fat: 12, fiber: 16 },
      tags: ["Fiber Powerhouse", "Prebiotic Legumes", "Gut Health"]
    });
  }

  // Veggie & Plant diversity recommendation
  if (analysis.veggie_days < 5 || analysis.plant_diversity_count < 15) {
    recommendations.push({
      title: "Tesco Rainbow Veggie Stir-Fry with Tofu",
      meal_type: "Dinner",
      description: "Tesco stir-fry pepper & veggie packet tossed with cubed organic tofu, edamame beans, and tamari soy sauce.",
      prep_time: "12 mins",
      macros: { calories: 380, protein: 26, carbs: 28, fat: 16, fiber: 9 },
      tags: ["UK Supermarket Classic", "Plant Diversity", "Veggies"]
    });
  }

  // Default fallback if all targets met
  if (recommendations.length === 0) {
    recommendations.push({
      title: "Berry Chia Seed Overnight Oats",
      meal_type: "Breakfast",
      description: "Rolled oats soaked in almond milk with chia seeds, flaxseed meal, raspberries, and a scoop of protein powder.",
      prep_time: "5 mins (Overnight)",
      macros: { calories: 410, protein: 25, carbs: 54, fat: 11, fiber: 12 },
      tags: ["Antioxidant Boost", "Balanced Macros"]
    });
  }

  return recommendations;
}

module.exports = {
  generateMealRecommendations,
};

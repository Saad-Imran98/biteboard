const db = require('../db/database');
const { analyzeWeekNutrition } = require('./analyzer');
const { buildHtmlReport, sendEmailReport } = require('./emailService');

function startCronScheduler() {
  // Check every minute if it is Sunday 20:00 (8 PM)
  setInterval(async () => {
    const now = new Date();
    if (now.getDay() === 0 && now.getHours() === 20 && now.getMinutes() === 0) {
      console.log('[Scheduler] Triggering scheduled Sunday weekly summary email job...');
      try {
        await runWeeklyEmailJob();
      } catch (err) {
        console.error('[Scheduler] Error running weekly email job:', err);
      }
    }
  }, 60000);
  console.log('[Scheduler] Cron scheduler started (weekly summary email scheduled for Sundays at 20:00).');
}

async function runWeeklyEmailJob(recipientEmail = null) {
  const allMeals = await db.getAllMeals();
  const settings = await db.getSettings();
  const recipient = recipientEmail || settings.email_recipient || 'Saad2379@gmail.com';

  const stats = analyzeWeekNutrition(allMeals, settings);
  if (!stats) {
    console.log('[Scheduler] No meals to summarize.');
    return { success: false, reason: 'No meals to summarize' };
  }

  const htmlBody = buildHtmlReport(allMeals, stats, settings);
  const subject = `${settings.user_name || "Saad"}'s BiteBoard Weekly Nutrition & Diet Summary`;

  const result = await sendEmailReport(recipient, subject, htmlBody);

  // Save archived summary to DB
  const today = new Date().toISOString().split('T')[0];
  await db.saveWeeklySummary({
    week_start: today,
    completeness_score: stats.completeness_score,
    health_grade: stats.health_grade,
    avg_calories: stats.avg_calories,
    avg_carbs: stats.avg_carbs,
    avg_protein: stats.avg_protein,
    avg_fat: stats.avg_fat,
    avg_fiber: stats.avg_fiber,
    plant_diversity_count: stats.plant_diversity_count,
  });

  return result;
}

module.exports = {
  startCronScheduler,
  runWeeklyEmailJob,
};

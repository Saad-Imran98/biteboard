function buildHtmlReport(meals, stats, userSettings = {}) {
  if (!stats) {
    return "<p>No meal data logged this week.</p>";
  }

  const userName = userSettings.user_name || "Saad Imran";
  const userAge = userSettings.user_age || "27";
  const targetCal = stats.targets?.calories || 2600;

  const recsHtml = (stats.recommendations || [])
    .map(r => `<li style="margin-bottom: 12px; font-size: 14px; line-height: 1.5; color: #333333;">${r}</li>`)
    .join('');

  const groceriesHtml = (stats.groceries || [])
    .map(g => `<span style="display: inline-block; background-color: #eef2f7; color: #1e3a8a; border-radius: 12px; padding: 4px 10px; margin: 4px; font-size: 13px; font-weight: 500; border: 1px solid #cbd5e1;">${g}</span>`)
    .join('');

  // Group meals by date
  const dayMap = {};
  for (const m of meals) {
    if (!dayMap[m.date]) dayMap[m.date] = [];
    dayMap[m.date].push(m);
  }

  let tableRows = '';
  for (const [dateStr, dayMeals] of Object.entries(dayMap)) {
    let mealsText = dayMeals.map(m => {
      const calStr = m.calories ? ` (${m.calories} kcal)` : '';
      const estTag = m.estimated ? ` <span style="color:#64748b; font-size:11px;">(est. via OFF UK)</span>` : '';
      return `<div style="margin-bottom: 6px;"><strong>${m.meal_type}:</strong> ${m.description}${calStr}${estTag}</div>`;
    }).join('');

    const dayCals = dayMeals.reduce((acc, m) => acc + (m.calories || 0), 0);
    const sumStr = dayCals > 0 ? `<strong>Sum:</strong> ~${dayCals} kcal` : `<span style="color: #ef4444;">No macros logged</span>`;

    tableRows += `
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 12px; font-size: 14px; font-weight: 600; color: #1e293b; vertical-align: top; width: 150px;">${dateStr}</td>
        <td style="padding: 12px; font-size: 14px; color: #334155; vertical-align: top;">${mealsText}</td>
        <td style="padding: 12px; font-size: 14px; color: #1e293b; vertical-align: top; width: 130px; text-align: right;">${sumStr}</td>
      </tr>
    `;
  }

  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>BiteBoard Weekly Nutrition & Diet Summary</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b;">
    <div style="max-width: 650px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06); overflow: hidden; border: 1px solid #e2e8f0;">
        
        <div style="background-color: #1e3a8a; padding: 24px; text-align: center; color: #ffffff;">
            <h1 style="margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.025em;">BiteBoard Weekly Summary</h1>
            <p style="margin: 6px 0 0 0; font-size: 14px; color: #93c5fd; font-weight: 500;">Tailored for ${userName} • Male, ${userAge} Years Old</p>
        </div>

        <div style="padding: 24px;">
            <p style="font-size: 16px; font-weight: 600; margin-top: 0; color: #0f172a;">Hi ${userName.split(' ')[0]},</p>
            <p style="font-size: 14px; line-height: 1.5; color: #475569; margin-bottom: 24px;">
                Here is your weekly meal log review compiled by <strong>BiteBoard</strong>. This review evaluates log completeness, healthiness grade, macro breakdown, plant diversity count, and actionable grocery suggestions.
            </p>

            <div style="display: table; width: 100%; table-layout: fixed; margin-bottom: 24px; border-collapse: separate; border-spacing: 12px 0;">
                <div style="display: table-cell; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 16px; text-align: center; vertical-align: top;">
                    <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #1e40af; margin-bottom: 4px;">Completeness</div>
                    <div style="font-size: 28px; font-weight: 800; color: #1e3a8a;">${stats.completeness_score}%</div>
                    <div style="font-size: 12px; color: #1e40af; margin-top: 4px;">${stats.calories_days_count}/7 Days</div>
                </div>
                <div style="display: table-cell; background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 16px; text-align: center; vertical-align: top;">
                    <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #166534; margin-bottom: 4px;">Health Grade</div>
                    <div style="font-size: 28px; font-weight: 800; color: #15803d;">${stats.health_grade}</div>
                    <div style="font-size: 12px; color: #15803d; margin-top: 4px;">Plant Count: ${stats.plant_diversity_count}/30</div>
                </div>
                <div style="display: table-cell; background-color: #fff7ed; border: 1px solid #fed7aa; border-radius: 8px; padding: 16px; text-align: center; vertical-align: top;">
                    <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #9a3412; margin-bottom: 4px;">Avg Calories</div>
                    <div style="font-size: 28px; font-weight: 800; color: #c2410c;">~${stats.avg_calories}</div>
                    <div style="font-size: 12px; color: #9a3412; margin-top: 4px;">Target: ${targetCal} kcal</div>
                </div>
            </div>

            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
                <h3 style="margin-top: 0; margin-bottom: 12px; font-size: 14px; font-weight: 700; color: #334155; text-transform: uppercase; letter-spacing: 0.05em;">Weekly Macro Distribution</h3>
                <div style="width: 100%; height: 24px; border-radius: 6px; overflow: hidden; display: table; table-layout: fixed; margin-bottom: 12px;">
                    <div style="display: table-cell; width: ${stats.pct_carbs}%; background-color: #3b82f6; text-align: center; vertical-align: middle; color: #ffffff; font-size: 11px; font-weight: bold;">Carbs</div>
                    <div style="display: table-cell; width: ${stats.pct_protein}%; background-color: #10b981; text-align: center; vertical-align: middle; color: #ffffff; font-size: 11px; font-weight: bold;">Protein</div>
                    <div style="display: table-cell; width: ${stats.pct_fat}%; background-color: #f59e0b; text-align: center; vertical-align: middle; color: #ffffff; font-size: 11px; font-weight: bold;">Fat</div>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 12px; color: #64748b;">
                    <div>Carbs: <strong>${stats.avg_carbs}g</strong> (${stats.pct_carbs}%)</div>
                    <div>Protein: <strong>${stats.avg_protein}g</strong> (${stats.pct_protein}%)</div>
                    <div>Fat: <strong>${stats.avg_fat}g</strong> (${stats.pct_fat}%)</div>
                </div>
            </div>

            <div style="margin-bottom: 24px;">
                <h2 style="font-size: 16px; font-weight: 700; color: #1e3a8a; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin-top: 0; margin-bottom: 12px;">Nutritional Completeness & Recommendations</h2>
                <ul style="margin: 0; padding-left: 20px;">
                    ${recsHtml}
                </ul>
            </div>

            <div style="background-color: #f0fdfa; border: 1px solid #ccfbf1; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
                <h3 style="margin-top: 0; margin-bottom: 8px; font-size: 14px; font-weight: 700; color: #0f766e; text-transform: uppercase; letter-spacing: 0.05em;">🛒 Next Week's Recommended Grocery Additions</h3>
                <div style="margin: -4px;">
                    ${groceriesHtml}
                </div>
            </div>

            <div style="margin-bottom: 24px;">
                <h2 style="font-size: 16px; font-weight: 700; color: #1e3a8a; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin-top: 0; margin-bottom: 12px;">Logged Meals Directory</h2>
                <table style="width: 100%; border-collapse: collapse; text-align: left;">
                    <thead>
                        <tr style="background-color: #f1f5f9; border-bottom: 2px solid #cbd5e1;">
                            <th style="padding: 10px 12px; font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase;">Day / Date</th>
                            <th style="padding: 10px 12px; font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase;">Meals & Dishes</th>
                            <th style="padding: 10px 12px; font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; text-align: right;">Day Calories</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${tableRows}
                    </tbody>
                </table>
            </div>

            <div style="border-top: 1px solid #e2e8f0; padding-top: 16px; text-align: center; color: #94a3b8; font-size: 11px; line-height: 1.4;">
                Sent automatically by <strong>BiteBoard</strong>.<br>
                Powered by Open Food Facts UK & USDA Dietary Guidelines.
            </div>
        </div>
    </div>
</body>
</html>`;
}

const nodemailer = require('nodemailer');

async function sendEmailReport(recipient, subject, htmlBody) {
  console.log(`[Email Service] Preparing to send weekly nutrition summary to ${recipient}.`);

  const smtpUser = process.env.SMTP_EMAIL;
  const smtpPass = process.env.SMTP_PASSWORD;

  if (!smtpUser || !smtpPass) {
    console.warn('[Email Service] SMTP credentials (SMTP_EMAIL, SMTP_PASSWORD) are missing. Simulating email instead.');
    console.log(`[Email Service] Simulated email to ${recipient}. Length: ${htmlBody.length} bytes.`);
    return { success: true, simulated: true, recipient, warning: "Missing SMTP credentials in .env" };
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  try {
    const info = await transporter.sendMail({
      from: `"BiteBoard" <${smtpUser}>`,
      to: recipient,
      subject: subject,
      html: htmlBody,
    });
    console.log(`[Email Service] Email sent successfully: ${info.messageId}`);
    return { success: true, simulated: false, recipient, messageId: info.messageId };
  } catch (error) {
    console.error(`[Email Service] Failed to send email to ${recipient}:`, error);
    throw error;
  }
}

module.exports = {
  buildHtmlReport,
  sendEmailReport,
};

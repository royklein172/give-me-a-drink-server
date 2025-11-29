require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// בדיקה שהשרת עובד
app.get("/", (req, res) => {
  res.json({ ok: true });
});


app.post("/api/analyze", async (req, res) => {

  console.log("🔥 Request arrived to /api/suggest:");
  console.log(req.body);   // << מדפיס מה האפליקציה שלחה

  try {
    const { text } = req.body || {};

    if (!text || !text.trim()) {
      return res.status(400).json({ error: "Missing 'text' field" });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "Server missing OPENAI_API_KEY" });
    }

    const gptResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        input: [
          {
            role: "system",
            content: `
אתה מנתח טקסט חופשי בעברית על קוקטיילים.

תחזיר אך ורק JSON תקני במבנה:

{
  "ingredients": string[],
  "preferences": {
    "sweetness": string|null,
    "sourness": string|null,
    "strength": string|null,
    "style": string[]
  },
  "constraints": {
    "excludeIngredients": string[],
    "allergies": string[]
  }
}

בלי טקסט נוסף, רק JSON.
`.trim()
          },
          { role: "user", content: text }
        ]
      })
    });

    if (!gptResponse.ok) {
      const errText = await gptResponse.text();
      console.error("OpenAI analyze error:", gptResponse.status, errText);
      return res.status(500).json({ error: "OpenAI analyze error" });
    }

    const data = await gptResponse.json();

    let textContent =
      data?.output?.[0]?.content?.[0]?.text ||
      data?.output_text ||
      null;

    if (!textContent || typeof textContent !== "string") {
      console.error("No text content from OpenAI analyze:", data);
      return res.status(500).json({ error: "No text from OpenAI" });
    }

    textContent = textContent.trim();
    const first = textContent.indexOf("{");
    const last = textContent.lastIndexOf("}");
    if (first !== -1 && last !== -1 && last > first) {
      textContent = textContent.slice(first, last + 1);
    }

    const parsed = JSON.parse(textContent);
    return res.json(parsed);
  } catch (err) {
    console.error("Server /api/analyze error:", err);
    return res.status(500).json({ error: "Server error in /api/analyze" });
  }
});





app.post("/api/suggest", async (req, res) => {
  try {
    const { parsedInput, profileSummary, count } = req.body || {};

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "Server missing OPENAI_API_KEY" });
    }

    // כמה קוקטיילים להחזיר (ברירת מחדל 3)
    const howMany = typeof count === "number" && count > 0 ? count : 3;

    const gptResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4.1",
        input: [
          {
            role: "system",
            content: `
You are an expert cocktail mixologist for Israeli users.

Return ONLY a JSON array of cocktails, no extra text.
Each object must look like:

[
  {
    "id": "ai-1",
    "nameEn": "Vodka Espresso Sour",
    "glassTypeEn": "Rocks glass",
    "methodEn": "Shaken",
    "descriptionHe": "תיאור קצר בעברית של הקוקטייל.",
    "baseSpirit": "vodka",
    "sweetness": "low" | "medium" | "high",
    "strength": "low" | "medium" | "high",
    "styleTags": ["sour","refreshing"],
    "ingredientsHe": ["שורה לכל מרכיב בעברית"],
    "stepsHe": ["שורה לכל שלב הכנה בעברית"],
    "imagePromptEn": "English prompt describing the drink photo style"
  }
]

Only the JSON array.
          `.trim(),
          },
          {
            role: "user",
            content: JSON.stringify({
              parsedInput,
              profileSummary,
              count: howMany,
            }),
          },
        ],
      }),
    });

    if (!gptResponse.ok) {
      const txt = await gptResponse.text();
      console.error("OpenAI suggest error:", gptResponse.status, txt);
      return res.status(500).json({ error: "OpenAI suggest error" });
    }

    const data = await gptResponse.json();

    let textContent =
      data?.output?.[0]?.content?.[0]?.text ||
      data?.output_text ||
      null;

    if (!textContent || typeof textContent !== "string") {
      console.error("No text content from OpenAI suggest:", data);
      return res.status(500).json({ error: "No text from OpenAI" });
    }

    // להוציא רק את החלק של ה־JSON (במידה והמודל הוסיף משהו)
    textContent = textContent.trim();
    const firstBrace = textContent.indexOf("[");
    const lastBrace = textContent.lastIndexOf("]");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      textContent = textContent.slice(firstBrace, lastBrace + 1);
    }

    let cocktails = [];
    try {
      cocktails = JSON.parse(textContent);
    } catch (e) {
      console.error("Failed to parse cocktails JSON:", e, textContent);
      cocktails = [];
    }

    if (!Array.isArray(cocktails)) {
      cocktails = [];
    }

    // להחזיר לאפליקציה
    return res.json({ cocktails });
  } catch (err) {
    console.error("Server /api/suggest error:", err);
    return res.status(500).json({ error: "Server error in /api/suggest" });
  }
});






const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("Server running on port " + PORT);
});

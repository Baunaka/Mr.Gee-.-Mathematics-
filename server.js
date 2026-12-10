
import express from "express";
import OpenAI from "openai";
import cors from "cors";
import rateLimit from "express-rate-limit";

const app = express();

app.use(cors({
    origin: process.env.FRONTEND_URL || true
}));

app.use(express.json({ limit: "30kb" }));

const limiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 10
});

app.use("/api/", limiter);

app.get("/", (req, res) => {
    res.json({
        message: "Mr. Gee Solutions AI Mathematics API is running."
    });
});

app.post("/api/generate-notes", async (req, res) => {
    try {
        const { grade, pathway, topic } = req.body;

        if (
            !["Grade 9", "Grade 10", "Grade 11", "Grade 12"].includes(grade) ||
            !["General Mathematics", "Advanced Mathematics"].includes(pathway) ||
            typeof topic !== "string" ||
            !topic.trim() ||
            topic.length > 150
        ) {
            return res.status(400).json({
                error: "Please provide a valid grade, pathway and topic."
            });
        }

        if (
            pathway === "Advanced Mathematics" &&
            !["Grade 11", "Grade 12"].includes(grade)
        ) {
            return res.status(400).json({
                error: "Advanced Mathematics is available for Grades 11 and 12."
            });
        }

        if (!process.env.OPENAI_API_KEY) {
            return res.status(503).json({
                error: "AI service is not configured yet."
            });
        }

        const client = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY
        });

        const response = await client.responses.create({
            model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
            instructions: `
You are Mr. Gee Solutions, a mathematics education assistant
for Papua New Guinea students.

Write accurate, age-appropriate mathematics summary notes.
Use clear English and show mathematical working step by step.
Do not invent official syllabus requirements.

Organise the answer under:
1. Topic introduction
2. Learning objectives
3. Summary notes
4. Important formulas
5. Worked examples with solutions
6. Practice questions
7. Answers and explanations

Match the difficulty to the selected grade and pathway.
`,
            input: `Create mathematics notes for:
Grade: ${grade}
Pathway: ${pathway}
Topic: ${topic}`
        });

        res.json({
            success: true,
            notes: response.output_text
        });

    } catch (error) {
        console.error("AI generation error:", error.message);

        res.status(500).json({
            error: "Unable to generate notes. Please try again later."
        });
    }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Mr. Gee AI server running on port ${PORT}`);
});

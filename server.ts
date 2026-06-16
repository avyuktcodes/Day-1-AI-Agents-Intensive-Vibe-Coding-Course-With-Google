import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "missing",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API constraints: Generate a witty dark-fantasy message
  app.post("/api/coach", async (req, res) => {
    try {
      const { score, causeOfDeath } = req.body;
      
      const prompt = `You are a witty, somewhat cruel but ultimately helpful AI "Death Coach" for a dark fantasy bullet-hell survival game called Arcane Survivor.
      The player has just died. 
      Score: ${score}
      Cause of death: ${causeOfDeath}
      
      Write a short, engaging, in-character message (not more than 3 sentences). Taunt them slightly about their death, but offer 1 tip to survive longer. No markdown formatting, just plain text.`;
      
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          systemInstruction: "You are the Arcane Death Coach.",
        }
      });
      
      res.json({ message: response.text });
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ message: "The Void blocks my voice... try again." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

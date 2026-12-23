
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const multer = require("multer");
const OpenAI = require("openai");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public")));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

function requireAI(req, res, next) {
  if (!openai) {
    return res.status(503).json({
      error: "AI is not configured. Add OPENAI_API_KEY to your hosting environment."
    });
  }
  next();
}

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    app: "SuperGPT",
    aiConfigured: Boolean(openai)
  });
});

// AI Chat
app.post("/api/chat", requireAI, async (req, res) => {
  try {
    const { messages, webSearch } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Messages are required." });
    }

    const input = messages.slice(-30).map((message) => ({
      role: ["user", "assistant"].includes(message.role)
        ? message.role
        : "user",
      content: String(message.content || "").slice(0, 20000)
    }));

    const response = await openai.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      instructions:
        "You are SuperGPT, a helpful, accurate and friendly AI assistant. Reply in the user's language.",
      input,
      ...(webSearch ? { tools: [{ type: "web_search_preview" }] } : {})
    });

    res.json({
      reply: response.output_text || "No response generated.",
      id: response.id
    });
  } catch (error) {
    console.error("Chat error:", error.message);
    res.status(500).json({ error: "Unable to generate a response." });
  }
});

// Image Generation
app.post("/api/image", requireAI, async (req, res) => {
  try {
    const prompt = String(req.body.prompt || "").trim();

    if (!prompt) {
      return res.status(400).json({ error: "Image prompt is required." });
    }

    const result = await openai.images.generate({
      model: "gpt-image-1",
      prompt,
      size: "1024x1024"
    });

    res.json({
      image: result.data[0].b64_json
        ? `data:image/png;base64,${result.data[0].b64_json}`
        : null
    });
  } catch (error) {
    console.error("Image error:", error.message);
    res.status(500).json({ error: "Image generation failed." });
  }
});

// Text to Speech
app.post("/api/tts", requireAI, async (req, res) => {
  try {
    const text = String(req.body.text || "").trim();

    if (!text) {
      return res.status(400).json({ error: "Text is required." });
    }

    const audio = await openai.audio.speech.create({
      model: "gpt-4o-mini-tts",
      voice: "alloy",
      input: text.slice(0, 4000)
    });

    const buffer = Buffer.from(await audio.arrayBuffer());

    res.set("Content-Type", "audio/mpeg");
    res.send(buffer);
  } catch (error) {
    console.error("TTS error:", error.message);
    res.status(500).json({ error: "Voice generation failed." });
  }
});

// Voice to Text
app.post("/api/transcribe", requireAI, upload.single("audio"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Audio file is required." });
    }

    const file = new File(
      [req.file.buffer],
      req.file.originalname || "audio.webm",
      { type: req.file.mimetype || "audio/webm" }
    );

    const transcription = await openai.audio.transcriptions.create({
      file,
      model: "whisper-1"
    });

    res.json({ text: transcription.text });
  } catch (error) {
    console.error("Transcription error:", error.message);
    res.status(500).json({ error: "Transcription failed." });
  }
});

// API status
app.get("/api/status", (req, res) => {
  res.json({
    app: "SuperGPT",
    version: "1.0.0",
    aiConfigured: Boolean(openai)
  });
});

// Frontend fallback
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`SuperGPT running on port ${PORT}`);
});

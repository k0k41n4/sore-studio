import { Hono } from "hono";
import { cors } from "hono/cors";

type Bindings = {
  GEMINI_API_KEY: string;
  GEMINI_MODEL?: string;
  GEMINI_IMAGE_MODEL?: string;
  OWNER_PIN: string;
};

interface SlideItem {
  badge?: string;
  title: string;
  body: string;
}

const BRAND_VOICES: Record<
  string,
  { id: string; en: string; bgVibe: string }
> = {
  oracle: {
    id: "Gaya bahasa: mistis namun tajam, jujur, emosional, dan langsung kena ke situasi orang yang lagi overthinking. Slide terakhir ajak tarik kartu sendiri di oracle.sorelabs.com tanpa login.",
    en: "Tone: mystical yet sharp, honest, emotionally resonant, and relatable for overthinkers. End with a CTA to pull cards at oracle.sorelabs.com with zero login.",
    bgVibe:
      "dark moody mystical tarot atmosphere, subtle moonlight glow, deep obsidian and muted violet shadows, cinematic fine art film grain, minimalist, NO TEXT, NO LETTERS, NO WATERMARK",
  },
  esapick: {
    id: "Gaya bahasa: spontan, santai, sedikit nakal, to the point. Bantu orang berhenti bingung dan langsung gerak. Slide terakhir arahkan ke esapick.com.",
    en: "Tone: spontaneous, casual, playful, and direct. Help readers stop overthinking and pick instantly. End with a CTA to esapick.com.",
    bgVibe:
      "moody urban night photography aesthetic, subtle warm amber street light bokeh on dark concrete, minimalist editorial film grain, NO TEXT, NO LETTERS, NO WATERMARK",
  },
  wanbe: {
    id: "Gaya bahasa: roaster brutal, sarkas halus, jujur tanpa basa-basi. Bongkar alasan klise user. Slide terakhir arahkan ke wanbe.sorelabs.com.",
    en: "Tone: brutally honest roaster, dry sarcasm, zero fluff. Call out excuses. End with a CTA to wanbe.sorelabs.com.",
    bgVibe:
      "stark high-contrast black and white brutalist editorial background, dramatic hard shadow light beam on matte charcoal paper texture, subtle film grain, NO TEXT, NO LETTERS, NO WATERMARK",
  },
  sorelabs: {
    id: "Gaya bahasa: modern, misterius, minimalis — identitas Digital Entertainment & Mystical Tech Studio. Tanpa bahasa corporate/B2B.",
    en: "Tone: modern, mysterious, minimalist — a Digital Entertainment & Mystical Tech Studio. Zero corporate or B2B jargon.",
    bgVibe:
      "minimalist monochrome dark studio background, abstract soft glowing smoke or glass refraction on deep matte black, editorial aesthetic, NO TEXT, NO LETTERS, NO WATERMARK",
  },
};

const app = new Hono<{ Bindings: Bindings }>();

app.onError((err, c) => {
  return c.json(
    { error: "Server error", detail: err?.message || String(err) },
    500
  );
});

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "x-owner-pin"],
  })
);

function isOwner(c: {
  req: {
    header: (k: string) => string | undefined;
    query: (k: string) => string | undefined;
  };
  env: Bindings;
}): boolean {
  const provided =
    c.req.header("x-owner-pin") ||
    c.req.query("owner_pin") ||
    c.req.query("pin");
  return Boolean(provided && c.env.OWNER_PIN && provided === c.env.OWNER_PIN);
}

app.get("/", (c) => {
  return c.json({
    ok: true,
    service: "studio-serv",
    brands: Object.keys(BRAND_VOICES),
  });
});

// 1. Generate Carousel / Pinterest Pin JSON (Tajam & Anti-Klise)
app.post("/api/generate", async (c) => {
  if (!isOwner(c)) {
    return c.json({ error: "OWNER_PIN salah atau kosong!" }, 403);
  }
  if (!c.env.GEMINI_API_KEY) {
    return c.json({ error: "GEMINI_API_KEY belum diset" }, 500);
  }

  const body = await c.req.json<{
    product?: string;
    format?: "carousel" | "pinterest";
    count?: number;
    lang?: "id" | "en";
    prompt?: string;
  }>();

  const product = (body.product || "oracle").toLowerCase();
  const brand = BRAND_VOICES[product] || BRAND_VOICES.oracle;
  const format = body.format === "pinterest" ? "pinterest" : "carousel";
  const count = Math.min(Math.max(Number(body.count || 7), 1), 10);
  const lang: "id" | "en" = body.lang === "en" ? "en" : "id";
  const prompt = (body.prompt || "").trim();

  if (!prompt) {
    return c.json({ error: "Topik wajib diisi" }, 400);
  }

  const paddedCount = String(count).padStart(2, "0");

  const systemPrompt =
    lang === "en"
      ? `You are a brutally honest, sharp, minimalist editorial writer for "Sorelabs".
${brand.en}

Topic:
"""
${prompt}
"""

STRICT RULES:
1. ZERO clichés. BANNED: "unlock", "journey", "universe wants", "trust the process", "embrace", "here are X signs".
2. Slide 1 MUST be a blunt truth or curiosity gap (max 7 words).
3. Middle slides: short punchy contrast ("You think X. Reality: Y."). No lecturing.
4. Last slide: 1 sharp closing sentence + natural CTA.
5. Keep every "body" under 20 words.

Format: ${format === "pinterest" ? `${count} standalone Pinterest Pins (2:3)` : `${count}-slide Instagram Carousel (4:5)`}.
Return PURE JSON ONLY (no markdown backticks):
{
  "slides": [
    {
      "badge": "01 / ${paddedCount}",
      "title": "Max 7 words. Sharp.",
      "body": "Max 20 words. Punchy contrast."
    }
  ],
  "caption": "2 blunt sentences + 5 hashtags."
}
EXACTLY ${count} items.`
      : `Kamu adalah penulis editorial minimalis yang tajam, jujur, dan anti basa-basi untuk "Sorelabs".
${brand.id}

Topik:
"""
${prompt}
"""

ATURAN KERAS:
1. DILARANG pakai bahasa motivator klise. Kata HARAM: "jangan lupa", "percayalah pada proses", "semesta sedang bekerja", "kamu tidak sendiri", "berikut adalah", "mari kita bahas".
2. Slide 1 WAJIB tamparan realita atau rasa penasaran yang bikin berhenti scroll (maks 7 kata).
3. Slide tengah: pola kontras tajam ("Lo kira X. Aslinya Y."). Pendek, nyelekit, akurat.
4. Slide terakhir: 1 kalimat penutup yang nempel + CTA santai.
5. Maksimal 20 kata per "body" biar lega dan dramatis.

Format: ${format === "pinterest" ? `${count} ide Pinterest Pin vertikal (2:3)` : `${count} slide Carousel Instagram (4:5)`}.
Kembalikan JSON murni TANPA markdown backtick:
{
  "slides": [
    {
      "badge": "01 / ${paddedCount}",
      "title": "Maks 7 kata. Tajam & nyelekit.",
      "body": "Maks 20 kata. Padat, dramatis, kontras."
    }
  ],
  "caption": "2 kalimat singkat yang ngena + 5 hashtag relevan."
}
TEPAT ${count} item.`;

  const model = c.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": c.env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: systemPrompt }] }],
      generationConfig: {
        temperature: 0.9,
        maxOutputTokens: 1600,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    return c.json({ error: "Gemini API error", detail: await res.text() }, 502);
  }

  const json = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };

  let raw = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
  raw = raw.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();

  try {
    const parsed = JSON.parse(raw) as { slides: SlideItem[]; caption: string };
    return c.json({ ok: true, product, format, ...parsed });
  } catch {
    return c.json({ error: "Gagal parsing JSON", raw }, 500);
  }
});

// 2. Generate 1 Background AI (Tanpa Teks) buat semua slide biar nggak datar
app.post("/api/bg", async (c) => {
  if (!isOwner(c)) {
    return c.json({ error: "OWNER_PIN salah atau kosong!" }, 403);
  }
  if (!c.env.GEMINI_API_KEY) {
    return c.json({ error: "GEMINI_API_KEY belum diset" }, 500);
  }

  const body = await c.req.json<{ product?: string; customPrompt?: string }>();
  const product = (body.product || "oracle").toLowerCase();
  const brand = BRAND_VOICES[product] || BRAND_VOICES.oracle;
  const imgPrompt = body.customPrompt?.trim()
    ? `${body.customPrompt.trim()}, NO TEXT, NO LETTERS, NO WATERMARK`
    : brand.bgVibe;

  const model = c.env.GEMINI_IMAGE_MODEL || "imagen-3.0-generate-002";
  const url = `[https://generativelanguage.googleapis.com/v1beta/models/$](https://generativelanguage.googleapis.com/v1beta/models/$){model}:predict`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": c.env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      instances: [{ prompt: imgPrompt }],
      parameters: { sampleCount: 1, aspectRatio: "3:4" },
    }),
  });

  if (!res.ok) {
    return c.json({ error: "Image API error", detail: await res.text() }, 502);
  }

  const data = (await res.json()) as {
    predictions?: { bytesBase64Encoded?: string; mimeType?: string }[];
  };
  const pred = data.predictions?.[0];
  if (!pred?.bytesBase64Encoded) {
    return c.json({ error: "Gambar kosong dari API" }, 502);
  }

  const mime = pred.mimeType || "image/jpeg";
  return c.json({
    ok: true,
    dataUrl: `data:${mime};base64,${pred.bytesBase64Encoded}`,
  });
});

export default app;
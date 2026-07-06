# 🎬 Shorts Factory

An autonomous AI-powered YouTube Shorts production system built on top of [MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo).

**Shorts Factory** automatically generates, renders, and publishes YouTube Shorts on a daily schedule — completely hands-free. Powered by Google Cloud Run, n8n automation, Supabase, and Google Vertex AI.

---

## ✨ Features

- 🤖 **AI Script Writer** — Generates 45-60 second viral fitness/motivation scripts using Gemini 2.5 Pro + Tavily web search
- 🎨 **Smart Caption Styles** — AI picks the best caption style from your database for each video's energy
- 🎵 **BGM Selection** — AI selects the perfect background music track from your library
- 🎬 **Cloud Render** — Renders full 9:16 vertical videos on Google Cloud Run (no local GPU needed)
- 📤 **Auto YouTube Upload** — Uploads directly to your YouTube channel as public videos
- 📊 **Analytics Dashboard** — React dashboard with real-time Supabase data, channel management, and Jarvis AI chat
- ⏰ **Daily Scheduling** — n8n scheduler triggers one render per day at your chosen time

---

## 🏗️ Architecture

```
n8n Scheduler (daily cron)
    │
    ▼
AI Content Director (n8n)
  ├── Gemini 2.5 Pro → Script (120-150 words)
  ├── Caption Selector → Best style from Supabase
  └── BGM Selector → Best music from Supabase
    │
    ▼
Controller (n8n) → Cloud Run Job trigger
    │
    ▼
Render Worker (Google Cloud Run)
  ├── MoneyPrinterTurbo render engine
  ├── Pexels stock video download
  ├── Edge TTS voiceover
  └── Upload final MP4 → Google Cloud Storage
    │
    ▼
Render Callback Webhook (n8n)
  ├── Download video from GCS
  ├── Upload to YouTube (public)
  └── Update Supabase video status
    │
    ▼
Dashboard (React + Vite) ← Supabase real-time
```

---

## 📁 Repository Structure

```
shorts-factory/
├── dashboard/              # React + Vite dashboard frontend
│   ├── src/
│   │   ├── App.jsx         # Main dashboard application
│   │   ├── index.css       # Global styles
│   │   └── main.jsx        # Entry point
│   ├── .env.example        # Environment variable template
│   ├── package.json
│   └── vite.config.js      # Dev server with GCP token proxy
├── shorts_factory/         # Cloud Run render worker
│   ├── render_worker.py    # Main render worker entry point
│   ├── cloudbuild.render-worker.yaml
│   ├── deploy_cloudrun_job.ps1   # One-click deploy script (Windows)
│   ├── cloudrun.env.example
│   └── workflows/          # Exported n8n workflow JSONs
├── app/                    # MoneyPrinterTurbo core (modified)
├── Dockerfile.cloudrun     # Cloud Run optimized Dockerfile
├── config.example.toml     # Config template
└── requirements.txt
```

---

## 🚀 Setup Guide

### Prerequisites

- Google Cloud Project with billing enabled
- n8n instance (self-hosted or cloud)
- Supabase project
- YouTube channel with OAuth credentials in n8n

### 1. Supabase Schema

Create these tables in your Supabase project:

```sql
CREATE TABLE channels (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  channel_name TEXT NOT NULL,
  handle TEXT,
  niche TEXT DEFAULT 'fitness',
  posting_schedule TEXT DEFAULT '30 12 * * *',
  youtube_credentials_id TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE videos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  channel_id UUID REFERENCES channels(id),
  job_id TEXT UNIQUE,
  title TEXT,
  script TEXT,
  gcs_video_url TEXT,
  youtube_video_id TEXT,
  status TEXT DEFAULT 'rendering',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE caption_styles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  style_name TEXT UNIQUE NOT NULL,
  font_name TEXT DEFAULT 'STHeitiMedium.ttc',
  font_size INTEGER DEFAULT 72,
  text_fore_color TEXT DEFAULT '#FFFFFF',
  text_background_color TEXT DEFAULT '#000000',
  rounded_subtitle_background BOOLEAN DEFAULT true,
  stroke_color TEXT DEFAULT '#000000',
  stroke_width FLOAT DEFAULT 2,
  active_word_color TEXT DEFAULT '#FFCC00',
  subtitle_style TEXT DEFAULT 'classic'
);

CREATE TABLE background_music (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  file_path_or_url TEXT NOT NULL,
  default_volume FLOAT DEFAULT 0.12,
  vibe TEXT DEFAULT 'motivational'
);

CREATE TABLE analytics (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  channel_id UUID REFERENCES channels(id),
  record_date DATE NOT NULL,
  views INTEGER DEFAULT 0,
  watch_time_hours FLOAT DEFAULT 0,
  subscribers_gained INTEGER DEFAULT 0,
  revenue_usd FLOAT DEFAULT 0,
  ctr FLOAT DEFAULT 0
);
```

### 2. Deploy Cloud Run Worker

```powershell
# From project root (Windows)
.\shorts_factory\deploy_cloudrun_job.ps1 -ProjectId "your-gcp-project-id"
```

### 3. Run Dashboard Locally

```bash
cd dashboard
npm install
cp .env.example .env.local
# Edit .env.local: set VITE_GCP_KEY_PATH=/path/to/your/service-account-key.json
npm run dev
# Open http://localhost:5173
```

### 4. Configure Dashboard Settings

In the **Settings** tab, enter:
- Supabase URL & API Key
- n8n Jarvis Chat webhook URL

---

## 🔒 Security Notes

- Never commit `key.json`, `.env.local`, or `config.toml` to git
- The dashboard uses Supabase public anon key (safe for client-side)
- GCP service account key is only used locally via Vite dev server proxy

---

## 📝 License

MIT — built on [MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo).

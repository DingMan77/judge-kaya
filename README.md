# Judge Kaya

A warm, cute, genuinely fair AI relationship mediator powered by **Gemini 4** (`google-genai` Interactions API) and deployed on **Google Cloud Run**.

## What Makes Judge Kaya Fair & Objective
- **Two-Button Pass-the-Phone Debate Clock**: Dedicated speaker buttons prevent speaker-diarization chaos during heated interruptions (up to 90s total per person + text fallback).
- **Attributed Evidence Exhibits**: Upload up to 3 chat screenshots or receipts with a 1-tap phone-owner tag so Gemini maps chat bubbles accurately without reading real names.
- **3-Stage Objective Pipeline**:
  1. **Neutralize & Ground**: Strips names (`Party A` / `Party B`), tone, and rhetoric into plain factual claims cross-checked against evidence.
  2. **Dispute-Adaptive 4-Axis Rubric + Swapped-Order Debiasing**: Runs rubric scoring **twice in parallel** (`[A, B]` and `[B, A]`), averages scores deterministically in Python, and exposes the **Fairness Audit** (`Order-Bias Delta`).
  3. **Warm Growth Synthesis**: Responds in the couple's language with valid points for both sides, a concrete compromise, a grow-together tip, and a small shared activity.
- **Live Balance Scale**: Tips gently between turns using `gemini-3.5-flash-lite`, then locks the official split with a fresh anonymized `gemini-4-hydrogen` ruling.
- **Privacy-First**: Zero database storage (`store=False` on Gemini Interactions) + client-side PNG Verdict Card export.

## Local Development

### 1. Set up environment variable
```bash
cp .env.example .env
# Edit .env and add your GEMINI_API_KEY
```

### 2. Run the FastAPI backend (Python 3.12)
```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 3. Run the Next.js frontend (Node 20+)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

## Deploy to Google Cloud Run (Single URL, No Local Docker Needed)

```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID

# Store your Gemini API key securely in Secret Manager (once)
printf "%s" "YOUR_GEMINI_API_KEY" | gcloud secrets create gemini-api-key --data-file=-

# Build in Cloud Build & deploy to Cloud Run
chmod +x deploy.sh
./deploy.sh
```

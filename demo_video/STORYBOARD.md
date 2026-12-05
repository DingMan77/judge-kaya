# Judge Kaya — 3-Minute Hackathon Submission Video Storyboard (180s)

## Cast & Ready Assets
- **Maya (Partner A)**: `backend/app/static/avatar_maya.png` · Voice: `Kore` (Gemini 3.8 Flash TTS)
- **Leo (Partner B)**: `backend/app/static/avatar_leo.png` · Voice: `Puck` (Gemini 3.8 Flash TTS)
- **Judge Kaya (Neutral Mediator)**: `demo_video/avatar_kaya_judge.png` · Warm, witty narrator
- **Generated Spoken WAV Clips**:
  - `backend/app/static/demo_step1_maya.wav` (9s)
  - `backend/app/static/demo_step2_leo.wav` (8s)
  - `backend/app/static/demo_step3_maya.wav` (8s)

---

## Act 1 — Background & Problem (0:00 – 0:40)

### 0:00 – 0:18 | The Relatable Hook
- **Visual**: Judge Kaya Memphis Hero screen (`Settle debates actually fairly`) + Maya & Leo avatars facing off with speech bubbles (*"22°C vs 26°C Aircon"*, *"Where for dinner?"*, *"Who forgot to book?"*).
- **Narrator**:
  > "Every couple, roommate, and friend group knows how fast tiny everyday arguments escalate—whether it's the aircon temperature, dinner plans, or who forgot to make a reservation. They don't blow up because the stakes are high; they blow up because both people are too emotionally involved to judge fairly, and usually whoever talks louder or sounds calmer wins."

### 0:18 – 0:40 | Why a Basic Chatbot Fails as a Judge
- **Visual**: Quick 3-point Memphis graphic slide illustrating the 3 LLM-as-a-judge traps:
  1. **Eloquence & Verbosity Bias** — LLMs reward longer, smoother phrasing over facts.
  2. **Speaking-Order Bias** — Who speaks first or last skews the ruling.
  3. **Interruption Chaos** — Single-mic audio confuses who said what during a heated debate.
- **Narrator**:
  > "Asking a normal chatbot to judge an argument doesn't actually work. Standard LLMs get swayed by eloquence, length, gender/name cues, and even who spoke first—and if two people interrupt each other on one mic, speaker diarization falls apart. So we built **Judge Kaya**."

---

## Act 2 — How We Designed Judge Kaya (0:40 – 1:25)

### 0:40 – 1:02 | Product & Interaction Design
- **Visual**: Scroll smoothly across the 3 Memphis feature cards + highlight the **Pass-the-Phone Two-Button Debate Clock** and **1-Tap Phone-Owner Evidence Attribution**.
- **Narrator**:
  > "First, we designed a single-device **Pass-the-Phone Two-Button Debate Clock**. Each partner gets their own Tap-to-Speak button with a 90-second chess-clock budget, a live mic volume equalizer, and instant verbatim transcription via **Gemini 3.5 Transcribe**—eliminating interruption confusion completely. Either partner can also upload up to three chat screenshots or receipts with a one-tap phone-owner tag so Gemini maps left and right chat bubbles accurately without ever reading real names."

### 1:02 – 1:25 | Objective Scoring & Fairness Architecture (Gemini 4 + Cloud Run)
- **Visual**: Clean animated architecture diagram of the **3-Stage Fairness Pipeline**:
  - **Stage 1 (Neutralize & Ground)**: Strip names (`Party A`/`Party B`) & rhetoric into plain factual claims cross-checked against evidence.
  - **Stage 2 (Dispute-Adaptive 4-Axis Rubric + Dual-Order Debiasing)**: Classify dispute (`factual` / `preference` / `mixed`), run **Pass 1 `[A, B]`** and **Pass 2 `[B, A]`** in parallel on **Gemini 4** (`gemini-4-hydrogen`), compute the final split **deterministically in Python** (with an automatic `>15%` divergence safeguard).
  - **Stage 3 (Warm Growth Synthesis)**: Respond in the couple's language (English, Singlish, Mandarin, Malay) with valid points, a fair compromise, a grow-together tip, and a small shared activity.
- **Narrator**:
  > "Under the hood on **Google Cloud Run**, Judge Kaya runs a privacy-first, zero-database 3-stage pipeline with `store=False`. Stage 1 neutralizes names and tone into factual claims. Stage 2 scores both sides on a dispute-adaptive 4-axis objective rubric—Evidence, Prior Commitment, Practicality, and Constructiveness—**twice in parallel with the speaking order swapped**, then computes the split mathematically in Python. Now let's watch it live!"

---

## Act 3 — Live Demo: Maya vs. Leo Showdown (1:25 – 2:35)

### 1:25 – 1:42 | Step 1: Maya States Her Case
- **Visual**: Click **`🎬 Play Avatar Showdown`** → **`▶ Step 1: Maya Speaks`**. Maya's coral card glows while her real **Gemini 3.8 TTS** audio plays aloud. Her transcript + playable audio appear right inside her card; the **Live Balance Scale** tilts toward Maya and **🧠 Kaya's Live Thinking** explains why.
- **Maya (`demo_step1_maya.wav`)**: *"Okay Judge Kaya, hear me out! We waited forty-five minutes in the rain outside the ramen shop because Leo forgot to book our table! I literally texted him on Wednesday night to lock it in!"*

### 1:42 – 1:58 | Step 2: Leo Fires Back
- **Visual**: Click **`▶ Step 2: Leo Fires Back`**. Leo's teal card glows as his **Gemini 3.8 TTS** audio plays aloud. His transcript appears under Leo, the **Balance Scale** swings back toward even, and **🧠 Kaya's Live Thinking** logs the exact shift.
- **Leo (`demo_step2_leo.wav`)**: *"Whoa, hold on! You asked if we wanted ramen on Friday, and I said sounds good! Nobody actually said I was the one making the reservation, and you were the one who picked the restaurant!"*

### 1:58 – 2:15 | Step 3: Plot Twist — WhatsApp Receipt Drops!
- **Visual**: Click **`▶ Step 3: Drop Receipt!`**. Maya's triumphant audio plays, the WhatsApp screenshot drops into Evidence (tagged `Maya's phone`), click **🔍 Zoom** for 3 seconds so judges read Leo's message (*"I'll book 7:30pm lah, don't worry"*), and watch the **Balance Scale** swing dramatically!
- **Maya (`demo_step3_maya.wav`)**: *"Oh really? Exhibit A, Your Honor! Look at our WhatsApp chat from Wednesday at 8:14 PM. You literally wrote, I'll book 7:30 PM lah, don't worry!"*

### 2:15 – 2:35 | Step 4: Bang the Gavel — Official Objective Verdict
- **Visual**: Click **`🔨 Step 4: Bang Gavel`**. Show the 3-step deliberation, then reveal the **Official Split**, **4-Axis Objective Scorecard**, **Both Sides Heard**, **Fair Compromise**, **Grow Together Tip**, and **Small Activity Together**.
- **Narrator**:
  > "Judge Kaya delivers an objective split backed by the 4-axis scorecard—acknowledging both Maya's verified receipt and Leo's valid points, then turning the tension into a concrete compromise, a habit tip to grow together, and a fun activity right now."

---

## Act 4 — Fairness Proof & Cloud Run Outro (2:35 – 3:00)

### 2:35 – 2:50 | Fairness & Debiasing X-Ray
- **Visual**: Click **`🛡️ Verified Fair · Inspect X-Ray`**. Show:
  - Names hidden (`Party A / Party B`)
  - `Pass 1 (Party A → Party B)` vs. `Pass 2 (Party B → Party A)`
  - `Order-Bias Delta` (`±X%`) & consistency badge
- **Narrator**:
  > "And because trust matters, anyone can open the Fairness X-Ray to inspect both swapped-order passes and verify the Order-Bias Delta—proving the verdict wasn't swayed by who spoke first."

### 2:50 – 3:00 | Outro & Call to Action
- **Visual**: Judge Kaya mascot (`avatar_kaya_judge.png`) + Maya & Leo smiling together + **"Judge Kaya · Powered by Gemini 4 & Google Cloud Run"**.
- **Narrator**:
  > "Judge Kaya: objective scoring, transparent fairness, and warmer relationships—deployed serverless on Google Cloud Run with Gemini 4. Thanks for watching!"

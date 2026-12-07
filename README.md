# 🧭 Finora — A Smarter Era of Money Management

**Every Expense, Under Control.**

An AI-powered personal expense tracker, receipt scanner, and group trip bill-splitter built with **React**, **Django REST Framework**, **OpenCV + RapidOCR**, **Groq LPUs**, **Google Gemini**, and **MySQL  ** — all in one platform.

Capture paper receipts with your camera or upload an image, extract structured expense data with OCR cross-checking, track category budgets, manage user profiles, and split trip bills fairly across groups.

📖 **Full Technical Documentation & Tech Stack Rationale:** [PROJECT_DOCUMENTATION.txt](PROJECT_DOCUMENTATION.txt)

---

## ✨ Features

### 📸 Receipt Scanner & Camera Capture
- Capture bills live using your device camera (`Take Photo`), drag-and-drop receipt images, or log entries manually
- Automatic client-side image compression for large mobile photos before upload
- **OpenCV** preprocessing pipeline: bicubic upscaling, grayscale conversion, bilateral denoising, CLAHE shadow normalization, and unsharp-mask sharpening
- **RapidOCR** text extraction with horizontal row grouping to preserve receipt column alignment

### 🧠 AI Classifier & OCR Cross-Check
- 3-tier extraction pipeline validated with **Pydantic**:
  1. **Primary:** Groq API (`openai/gpt-oss-120b` with fallback models)
  2. **Backup:** Google Gemini Flash (`google-genai` SDK)
  3. **Safety Net:** Offline Smart Heuristic parser (works without internet)
- Cross-checks LLM-extracted totals against OCR candidate numbers to prevent hallucinations
- Interactive **Review Extracted Receipt** modal to inspect raw OCR text and edit fields before saving

### ✈️ Trip Planning & Equal Bill Splits
- Create trip or group spaces (e.g., road trips, dinners, shared stays)
- Manually add members individually or in bulk (comma-separated) plus 1-click "Add Me" from your active profile
- Add trip bills manually or by scanning a receipt image
- Split bills **equally** (with exact cent/paise rounding) or by **custom amounts** across selected members
- Live **Member Balances** (`Paid`, `Share`, `Net`) and minimum-transfer **Suggested Settlements** with 1-click settle-up

### 👤 Profiles, Budgets & Reliability
- Create, edit, and switch personal profiles with name, email, UPI/payment handle, default currency (`₹`, `$`, `€`, `£`), monthly budget goal, and avatar color
- Interactive Recharts category donut breakdown, editable monthly category limits, search/filter ledger, and one-click CSV export (`finora-expenses.csv`)
- Built-in **Cookie Preferences** banner & footer manager (Essential, Preferences, Diagnostics)
- Multi-user ready: SQLite WAL mode (`busy_timeout=30s`), atomic DB transactions, bounded OCR concurrency, 15s LLM timeouts, Waitress 16-thread production serving, and configured CORS

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, Vite 6, Tailwind CSS 3, Recharts, Lucide Icons |
| **Backend** | Python 3.13, Django 5.2, Django REST Framework, Waitress / Gunicorn, WhiteNoise |
| **Image & OCR** | OpenCV (`opencv-python-headless`), NumPy, RapidOCR (`rapidocr-onnxruntime`) |
| **Database** | Django ORM — MySQL (`PyMySQL`), SQLite (WAL mode), or PostgreSQL (`psycopg2`) |
| **AI / LLM** | Groq (`openai/gpt-oss-120b`), Google Gemini (`google-genai`), Pydantic |
| **CORS & Privacy** | `django-cors-headers`, Custom Cookie Consent Manager |

---

## 🚀 Quick Start

```bash
# 1. Backend setup
cd backend
pip install -r requirements.txt
cp .env.example .env    # Add GROQ_API_KEY and/or GEMINI_API_KEY
python manage.py migrate

# 2. Frontend setup & production build
cd ../frontend
npm install
cd ..
npm run build

# 3. Run production server (http://localhost:5001)
npm start
```

For development hot-reload, run `npm run dev:backend` (`:5001`) and `npm run dev:frontend` (`:5173`) in two terminals.

---

## 👤 Author

**Deepak Dayanandan**  
GitHub: [@DeepakDayanandan1](https://github.com/DeepakDayanandan1)

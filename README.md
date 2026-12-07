# Finora — A Smarter Era of Money Management

> **Every Expense, Under Control.**

**Finora** is a full-stack personal expense tracker, receipt scanner, and group trip bill-splitter built with **React 18**, **Django 5 + Django REST Framework**, **OpenCV + RapidOCR**, **Groq LPUs**, **Google Gemini Flash**, and **SQLite (WAL) / PostgreSQL**.

---

## Key Features

- **Classic, Refined Interface**: Warm ivory (`#FAF8F4`), deep midnight ink (`#182230`), and antique gold (`#B5893D`) palette with `Playfair Display`, `DM Sans`, and `JetBrains Mono` (`tabular-nums`).
- **Receipt Capture & Upload**: Snap live photos via device camera (`Take Photo`), drag-and-drop images, or add expenses manually. Client-side compression keeps concurrent uploads fast.
- **OpenCV + RapidOCR Pipeline**: `backend/receipts/services/ocr.py` upscales low-res photos, applies grayscale, bilateral denoising, CLAHE shadow normalization, and unsharp-mask sharpening before extracting aligned receipt text.
- **3-Tier AI Extraction & Cross-Check**: `backend/receipts/services/classifier.py` uses **Groq (`openai/gpt-oss-120b`)** as primary, **Gemini Flash** as backup, and a **Smart Heuristic Engine** offline fallback, validating totals against OCR numbers before saving.
- **User Profiles**: Create, edit, and switch personal profiles (name, email, UPI/payment handle, default currency, monthly budget goal, avatar color).
- **Trip Groups & Equal / Custom Bill Splitting**:
  - Create trip groups (e.g., *Goa Weekend*, *Team Dinner*).
  - Manually add any number of members (single or comma-separated bulk entry, or 1-click from your profile).
  - Add trip bills manually or by scanning a receipt, and split **equally** (with exact cent/paise rounding) or by **custom amounts**.
  - View live member balances (`Paid`, `Share`, `Net`) and minimum-transfer **Suggested Settlements** with 1-click **Settle**.
- **Built for 5+ Concurrent Users**: SQLite WAL mode (`busy_timeout=30s`), atomic DB transactions, bounded OCR semaphore, strict 15s LLM timeouts, and Waitress 16-thread production serving prevent hangs, locks, or crashes.
- **Privacy & Cookie Consent**: Built-in Cookie Preferences banner & footer settings respecting Essential, Preferences, and Diagnostics consent.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, Recharts, Lucide Icons |
| **Backend API** | Python 3, Django 5, Django REST Framework, `django-cors-headers` |
| **Image Preprocessing** | OpenCV (`opencv-python-headless`) + NumPy |
| **OCR Engine** | RapidOCR (`rapidocr-onnxruntime`) |
| **AI / LLM** | Groq SDK (`groq`), Google GenAI SDK (`google-genai`), Pydantic |
| **Database** | Django ORM — SQLite (WAL mode) or PostgreSQL via `DATABASE_URL` |
| **Production Serving** | WhiteNoise + Waitress (Windows, 16 threads) / Gunicorn (Linux) |

---

## Project Structure

```text
Smart Expense Classifier/
├── backend/
│   ├── config/
│   │   ├── settings.py          # Django settings, SQLite WAL / Postgres, CORS, WhiteNoise
│   │   ├── urls.py              # API, media (/uploads, /samples), and SPA routes
│   │   ├── wsgi.py / asgi.py
│   ├── receipts/
│   │   ├── services/
│   │   │   ├── ocr.py           # Thread-safe OpenCV + RapidOCR (bounded concurrency)
│   │   │   └── classifier.py    # Groq -> Gemini -> Heuristic + Pydantic cross-check
│   │   ├── models.py            # UserProfile, Expense, Budget, TripGroup, GroupMember, GroupExpense, ExpenseSplit
│   │   ├── serializers.py       # DRF validation
│   │   ├── views.py             # Receipts, Budgets, Profiles, Trip Groups & Settlements
│   │   ├── urls.py
│   │   └── admin.py
│   ├── samples/                 # Built-in sample receipt
│   ├── uploads/                 # Stored receipt images (gitignored)
│   ├── .env.example             # Environment variable template
│   ├── manage.py
│   ├── run_prod.py              # Waitress multi-threaded production server
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── CategoryChart.jsx
│   │   │   ├── CookieConsent.jsx
│   │   │   ├── ErrorBoundary.jsx
│   │   │   ├── ExpenseTable.jsx
│   │   │   ├── Footer.jsx
│   │   │   ├── Header.jsx
│   │   │   ├── ProfileModal.jsx
│   │   │   ├── TripGroups.jsx
│   │   │   └── UploadReceipt.jsx
│   │   ├── pages/Dashboard.jsx
│   │   ├── api.js
│   │   └── App.jsx
│   ├── vite.config.js
│   └── package.json
├── package.json
└── README.md
```

---

## How to Run

### Option 1: Production Mode (Single Server)

```bash
# 1. Install backend dependencies & migrate
cd backend
pip install -r requirements.txt
python manage.py migrate

# 2. Install frontend dependencies, build bundle, & collect static files
cd ../frontend
npm install
cd ..
npm run build

# 3. Start production server (http://localhost:5001)
npm start
```

### Option 2: Development Mode (Hot Reload)

Run two terminals from the project root:

```bash
# Terminal 1 — Django API (http://localhost:5001)
cd backend
python manage.py runserver 5001
```

```bash
# Terminal 2 — React + Vite Frontend (http://localhost:5173)
cd frontend
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api`, `/uploads`, and `/samples` to `http://127.0.0.1:5001`, and `django-cors-headers` handles cross-origin requests.

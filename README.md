# Smart Expense Classifier + Receipt Scanner

> **Photo in, structured expense out. No manual typing.**

A full-stack AI expense tracking and receipt digitization web application built with **React**, **Django 5 + Django REST Framework**, **OpenCV + RapidOCR**, **Groq LPUs**, **Google Gemini Flash**, and **PostgreSQL / SQLite**. Capture a receipt with your camera or upload an image, inspect AI-extracted line items in a review modal, verify totals against OCR candidate numbers, and track category spending and monthly budgets on a responsive dashboard.

---

## Core Workflow

1. **Capture or Upload**: Snap a live bill photo from your camera (`Take Photo`), drag-and-drop an image, or enter an expense manually.
2. **OpenCV Preprocessing**: `backend/receipts/services/ocr.py` upscales low-resolution images, applies grayscale conversion, bilateral denoising, CLAHE shadow/contrast normalization, and unsharp-mask sharpening.
3. **OCR Text Extraction**: `RapidOCR` extracts text lines while preserving tabular row alignment and pulls candidate monetary numbers.
4. **3-Tier LLM Classification & Validation**: `backend/receipts/services/classifier.py` validates structured JSON (`merchant`, `date`, `total`, `tax`, `category`, `notes`) with Pydantic:
   - **Primary**: Groq API (`openai/gpt-oss-120b` with fallback models)
   - **Backup**: Google Gemini (`google-genai` SDK)
   - **Offline Fallback**: Built-in Smart Heuristic parser
5. **Cross-Check & Review Screen**: Extracted totals are verified against OCR candidate numbers and presented in an editable review modal before saving to the database.
6. **Dashboard, Budgets & Export**: Filterable transaction history, Recharts category breakdown, editable monthly category budgets, CSV export, and GDPR-friendly Cookie Consent preferences.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, Recharts, Lucide Icons, Canvas Confetti |
| **Backend API** | Python 3, Django 5, Django REST Framework, `django-cors-headers` |
| **Image Preprocessing** | OpenCV (`opencv-python-headless`) + NumPy |
| **OCR Engine** | RapidOCR (`rapidocr-onnxruntime`) |
| **AI / LLM** | Groq SDK (`groq`), Google GenAI SDK (`google-genai`), Pydantic |
| **Database** | Django ORM — Zero-config SQLite (`db.sqlite3`) or PostgreSQL via `DATABASE_URL` |
| **Production Serving** | WhiteNoise (React `dist` + static assets), Waitress (Windows) / Gunicorn (Linux) |

---

## Project Structure

```text
Smart Expense Classifier/
├── backend/
│   ├── config/
│   │   ├── settings.py          # Django settings, CORS, WhiteNoise, DB, security
│   │   ├── urls.py              # API, media (/uploads, /samples), and SPA routes
│   │   ├── wsgi.py / asgi.py
│   ├── receipts/
│   │   ├── services/
│   │   │   ├── ocr.py           # OpenCV preprocessing + RapidOCR + amount extraction
│   │   │   └── classifier.py    # Groq -> Gemini -> Heuristic + Pydantic cross-check
│   │   ├── models.py            # Expense & Budget ORM models
│   │   ├── serializers.py       # DRF input/output validation
│   │   ├── views.py             # Scan, Confirm, Expenses, Budgets, CSV Export, Health
│   │   ├── urls.py
│   │   └── admin.py
│   ├── samples/                 # Built-in sample receipt for quick testing
│   ├── uploads/                 # Stored receipt images (gitignored)
│   ├── .env.example             # Environment variable template
│   ├── manage.py
│   ├── run_prod.py              # Waitress production server entrypoint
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

## Local Development Setup

### 1. Backend (Django)

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
# Add your GROQ_API_KEY and/or GEMINI_API_KEY in backend/.env
python manage.py migrate
python manage.py runserver 5001
```

The Django API runs at `http://localhost:5001`.

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` (or the Vite URL printed in your terminal). Vite proxies `/api`, `/uploads`, and `/samples` to `http://127.0.0.1:5001`, and `django-cors-headers` is also configured if you connect directly via `VITE_API_URL`.

---

## Production Deployment

1. Build the React frontend and collect Django static files:
   ```bash
   cd frontend && npm run build
   cd ../backend && python manage.py collectstatic --noinput
   ```
2. Configure production environment variables in `backend/.env`:
   - `DJANGO_DEBUG=False`
   - `DJANGO_SECRET_KEY=<strong-random-secret>`
   - `DJANGO_ALLOWED_HOSTS=yourdomain.com,localhost,127.0.0.1`
   - `CORS_ALLOWED_ORIGINS=https://yourdomain.com`
   - `DATABASE_URL=postgresql://user:password@host:5432/dbname` *(optional; uses SQLite if omitted)*
3. Launch the production server:
   - **Windows**: `python run_prod.py` (Waitress WSGI)
   - **Linux / Docker**: `gunicorn config.wsgi:application --bind 0.0.0.0:5001 --workers 3`

Django + WhiteNoise serves both the `/api/...` endpoints and the production React bundle (`frontend/dist`) from a single origin.

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service, OCR, LLM, and database status |
| `POST` | `/api/receipts/scan` | Upload receipt or select sample -> OpenCV + OCR + LLM preview JSON |
| `POST` | `/api/receipts/confirm` | Save user-verified or manual expense to DB |
| `GET` | `/api/receipts/expenses` | List expenses (supports `category`, `search`, `limit`) + category totals |
| `PUT` | `/api/receipts/expenses/:id` | Update an existing expense |
| `DELETE` | `/api/receipts/expenses/:id` | Delete an expense |
| `GET` | `/api/receipts/budgets` | Fetch budgets enriched with current spend & alert flags |
| `PUT` | `/api/receipts/budgets/:category` | Update monthly budget ceiling & alert threshold |
| `GET` | `/api/receipts/export-csv` | Download all expenses as `smart-expense-report.csv` |

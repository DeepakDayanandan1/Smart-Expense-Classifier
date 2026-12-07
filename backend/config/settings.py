"""
Django settings for Smart Expense Classifier.
Supports local zero-config SQLite, optional PostgreSQL via DATABASE_URL,
strict/flexible CORS via django-cors-headers, OpenCV + RapidOCR, and WhiteNoise static/SPA serving.
"""
import os
from pathlib import Path
import certifi
from dotenv import load_dotenv
import dj_database_url
from corsheaders.defaults import default_headers, default_methods

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / '.env')

SECRET_KEY = os.getenv(
    'DJANGO_SECRET_KEY',
    'dev-only-insecure-key-replace-in-production-smart-expense-classifier'
)

DEBUG = os.getenv('DJANGO_DEBUG', 'True').lower() in ('1', 'true', 'yes')

raw_hosts = os.getenv('DJANGO_ALLOWED_HOSTS', 'localhost,127.0.0.1,[::1]')
ALLOWED_HOSTS = [h.strip() for h in raw_hosts.split(',') if h.strip()]
render_host = os.getenv('RENDER_EXTERNAL_HOSTNAME', '').strip()
if render_host and render_host not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(render_host)
if DEBUG and '*' not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.extend(['localhost', '127.0.0.1', '[::1]'])

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'whitenoise.runserver_nostatic',
    'django.contrib.staticfiles',
    'corsheaders',
    'rest_framework',
    'receipts',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',  # Must be first to fix all CORS preflight & error headers
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

FRONTEND_DIST_DIR = BASE_DIR.parent / 'frontend' / 'dist'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [FRONTEND_DIST_DIR] if FRONTEND_DIST_DIR.exists() else [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'
ASGI_APPLICATION = 'config.asgi.application'

# Database: Supports TiDB Cloud Starter (MySQL + TLS), MySQL, PostgreSQL, or SQLite fallback
DATABASE_URL = os.getenv('DATABASE_URL', '').strip()
MYSQL_DATABASE = os.getenv('MYSQL_DATABASE', '').strip()
MYSQL_SSL_ENV = os.getenv('MYSQL_SSL', '').strip().lower() in ('1', 'true', 'yes', 'verify_identity')


def _configure_mysql_options(opts: dict, host: str) -> dict:
    """Configure MySQL/TiDB options cleanly for PyMySQL (strips unsupported URL params)."""
    opts.setdefault('charset', 'utf8mb4')
    opts.setdefault('init_command', "SET sql_mode='STRICT_TRANS_TABLES'")
    opts.setdefault('connect_timeout', 10)

    # dj-database-url copies ?ssl-mode=... or ?sslmode=... into OPTIONS, which PyMySQL rejects
    raw_ssl_mode = (
        opts.pop('ssl-mode', None)
        or opts.pop('sslmode', None)
        or opts.pop('sslaccept', None)
        or ''
    )
    use_tidb_or_ssl = (
        'tidbcloud.com' in (host or '').lower()
        or MYSQL_SSL_ENV
        or str(raw_ssl_mode).upper() in ('VERIFY_IDENTITY', 'VERIFY_CA', 'REQUIRED', 'STRICT')
    )
    if use_tidb_or_ssl:
        opts.setdefault('ssl_ca', certifi.where())
        opts.setdefault('ssl_verify_cert', True)
        opts.setdefault('ssl_verify_identity', True)
    return opts


if DATABASE_URL:
    # Recycle persistent connections every 240s + health checks (prevents TiDB ~340s idle drops)
    db_cfg = dj_database_url.parse(DATABASE_URL, conn_max_age=240, conn_health_checks=True)
    engine = db_cfg.get('ENGINE', '')
    if 'mysql' in engine:
        ACTIVE_DATABASE_TYPE = 'mysql'
        db_cfg['OPTIONS'] = _configure_mysql_options(
            db_cfg.get('OPTIONS', {}),
            db_cfg.get('HOST', ''),
        )
    elif 'postgres' in engine:
        ACTIVE_DATABASE_TYPE = 'postgresql'
        if not DEBUG:
            db_cfg.setdefault('OPTIONS', {})
            db_cfg['OPTIONS'].setdefault('sslmode', 'require')
    else:
        ACTIVE_DATABASE_TYPE = 'sqlite'
    DATABASES = {'default': db_cfg}
elif MYSQL_DATABASE:
    mysql_host = os.getenv('MYSQL_HOST', '127.0.0.1').strip()
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.mysql',
            'NAME': MYSQL_DATABASE,
            'USER': os.getenv('MYSQL_USER', 'root'),
            'PASSWORD': os.getenv('MYSQL_PASSWORD', ''),
            'HOST': mysql_host,
            'PORT': os.getenv('MYSQL_PORT', '3306'),
            'CONN_MAX_AGE': 240,
            'CONN_HEALTH_CHECKS': True,
            'OPTIONS': _configure_mysql_options({}, mysql_host),
        }
    }
    ACTIVE_DATABASE_TYPE = 'mysql'
else:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
            'CONN_MAX_AGE': 60,
            'OPTIONS': {
                'timeout': 30,
            },
        }
    }
    ACTIVE_DATABASE_TYPE = 'sqlite'

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'Asia/Kolkata'
USE_I18N = True
USE_TZ = True

# Static files & React production bundle serving via WhiteNoise
STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
if (FRONTEND_DIST_DIR / 'assets').exists():
    STATICFILES_DIRS = [FRONTEND_DIST_DIR]
    WHITENOISE_ROOT = FRONTEND_DIST_DIR
else:
    STATICFILES_DIRS = []

STORAGES = {
    'default': {
        'BACKEND': 'django.core.files.storage.FileSystemStorage',
    },
    'staticfiles': {
        'BACKEND': 'whitenoise.storage.CompressedManifestStaticFilesStorage',
    },
}

# Uploaded receipts & sample receipts
MEDIA_URL = '/uploads/'
MEDIA_ROOT = BASE_DIR / 'uploads'
SAMPLES_DIR = BASE_DIR / 'samples'

# Upload safety limits (15MB max)
DATA_UPLOAD_MAX_MEMORY_SIZE = 16 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 16 * 1024 * 1024

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# ========================================================
# CORS & CSRF Configuration (Fixes cross-origin & preflight errors)
# ========================================================
DEFAULT_CORS_ORIGINS = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5174',
    'http://localhost:5001',
    'http://127.0.0.1:5001',
]
env_cors = os.getenv('CORS_ALLOWED_ORIGINS', '')
CORS_ALLOWED_ORIGINS = (
    [origin.strip().rstrip('/') for origin in env_cors.split(',') if origin.strip()]
    if env_cors.strip()
    else DEFAULT_CORS_ORIGINS
)

if DEBUG:
    CORS_ALLOWED_ORIGIN_REGEXES = [
        r'^https?://localhost(:\d+)?$',
        r'^https?://127\.0\.0\.1(:\d+)?$',
    ]
elif os.getenv('CORS_ALLOW_VERCEL_PREVIEWS', 'True').lower() in ('1', 'true', 'yes'):
    CORS_ALLOWED_ORIGIN_REGEXES = [
        r'^https://[a-zA-Z0-9-]+\.vercel\.app$',
    ]

CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_METHODS = list(default_methods)
CORS_ALLOW_HEADERS = list(default_headers) + [
    'x-csrftoken',
    'x-requested-with',
]
CORS_PREFLIGHT_MAX_AGE = 86400

CSRF_TRUSTED_ORIGINS = list(CORS_ALLOWED_ORIGINS)
if render_host:
    CSRF_TRUSTED_ORIGINS.append(f'https://{render_host}')

# ========================================================
# Django REST Framework Configuration
# ========================================================
REST_FRAMEWORK = {
    # Stateless REST endpoints (avoids CSRF errors on SPA multipart/JSON posts while keeping Django Admin protected)
    'DEFAULT_AUTHENTICATION_CLASSES': [],
    'DEFAULT_PERMISSION_CLASSES': ['rest_framework.permissions.AllowAny'],
    'DEFAULT_RENDERER_CLASSES': ['rest_framework.renderers.JSONRenderer'],
}

# ========================================================
# Cookie & Security Defaults
# ========================================================
X_FRAME_OPTIONS = 'SAMEORIGIN'
SECURE_CONTENT_TYPE_NOSNIFF = True
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'Lax'
CSRF_COOKIE_SAMESITE = 'Lax'

if not DEBUG and os.getenv('ENABLE_HTTPS_SECURITY', 'False').lower() in ('1', 'true', 'yes'):
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True

# AI API Keys
GROQ_API_KEY = os.getenv('GROQ_API_KEY', '').strip()
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', '').strip()

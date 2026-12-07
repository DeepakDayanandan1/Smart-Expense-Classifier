from django.apps import AppConfig
from django.db.backends.signals import connection_created
from django.db.models.signals import post_migrate


DEFAULT_BUDGETS = [
    ('Food', 12000.00, 80.0),
    ('Travel', 5000.00, 80.0),
    ('Utilities', 4000.00, 80.0),
    ('Shopping', 8000.00, 80.0),
    ('Entertainment', 3000.00, 80.0),
    ('Healthcare', 4000.00, 80.0),
    ('Other', 2500.00, 80.0),
]


def configure_sqlite_concurrency(sender, connection, **kwargs):
    """Enable SQLite WAL mode and busy timeout so 5+ concurrent users never hit database locks."""
    if connection.vendor == 'sqlite':
        cursor = connection.cursor()
        cursor.execute('PRAGMA journal_mode=WAL;')
        cursor.execute('PRAGMA synchronous=NORMAL;')
        cursor.execute('PRAGMA busy_timeout=30000;')
        cursor.execute('PRAGMA foreign_keys=ON;')
        cursor.execute('PRAGMA temp_store=MEMORY;')


def seed_default_budgets(sender, **kwargs):
    from .models import Budget
    for category, limit, threshold in DEFAULT_BUDGETS:
        Budget.objects.get_or_create(
            category=category,
            defaults={'monthly_limit': limit, 'alert_threshold': threshold},
        )


class ReceiptsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'receipts'

    def ready(self):
        connection_created.connect(configure_sqlite_concurrency)
        post_migrate.connect(seed_default_budgets, sender=self)

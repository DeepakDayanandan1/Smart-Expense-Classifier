from django.apps import AppConfig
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
        post_migrate.connect(seed_default_budgets, sender=self)

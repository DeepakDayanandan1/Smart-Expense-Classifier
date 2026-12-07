"""URL configuration for Smart Expense Classifier backend."""
from django.conf import settings
from django.contrib import admin
from django.http import FileResponse, Http404
from django.urls import include, path, re_path
from django.views.static import serve

from receipts.views import HealthCheckView


def serve_spa_index(request, resource=''):
    """Serve the built React SPA index.html for client-side routes in production."""
    index_path = settings.FRONTEND_DIST_DIR / 'index.html'
    if not index_path.exists():
        raise Http404(
            'Frontend build not found. Run `npm run build` in frontend/ or use the Vite dev server.'
        )
    return FileResponse(open(index_path, 'rb'), content_type='text/html; charset=utf-8')


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/health', HealthCheckView.as_view(), name='api-health'),
    path('api/health/', HealthCheckView.as_view(), name='api-health-slash'),
    path('api/receipts/', include('receipts.urls')),
    # Serve uploaded receipts & sample receipts reliably in both dev and production
    re_path(r'^uploads/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
    re_path(r'^samples/(?P<path>.*)$', serve, {'document_root': settings.SAMPLES_DIR}),
]

# Catch-all for React SPA (only non-API / non-static routes)
if (settings.FRONTEND_DIST_DIR / 'index.html').exists():
    urlpatterns += [
        re_path(r'^(?!api/|admin/|uploads/|samples/|static/|assets/).*$', serve_spa_index, name='spa-index'),
    ]

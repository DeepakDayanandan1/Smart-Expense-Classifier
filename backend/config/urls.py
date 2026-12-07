"""URL configuration for Finora backend."""
from django.conf import settings
from django.contrib import admin
from django.http import FileResponse, Http404, JsonResponse
from django.urls import include, path, re_path
from django.views.static import serve

from receipts.views import HealthCheckView


def api_root_status(request):
    """Return 200 OK on root when backend is deployed standalone (e.g., Render + Vercel)."""
    return JsonResponse({
        'service': 'Finora API',
        'status': 'ok',
        'health': '/api/health',
    })


def serve_spa_index(request, resource=''):
    """Serve the built React SPA index.html for single-origin deployments."""
    index_path = settings.FRONTEND_DIST_DIR / 'index.html'
    if not index_path.exists():
        raise Http404(
            'Frontend build not found. Run `npm run build` in frontend/ or host frontend separately on Vercel.'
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

if (settings.FRONTEND_DIST_DIR / 'index.html').exists():
    urlpatterns += [
        re_path(r'^(?!api/|admin/|uploads/|samples/|static/|assets/).*$', serve_spa_index, name='spa-index'),
    ]
else:
    urlpatterns += [
        path('', api_root_status, name='api-root'),
    ]

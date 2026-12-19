"""Each feature mounts its own urls under /api/. To add a feature: create the folder, list it in settings.FEATURES, add a line here."""
from django.urls import include, path

from config.api import HealthView

urlpatterns = [
    path('api/health', HealthView.as_view()),
    path('api/', include('features.registry.urls')),
    path('api/', include('features.routing.urls')),
    path('api/', include('features.learning.urls')),
    path('api/', include('features.matching.urls')),
    path('api/', include('features.conditions.urls')),
    path('api/', include('features.duty.urls')),
    path('api/', include('features.prealert.urls')),
    path('api/', include('features.simulation.urls')),
]

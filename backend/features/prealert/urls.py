from django.urls import path

from . import views

urlpatterns = [
    path('prealerts', views.PreAlertsView.as_view()),
    path('prealerts/<str:alert_id>/reply', views.ReplyView.as_view()),
    path('prealerts/<str:alert_id>/eta', views.EtaView.as_view()),
    path('prealerts/<str:alert_id>/cancel', views.CancelView.as_view()),
]

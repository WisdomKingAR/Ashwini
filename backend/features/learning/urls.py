from django.urls import path

from . import views

urlpatterns = [
    path('ledger', views.LedgerView.as_view()),
    path('ledger/reset', views.LedgerResetView.as_view()),
]

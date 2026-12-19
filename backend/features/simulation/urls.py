from django.urls import path

from . import views

urlpatterns = [path('simulation/summary', views.SummaryView.as_view())]

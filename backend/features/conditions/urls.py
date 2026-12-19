from django.urls import path

from . import views

urlpatterns = [path('conditions', views.ConditionsView.as_view())]

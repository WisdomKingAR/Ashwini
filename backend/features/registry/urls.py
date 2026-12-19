from django.urls import path

from . import views

urlpatterns = [path('hospitals', views.HospitalsView.as_view())]

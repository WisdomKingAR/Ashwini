from django.urls import path

from . import views

urlpatterns = [path('duty', views.DutyView.as_view())]

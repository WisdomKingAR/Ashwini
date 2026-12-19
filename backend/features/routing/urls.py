from django.urls import path

from . import views

urlpatterns = [path('origins', views.OriginsView.as_view())]

from rest_framework.response import Response
from rest_framework.views import APIView

from . import service


class HospitalsView(APIView):
    def get(self, request):
        # Rows and locations are real (tagged by evidence), so simulated is false here.
        return Response({'simulated': False, 'hospitals': service.hospitals()})

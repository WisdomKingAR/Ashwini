from rest_framework.response import Response
from rest_framework.views import APIView

from . import service


class OriginsView(APIView):
    def get(self, request):
        return Response({'origins': service.origins(), 'presets': service.presets()})

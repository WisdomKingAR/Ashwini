from rest_framework.response import Response
from rest_framework.views import APIView

from . import service


class ConditionsView(APIView):
    def get(self, request):
        return Response(service.current())

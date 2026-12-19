from rest_framework.response import Response
from rest_framework.views import APIView

from . import service


class LedgerView(APIView):
    def get(self, request):
        return Response({'simulated': True, 'params': service.params(), 'entries': service.entries()})


class LedgerResetView(APIView):
    def post(self, request):
        service.reset()
        return Response({'status': 'reset'})

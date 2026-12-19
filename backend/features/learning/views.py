from rest_framework.response import Response
from rest_framework.views import APIView

from . import service


class LedgerView(APIView):
    def get(self, request):
        return Response({'simulated': True, 'params': service.params(), 'entries': service.entries()})


class LedgerResetView(APIView):
    # Unauthenticated on purpose: a demo helper so a presenter can restart the story. Never expose in production.
    def post(self, request):
        service.reset()
        return Response({'status': 'reset'})

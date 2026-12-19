from rest_framework.response import Response
from rest_framework.views import APIView

from config.api import json_object

from . import service


class MatchView(APIView):
    def post(self, request):
        data = json_object(request, allowed=('condition', 'origin_id', 'from_hospital_id', 'period', 'flood'), required=('condition', 'period'))
        return Response(service.match(*service.validate(data)))

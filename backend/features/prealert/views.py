from rest_framework.response import Response
from rest_framework.views import APIView

from config.api import json_object

from . import service


class PreAlertsView(APIView):
    def post(self, request):
        # Unknown fields (name, phone, address, anything else) are rejected, never stored.
        data = json_object(request, allowed=service.ALLOWED_FIELDS, required=service.REQUIRED_FIELDS)
        return Response(service.create(data), status=201)

    def get(self, request):
        return Response({'prealerts': service.list_alerts(request.query_params.get('hospital'), request.query_params.get('status'))})


class EtaView(APIView):
    def post(self, request, alert_id):
        data = json_object(request, allowed=('eta_min',), required=('eta_min',))
        return Response(service.update_eta(alert_id, data['eta_min']))


class CancelView(APIView):
    def post(self, request, alert_id):
        json_object(request, allowed=(), required=())
        return Response(service.cancel(alert_id))


class ReplyView(APIView):
    def post(self, request, alert_id):
        data = json_object(request, allowed=('decision',), required=('decision',))
        return Response(service.reply(alert_id, data['decision']))

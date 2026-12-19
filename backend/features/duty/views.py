from rest_framework.response import Response
from rest_framework.views import APIView

from config.api import bad_request, json_object
from features.registry import service as registry

from . import service


class DutyView(APIView):
    def get(self, request):
        hospital_id = request.query_params.get('hospital_id')
        if not hospital_id or registry.get(hospital_id) is None:
            raise bad_request('Invalid duty request', {'hospital_id': 'unknown hospital id'})
        return Response({'statuses': service.statuses(hospital_id)})

    def post(self, request):
        data = json_object(request, allowed=('hospital_id', 'service', 'available'), required=('hospital_id', 'service', 'available'))
        fields = {}
        if not isinstance(data.get('hospital_id'), str) or registry.get(data['hospital_id']) is None:
            fields['hospital_id'] = 'unknown hospital id'
        if data.get('service') not in service.SERVICES:
            fields['service'] = 'must be one of ' + ', '.join(service.SERVICES)
        if not isinstance(data.get('available'), bool):
            fields['available'] = 'must be true or false'
        if fields:
            raise bad_request('Invalid duty request', fields)
        service.set_status(data['hospital_id'], data['service'], data['available'])
        return Response({'statuses': service.statuses(data['hospital_id'])})

"""Shared API plumbing: the contract error shape and the health view.

Error shape (contract): {"error": {"code": "bad_request|not_found|conflict|server", "message": "...", "fields": {...}}}
"""
import logging

from django.http import Http404
from rest_framework import exceptions
from rest_framework.response import Response
from rest_framework.views import APIView

log = logging.getLogger(__name__)


class ApiError(Exception):
    """Raise anywhere below a view; the exception handler turns it into the contract error."""

    def __init__(self, status, code, message, fields=None):
        super().__init__(message)
        self.status, self.code, self.message, self.fields = status, code, message, fields or {}


def bad_request(message, fields=None):
    return ApiError(400, 'bad_request', message, fields)


def not_found(message):
    return ApiError(404, 'not_found', message)


def conflict(message):
    return ApiError(409, 'conflict', message)


def _body(code, message, fields=None):
    return {'error': {'code': code, 'message': message, 'fields': fields or {}}}


def exception_handler(exc, context):
    if isinstance(exc, ApiError):
        return Response(_body(exc.code, exc.message, exc.fields), status=exc.status)
    if isinstance(exc, (Http404, exceptions.NotFound)):
        return Response(_body('not_found', 'Not found'), status=404)
    if isinstance(exc, exceptions.APIException):
        code = 'not_found' if exc.status_code == 404 else 'bad_request'
        return Response(_body(code, str(exc.detail)), status=exc.status_code)
    log.exception('Unhandled error in API view')
    return Response(_body('server', 'Something went wrong on the server'), status=500)


def json_object(request, allowed, required=()):
    """Return request.data as a dict, rejecting non objects, unknown fields and missing required fields."""
    data = request.data
    if not isinstance(data, dict):
        raise bad_request('Body must be a JSON object')
    unknown = sorted(set(data) - set(allowed))
    if unknown:
        raise bad_request('Unknown fields are not accepted', {k: 'not allowed' for k in unknown})
    missing = [k for k in required if data.get(k) in (None, '')]
    if missing:
        raise bad_request('Missing required fields', {k: 'required' for k in missing})
    return data


class HealthView(APIView):
    def get(self, request):
        return Response({'status': 'ok', 'version': '1', 'simulated_data': True})

"""Specialist on duty, as reported by the hospital desk (demo: there is no real roster feed in Mumbai).

A report older than EXPIRY is ignored, so a forgotten switch falls back to unknown instead of staying true.
"""
import datetime

from django.utils import timezone

from .models import DutyStatus

SERVICES = ('er', 'trauma', 'cath', 'neuro')
EXPIRY = datetime.timedelta(hours=2)


def _fresh():
    return DutyStatus.objects.filter(updated_at__gte=timezone.now() - EXPIRY)


def set_status(hospital_id, service, available):
    DutyStatus.objects.update_or_create(hospital_id=hospital_id, service=service, defaults={'available': available})


def statuses(hospital_id):
    now = timezone.now()
    return [{'service': s.service, 'available': s.available, 'minutes_old': int((now - s.updated_at).total_seconds() // 60)}
            for s in _fresh().filter(hospital_id=hospital_id).order_by('service')]


def by_hospital(service):
    """{hospital_id: 'on_duty' | 'off_duty'} for fresh reports only."""
    return {s.hospital_id: 'on_duty' if s.available else 'off_duty' for s in _fresh().filter(service=service)}


def reset():
    DutyStatus.objects.all().delete()

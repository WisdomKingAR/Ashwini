"""Pre-alerts: create, list, and reply. A reply feeds the learning ledger."""
import re

from django.db import IntegrityError, transaction
from django.utils import timezone

from config.api import bad_request, conflict, not_found
from features.learning import service as learning
from features.matching.service import CONDITIONS
from features.registry import service as registry
from features.routing import service as routing

from .models import PreAlert

ALLOWED_FIELDS = ('hospital_id', 'condition', 'age_band', 'eta_min', 'origin_id')
REQUIRED_FIELDS = ('hospital_id', 'condition', 'age_band', 'eta_min')
AGE_BAND = re.compile(r'^(\d{1,3}-\d{1,3}|\d{1,3}\+)$')   # like "50-64" or "65+"
PUBLIC_ID = re.compile(r'^pa_[0-9a-z]{1,20}$')
STATUSES = ('pending', 'accepted', 'declined')


def _iso(dt):
    return dt.isoformat().replace('+00:00', 'Z') if dt else None


def serialise(a, with_reply=True):
    out = {
        'id': a.public_id, 'status': a.status, 'hospital_id': a.hospital_id, 'condition': a.condition,
        'age_band': a.age_band, 'eta_min': a.eta_min, 'created_at': _iso(a.created_at), 'simulated': True,
    }
    if with_reply:
        out['reply'] = ({'decision': 'accept' if a.status == 'accepted' else 'decline', 'at': _iso(a.replied_at)}
                        if a.status != 'pending' else None)
        out['eta_updated_at'] = _iso(a.eta_updated_at)
    return out


ETA_PROBLEM = 'must be a whole number of minutes, 0 to 600'


def _valid_eta(eta):
    return isinstance(eta, int) and not isinstance(eta, bool) and 0 <= eta <= 600


def _find(public_id):
    a = PreAlert.objects.filter(public_id=public_id).first() if PUBLIC_ID.match(public_id) else None
    if a is None:
        raise not_found('Pre-alert not found')
    return a


def update_eta(public_id, eta):
    """New arrival time from the moving ambulance. A declined pre-alert is closed and takes no updates."""
    if not _valid_eta(eta):
        raise bad_request('Invalid arrival time', {'eta_min': ETA_PROBLEM})
    a = _find(public_id)
    if a.status == 'declined':
        raise conflict('This pre-alert was declined')
    a.eta_min = eta
    a.eta_updated_at = timezone.now()
    a.save(update_fields=['eta_min', 'eta_updated_at'])
    return serialise(a)


def create(data):
    fields = {}
    if registry.get(data['hospital_id']) is None:
        fields['hospital_id'] = 'unknown hospital id'
    if data['condition'] not in CONDITIONS:
        fields['condition'] = 'must be one of ' + ', '.join(CONDITIONS)
    if not isinstance(data['age_band'], str) or not AGE_BAND.match(data['age_band']):
        fields['age_band'] = 'expected a band like 50-64 or 65+'
    eta = data['eta_min']
    if not _valid_eta(eta):
        fields['eta_min'] = ETA_PROBLEM
    origin = data.get('origin_id')
    if origin is not None and (not isinstance(origin, str) or not routing.has_origin(origin)):
        fields['origin_id'] = 'unknown origin id'
    if fields:
        raise bad_request('Invalid pre-alert', fields)
    for _ in range(5):   # a public id collision (same second, same 3 random chars) is rare; retry with a fresh id
        try:
            with transaction.atomic():
                a = PreAlert.objects.create(hospital_id=data['hospital_id'], condition=data['condition'],
                                            age_band=data['age_band'], eta_min=eta, origin_id=origin)
            break
        except IntegrityError:
            continue
    else:
        raise RuntimeError('could not allocate a pre-alert id')
    return serialise(a, with_reply=False)


def list_alerts(hospital=None, status=None):
    if status is not None and status not in STATUSES:
        raise bad_request('Invalid status filter', {'status': 'must be one of ' + ', '.join(STATUSES)})
    qs = PreAlert.objects.order_by('-id')
    if hospital:
        qs = qs.filter(hospital_id=hospital)
    if status:
        qs = qs.filter(status=status)
    return [serialise(a) for a in qs]


@transaction.atomic
def reply(public_id, decision):
    if decision not in ('accept', 'decline'):
        raise bad_request('Invalid decision', {'decision': 'must be accept or decline'})
    a = _find(public_id)
    if a.status != 'pending':
        raise conflict('This pre-alert has already been answered')
    a.status = 'accepted' if decision == 'accept' else 'declined'
    a.replied_at = timezone.now()
    a.save()
    service = registry.SERVICE_FOR_CONDITION[a.condition]
    ledger = learning.record_reply(a.hospital_id, service, accepted=(decision == 'accept'))
    return {'prealert': serialise(a), 'ledger': ledger}

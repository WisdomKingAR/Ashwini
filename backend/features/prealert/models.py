import secrets
import string
import time

from django.db import models

_ALPHABET = string.digits + string.ascii_lowercase


def _base36(n):
    out = ''
    while n:
        n, r = divmod(n, 36)
        out = _ALPHABET[r] + out
    return out or '0'


def new_public_id():
    """Opaque id that stays unique across restarts and database resets: pa_ + base36 epoch seconds + 3 random chars."""
    return 'pa_' + _base36(int(time.time())) + ''.join(secrets.choice(_ALPHABET) for _ in range(3))


class PreAlert(models.Model):
    """A pre-alert sent ahead of an arriving ambulance. Deliberately has no name, phone, address or free text columns."""
    public_id = models.CharField(max_length=20, unique=True, default=new_public_id)
    hospital_id = models.CharField(max_length=40)
    condition = models.CharField(max_length=20)
    age_band = models.CharField(max_length=10)
    eta_min = models.PositiveIntegerField()
    origin_id = models.CharField(max_length=8, null=True, blank=True)
    status = models.CharField(max_length=10, default='pending')   # pending | accepted | declined | cancelled
    created_at = models.DateTimeField(auto_now_add=True)
    sent_to_many = models.BooleanField(default=False)   # other hospitals were alerted at the same moment
    replied_at = models.DateTimeField(null=True)
    eta_updated_at = models.DateTimeField(null=True)
    reason = models.CharField(max_length=20, null=True, blank=True)   # why not the best choice: a code, never text

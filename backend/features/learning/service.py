"""Learning: the reply ledger. Hospital replies to pre-alerts nudge the registry belief.

Rule (sim: learn_n0, learn_decay, and the S / Nn update in world()):
    belief = (N0 * prior + S) / (N0 + N)
    S = decayed sum of accepts, N = decayed count of replies.
    On every new reply anywhere, all S and N are multiplied by DECAY, then the new reply is added.
"""
from django.db import transaction
from django.db.models import F

from features.duty import service as duty
from features.prealert.models import PreAlert
from features.registry import service as registry

from .models import LedgerCell

N0 = 4.0        # strength of the registry prior (sim learn_n0)
DECAY = 0.998   # forgetting per reply (sim learn_decay)


def _belief_from(prior, s, n):
    return (N0 * prior + s) / (N0 + n)


def belief(hospital_id, service):
    cell = LedgerCell.objects.filter(hospital_id=hospital_id, service=service).first()
    prior = registry.prior(hospital_id, service)
    return _belief_from(prior, cell.s, cell.n) if cell else prior


def belief_map(service):
    """{hospital_id: (belief, learned)} for every hospital in one query, for matching."""
    cells = {c.hospital_id: c for c in LedgerCell.objects.filter(service=service)}
    out = {}
    for hid in registry.hospital_ids():
        prior = registry.prior(hid, service)
        c = cells.get(hid)
        learned = bool(c and (c.accepts + c.declines) > 0)
        out[hid] = (_belief_from(prior, c.s, c.n) if c else prior, learned)
    return out


@transaction.atomic
def record_reply(hospital_id, service, accepted):
    """Apply one reply. Returns the contract's ledger block (belief before and after for that cell)."""
    before = belief(hospital_id, service)
    LedgerCell.objects.update(s=F('s') * DECAY, n=F('n') * DECAY)   # fade everything first
    cell, _ = LedgerCell.objects.get_or_create(hospital_id=hospital_id, service=service)
    cell.s += 1.0 if accepted else 0.0
    cell.n += 1.0
    if accepted:
        cell.accepts += 1
    else:
        cell.declines += 1
    cell.save()
    after = _belief_from(registry.prior(hospital_id, service), cell.s, cell.n)
    return {
        'hospital_id': hospital_id, 'service': service,
        'belief_before': round(before, 3), 'belief_after': round(after, 3),
        'n': cell.accepts + cell.declines, 'accepts': cell.accepts, 'declines': cell.declines,
    }


def entries():
    out = []
    for c in LedgerCell.objects.order_by('hospital_id', 'service'):
        prior = registry.prior(c.hospital_id, c.service)
        out.append({
            'hospital_id': c.hospital_id, 'name': registry.name(c.hospital_id), 'service': c.service,
            'prior': round(prior, 3), 'belief': round(_belief_from(prior, c.s, c.n), 3),
            'accepts': c.accepts, 'declines': c.declines, 'n': c.accepts + c.declines,
        })
    return out


def params():
    return {'n0': int(N0), 'decay': DECAY}


def reset():
    """Start the demo again: forget learned beliefs and clear the pre-alert inbox."""
    LedgerCell.objects.all().delete()
    PreAlert.objects.all().delete()
    duty.reset()

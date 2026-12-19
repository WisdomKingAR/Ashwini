from django.db import models


class LedgerCell(models.Model):
    """One (hospital, service) cell of the reply ledger.

    s = decayed sum of accepts, n = decayed count of replies (both fade on every new reply anywhere).
    accepts / declines are plain raw counts for display.
    """
    hospital_id = models.CharField(max_length=40)
    service = models.CharField(max_length=10)
    s = models.FloatField(default=0.0)
    n = models.FloatField(default=0.0)
    accepts = models.PositiveIntegerField(default=0)
    declines = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['hospital_id', 'service'], name='uniq_ledger_cell')]

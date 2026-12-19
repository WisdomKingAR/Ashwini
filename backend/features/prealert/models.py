from django.db import models


class PreAlert(models.Model):
    """A pre-alert sent ahead of an arriving ambulance. Deliberately has no name, phone or address columns."""
    hospital_id = models.CharField(max_length=40)
    condition = models.CharField(max_length=20)
    age_band = models.CharField(max_length=10)
    eta_min = models.PositiveIntegerField()
    origin_id = models.CharField(max_length=8, null=True, blank=True)
    note = models.CharField(max_length=140, null=True, blank=True)
    status = models.CharField(max_length=10, default='pending')   # pending | accepted | declined
    created_at = models.DateTimeField(auto_now_add=True)
    replied_at = models.DateTimeField(null=True)

    @property
    def public_id(self):
        return 'pa_%06d' % self.pk

from django.db import models


class DutyStatus(models.Model):
    """What a hospital last said about having a specialist in. No names of people are stored."""
    hospital_id = models.CharField(max_length=40)
    service = models.CharField(max_length=10)      # er | trauma | cath | neuro
    available = models.BooleanField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['hospital_id', 'service'], name='duty_one_per_service')]

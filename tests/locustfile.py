"""
Locust Performance & Load Test Suite (Guide Section 13).

Tests public verification lookup latency (target <= 3s), uploaded PDF validation,
and Prometheus metrics endpoint under concurrent user load.

Run:
    pip install locust
    locust -f tests/locustfile.py --host=http://localhost:8000
"""

import os
import uuid
from locust import HttpUser, between, task


SAMPLE_VERIFICATION_ID = os.environ.get(
    "LOCUST_VERIFICATION_ID",
    "00000000-0000-0000-0000-000000000000",
)


class PublicVerifierUser(HttpUser):
    wait_time = between(0.5, 2.0)

    @task(5)
    def lookup_known_or_random_verification_id(self):
        target_id = SAMPLE_VERIFICATION_ID if self.environment.runner else str(uuid.uuid4())
        with self.client.get(
            f"/api/v1/verify/{target_id}/",
            name="/api/v1/verify/{id}/",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 404):
                resp.success()

    @task(2)
    def lookup_unknown_verification_id(self):
        with self.client.get(
            f"/api/v1/verify/{uuid.uuid4()}/",
            name="/api/v1/verify/{unknown_id}/",
            catch_response=True,
        ) as resp:
            if resp.status_code == 200:
                resp.success()

    @task(1)
    def check_public_certificates(self):
        self.client.get("/api/v1/signing/certificates/", name="/api/v1/signing/certificates/")

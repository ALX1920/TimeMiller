from django.test import TestCase
from django.urls import reverse

from .models import VisitCounter, VisitLog


class RegisterVisitTests(TestCase):
    def register(self, ip="203.0.113.10"):
        return self.client.post(reverse("visits:register_visit"), REMOTE_ADDR=ip)

    def test_first_visit_is_counted_with_empty_db(self):
        self.assertFalse(VisitCounter.objects.exists())

        response = self.register()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"visits": 1, "counted": True})
        self.assertEqual(VisitCounter.get_solo().total, 1)

    def test_same_ip_same_day_is_not_counted_twice(self):
        self.register()
        response = self.register()

        self.assertEqual(response.json(), {"visits": 1, "counted": False})
        self.assertEqual(VisitLog.objects.count(), 1)

    def test_different_ips_are_counted(self):
        self.register("203.0.113.10")
        response = self.register("203.0.113.11")

        self.assertEqual(response.json(), {"visits": 2, "counted": True})

    def test_ip_is_never_stored_in_plain_text(self):
        self.register("203.0.113.10")

        self.assertNotIn("203.0.113.10", VisitLog.objects.get().ip_hash)

    def test_get_is_not_allowed_on_register(self):
        response = self.client.get(reverse("visits:register_visit"))

        self.assertEqual(response.status_code, 405)


class GetVisitsTests(TestCase):
    def test_get_does_not_increment(self):
        first = self.client.get(reverse("visits:get_visits")).json()
        second = self.client.get(reverse("visits:get_visits")).json()

        self.assertEqual(first, {"visits": 0})
        self.assertEqual(second, {"visits": 0})

"""
Borra los registros de visitas (hashes de IP) más antiguos que N días.

Solo necesito el VisitLog para no contar dos veces a la misma persona el
mismo día; guardar esos hashes para siempre no aporta nada y es peor para
la privacidad. El total acumulado (VisitCounter) NO se modifica.

Uso:
    python manage.py purge_visit_logs            # conserva los últimos 90 días
    python manage.py purge_visit_logs --days 30
    python manage.py purge_visit_logs --dry-run  # solo muestra cuántos borraría
"""

from datetime import timedelta

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from visits.models import VisitLog


class Command(BaseCommand):
    help = "Borra registros de visitas (hashes de IP) más antiguos que N días."

    def add_arguments(self, parser):
        parser.add_argument(
            "--days",
            type=int,
            default=90,
            help="Días a conservar (por defecto 90, mínimo 1).",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Muestra cuántos registros se borrarían sin borrarlos.",
        )

    def handle(self, *args, days, dry_run, **options):
        if days < 1:
            raise CommandError("--days debe ser al menos 1 (los registros de hoy se necesitan).")

        cutoff = timezone.localdate() - timedelta(days=days)
        old_logs = VisitLog.objects.filter(date__lt=cutoff)

        if dry_run:
            self.stdout.write(f"Se borrarían {old_logs.count()} registros anteriores a {cutoff}.")
            return

        deleted, _ = old_logs.delete()
        self.stdout.write(
            self.style.SUCCESS(f"Borrados {deleted} registros anteriores a {cutoff}.")
        )

# NOTA MÍA: no tengo este backend desplegado todavía. Lo dejo aquí listo
# para el día que quiera mis propias estadísticas en vez del badge externo.

import hashlib
import hmac

from django.conf import settings
from django.db import DatabaseError, connection, transaction
from django.db.models import F
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from .models import VisitCounter, VisitLog


def _client_ip(request):
    """
    Obtengo la IP del visitante.

    Cada proxy agrega al final de X-Forwarded-For la IP que se conectó a él, así
    que solo son fiables las últimas TRUSTED_PROXY_COUNT entradas; las
    anteriores las puede inventar el visitante para inflar el contador.
    """
    proxies = settings.TRUSTED_PROXY_COUNT
    if proxies > 0:
        forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")
        if len(forwarded) >= proxies and (ip_address := forwarded[-proxies].strip()):
            return ip_address
    return request.META.get("REMOTE_ADDR", "")


def _visitor_hash(ip_address, day):
    """
    Anonimizo la IP: nunca la guardo en texto plano. Incluyo la fecha para que
    el hash cambie cada día y no se pueda seguir a nadie de un día a otro.
    """
    message = f"{day.isoformat()}:{ip_address}".encode()
    return hmac.new(settings.VISIT_SALT.encode(), message, hashlib.sha256).hexdigest()


@require_http_methods(["GET"])
def health(request):
    """Healthcheck para Docker/monitoreo: confirma que la app y la base de datos responden."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except DatabaseError:
        return JsonResponse({"status": "error"}, status=503)
    return JsonResponse({"status": "ok"})


@require_http_methods(["GET"])
def get_visits(request):
    """Consulto el total sin incrementar el contador."""
    return JsonResponse({"visits": VisitCounter.get_solo().total})


@csrf_exempt
@require_http_methods(["POST"])
def register_visit(request):
    """
    Registro una visita. La cuento como "persona única" solo una vez por
    día por IP (hasheada); si recarga la página el mismo día no incremento
    el total, pero igual devuelvo el total actual.
    """
    # localdate() respeta TIME_ZONE; date.today() usaría la hora del servidor (UTC en Docker).
    today = timezone.localdate()
    ip_hash = _visitor_hash(_client_ip(request), today)

    # Todo en una transacción: o se guardan el registro y el total, o ninguno.
    with transaction.atomic():
        counter = VisitCounter.get_solo()
        _, counted = VisitLog.objects.get_or_create(ip_hash=ip_hash, date=today)
        if counted:
            VisitCounter.objects.filter(pk=counter.pk).update(
                total=F("total") + 1, updated_at=timezone.now()
            )
            counter.refresh_from_db()

    return JsonResponse({"visits": counter.total, "counted": counted})

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Los estáticos se generan una sola vez en el build (no en cada arranque).
# collectstatic no usa los secretos reales ni la base de datos.
RUN DJANGO_SECRET_KEY=build-only VISIT_SALT=build-only python manage.py collectstatic --noinput

# Usuario sin privilegios: si alguien explotara la app, no sería root dentro
# del contenedor. /app/data (volumen de SQLite) le pertenece.
RUN useradd --system --uid 1000 --no-create-home app \
    && mkdir -p /app/data \
    && chown -R app:app /app/data
USER app

EXPOSE 8000

# El healthcheck consulta /api/visits/health/ desde dentro del contenedor
# (requiere "localhost" en DJANGO_ALLOWED_HOSTS, como en .env.example).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request, sys; sys.exit(0 if urllib.request.urlopen('http://localhost:8000/api/visits/health/', timeout=4).status == 200 else 1)"

CMD ["sh", "-c", "python manage.py migrate --noinput && exec gunicorn timemiller_backend.wsgi:application --bind 0.0.0.0:8000 --workers 2"]

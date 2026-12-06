# syntax=docker/dockerfile:1
#
# Imagen del backend Laravel del proyecto clínico (Proyecto de Aula 4.1, IS-803).
# Instrucciones completas: backend-api/contenedor/README.md
#
#   Construir:  docker build -t clinica-api:1.0 backend-api
#   Ejecutar:   docker run -d --name backend1 -p 8001:8000 --env-file backend.env \
#                 -e BACKEND_INSTANCE=backend1 clinica-api:1.0
#
# PUERTO
#   8000/tcp dentro del contenedor (php artisan serve). Cada instancia lo publica en
#   un puerto distinto del anfitrión: backend1 -> 8001, backend2 -> 8002.
#
# VARIABLES (no van dentro de la imagen; se pasan con --env-file y -e al arrancar)
#   Obligatorias: APP_KEY, DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME, DB_PASSWORD
#   Por instancia: BACKEND_INSTANCE (backend1, backend2), sale en la cabecera X-Backend-Instance
#   Opcionales:    APP_ENV, APP_DEBUG, APP_URL, LOG_CHANNEL, LOG_LEVEL, DB_SEARCH_PATH,
#                  DB_CONNECT_TIMEOUT, DB_STATEMENT_TIMEOUT, TRUSTED_PROXIES,
#                  FTP_HOST, FTP_PORT, FTP_USERNAME, FTP_PASSWORD (servidor de archivos)
#   Plantilla: backend-api/.env.docker.example
#
# Es una imagen para el laboratorio: "php artisan serve" es el servidor de desarrollo
# de Laravel. En producción iría PHP-FPM detrás de NGINX o FrankenPHP.

# ---------------------------------------------------------------------------
# 1. IMAGEN BASE: PHP 8.3 CLI oficial (Debian). Trae mbstring, openssl, dom,
#    fileinfo y tokenizer. Se agregan:
#      pdo_pgsql  conexión con PostgreSQL
#      ftp        league/flysystem-ftp, servidor de archivos
#      pcntl      Artisan atiende la señal SIGTERM de "docker stop" y se detiene limpio
# ---------------------------------------------------------------------------
FROM php:8.3-cli AS base

# Si un espejo de Debian no responde, apt reintenta en vez de quedarse esperando
# (en la primera construcción del grupo apt-get update se colgó por horas).
RUN printf 'Acquire::Retries "3";\nAcquire::http::Timeout "20";\n' > /etc/apt/apt.conf.d/80reintentos

RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq-dev \
    && docker-php-ext-install -j"$(nproc)" pdo_pgsql ftp pcntl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# ---------------------------------------------------------------------------
# 2. DEPENDENCIAS: Composer instala los paquetes de composer.lock sin los de
#    desarrollo. Composer y unzip se quedan en esta etapa, no en la imagen final.
# ---------------------------------------------------------------------------
FROM base AS dependencias

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
RUN apt-get update \
    && apt-get install -y --no-install-recommends unzip \
    && rm -rf /var/lib/apt/lists/*

# Primero solo composer.json y composer.lock: mientras no cambien, Docker reutiliza
# esta capa y no vuelve a descargar las dependencias en cada construcción.
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction

# Después el código. .dockerignore deja fuera .env, vendor, logs, pruebas y credenciales.
COPY . .
RUN composer dump-autoload --optimize --no-dev --no-interaction

# ---------------------------------------------------------------------------
# 3. IMAGEN FINAL: PHP, el código y vendor. Corre como www-data, no como root.
# ---------------------------------------------------------------------------
FROM base AS final

COPY --from=dependencias /app /app
RUN chown -R www-data:www-data storage bootstrap/cache
USER www-data

EXPOSE 8000

# Docker marca el contenedor como "healthy" cuando /api/health responde 200
# (proceso vivo y base de datos alcanzable).
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 \
    CMD php -r 'exit(@file_get_contents("http://127.0.0.1:8000/api/health") === false ? 1 : 0);'

# ---------------------------------------------------------------------------
# 4. COMANDO DE ARRANQUE
# ---------------------------------------------------------------------------
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000"]

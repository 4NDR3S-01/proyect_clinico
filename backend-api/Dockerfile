# syntax=docker/dockerfile:1
#
# Imagen de LABORATORIO del backend (práctica 4.1, IS-803).
# Usa "php artisan serve", que es el servidor de desarrollo de Laravel. En producción
# se usaría PHP-FPM detrás de NGINX (como el balanceador del proyecto) o un servidor
# como FrankenPHP/Octane, no este comando.
#
# Construir:  docker build -t is803-api:v1 .
# Ejecutar:   docker run -d --name backend1 -p 8001:8000 --env-file .env.docker \
#               -e BACKEND_INSTANCE=backend1 --add-host=host.docker.internal:host-gateway is803-api:v1

# ---------------------------------------------------------------------------
# Etapa 1 "base": PHP 8.3 CLI con las extensiones que pide el proyecto.
# La imagen oficial ya trae mbstring, openssl, dom, fileinfo, tokenizer, etc.
# Faltan pdo_pgsql (PostgreSQL) y ftp (league/flysystem-ftp, servidor de archivos).
# ---------------------------------------------------------------------------
FROM php:8.3-cli AS base

RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq-dev \
    && docker-php-ext-install pdo_pgsql ftp \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# ---------------------------------------------------------------------------
# Etapa 2 "dependencias": instala los paquetes de Composer sin los de desarrollo.
# Composer solo existe en esta etapa; la imagen final no lo lleva.
# ---------------------------------------------------------------------------
FROM base AS dependencias

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
RUN apt-get update \
    && apt-get install -y --no-install-recommends unzip \
    && rm -rf /var/lib/apt/lists/*

# Primero solo composer.json y composer.lock: mientras no cambien las dependencias,
# Docker reutiliza esta capa en caché y no vuelve a descargar todo en cada build.
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction

# Después el código. El .dockerignore deja fuera .env, vendor, logs, tests y credenciales.
COPY . .
RUN composer dump-autoload --optimize --no-dev --no-interaction

# ---------------------------------------------------------------------------
# Etapa 3 "final": la imagen que se ejecuta. Solo PHP, el código y vendor.
# ---------------------------------------------------------------------------
FROM base AS final

COPY --from=dependencias /app /app

# Laravel escribe en storage/ y bootstrap/cache/; el resto queda de solo lectura
# para el usuario www-data, que es con el que corre el proceso (no root).
RUN chown -R www-data:www-data storage bootstrap/cache
USER www-data

# Puerto interno del contenedor. Cada contenedor lo publica en un puerto
# distinto del anfitrión con -p (8001:8000, 8002:8000, ...).
EXPOSE 8000

# Las variables de entorno (APP_KEY, DB_*, BACKEND_INSTANCE...) NO están en la
# imagen: se pasan al arrancar con --env-file y -e.
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000"]

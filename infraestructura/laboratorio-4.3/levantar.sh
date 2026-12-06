#!/usr/bin/env bash
# Levanta los cinco nodos del entorno en contenedores (práctica 4.3).
#   red clinica_publica  172.30.10.0/24 : cliente, proxy
#   red clinica_interna  172.30.20.0/24 : proxy, backend, postgres, archivos  (--internal)
# Solo el proxy publica un puerto en el anfitrión (8080). La base de datos no publica ninguno.
set -euo pipefail
cd "$(dirname "$0")"

[ -f entorno.env ] || { echo "Falta entorno.env: copie entorno.env.example y complete las contraseñas." >&2; exit 1; }
set -a; . ./entorno.env; set +a
: "${POSTGRES_PASSWORD:?}" "${FTP_PASSWORD:?}"

# Variables del backend: se arman aquí para que las contraseñas no queden en el repositorio.
umask 077
grep -vE '^#|^$|^(DB_HOST|DB_PORT|DB_DATABASE|DB_USERNAME|DB_PASSWORD|FTP_HOST|APP_KEY)=' ../../backend-api/.env.docker.example > backend.env
cat >> backend.env <<VARS
APP_KEY=${APP_KEY:-base64:$(head -c32 /dev/urandom | base64)}
DB_HOST=postgres
DB_PORT=5432
DB_DATABASE=$POSTGRES_DB
DB_USERNAME=$POSTGRES_USER
DB_PASSWORD=$POSTGRES_PASSWORD
FTP_HOST=archivos
FTP_PORT=2121
FTP_USERNAME=$FTP_USERNAME
FTP_PASSWORD=$FTP_PASSWORD
FTP_ROOT=/
FTP_TIMEOUT=5
TRUSTED_PROXIES=172.30.20.10
BACKEND_INSTANCE=backend1
VARS
umask 022

docker network inspect clinica_publica >/dev/null 2>&1 || docker network create --subnet 172.30.10.0/24 clinica_publica
docker network inspect clinica_interna >/dev/null 2>&1 || docker network create --internal --subnet 172.30.20.0/24 clinica_interna

docker image inspect is803-api:v1 >/dev/null 2>&1 || docker build -t is803-api:v1 ../../backend-api
docker build -q -t is803-archivos:v1 archivos
docker build -q -t is803-cliente:v1 cliente

docker run -d --name postgres --hostname postgres --network clinica_interna --ip 172.30.20.40 \
  -e POSTGRES_DB -e POSTGRES_USER -e POSTGRES_PASSWORD \
  -v is803_pgdata:/var/lib/postgresql/data postgres:17-alpine

docker run -d --name archivos --hostname archivos --network clinica_interna --ip 172.30.20.50 \
  -e FTP_USERNAME -e FTP_PASSWORD is803-archivos:v1

until docker exec postgres pg_isready -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"; do sleep 1; done

docker run -d --name backend --hostname backend --network clinica_interna --ip 172.30.20.30 \
  --env-file backend.env is803-api:v1
docker exec backend php artisan migrate --force

docker create --name proxy --hostname proxy --network clinica_interna --ip 172.30.20.10 \
  -p 8080:80 -v "$PWD/nginx/proxy.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.27-alpine >/dev/null
docker network connect --ip 172.30.10.10 clinica_publica proxy
docker start proxy

docker run -d --name cliente --hostname cliente --network clinica_publica --ip 172.30.10.100 is803-cliente:v1
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Ports}}'

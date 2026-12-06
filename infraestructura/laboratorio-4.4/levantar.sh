#!/usr/bin/env bash
# Laboratorio de la práctica 4.4: dos instancias del backend detrás de NGINX.
#   red clinica_publica  172.30.10.0/24 : cliente, proxy
#   red clinica_interna  172.30.20.0/24 : proxy, backend1, backend2, postgres, archivos  (--internal)
# Solo el proxy publica un puerto en el anfitrión (8080).
set -euo pipefail
cd "$(dirname "$0")"

[ -f entorno.env ] || { echo "Falta entorno.env: copie entorno.env.example y complete las contraseñas." >&2; exit 1; }
set -a; . ./entorno.env; set +a
: "${POSTGRES_PASSWORD:?}" "${FTP_PASSWORD:?}"

# Variables comunes del backend; las contraseñas no quedan en el repositorio.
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
VARS
umask 022

docker network inspect clinica_publica >/dev/null 2>&1 || docker network create --subnet 172.30.10.0/24 clinica_publica
docker network inspect clinica_interna >/dev/null 2>&1 || docker network create --internal --subnet 172.30.20.0/24 clinica_interna

docker build -q -t is803-api:v2 ../../backend-api
docker build -q -t is803-archivos:v1 archivos
docker build -q -t is803-cliente:v1 cliente

docker run -d --name postgres --hostname postgres --network clinica_interna --ip 172.30.20.40 \
  -e POSTGRES_DB -e POSTGRES_USER -e POSTGRES_PASSWORD \
  -v is803_pgdata:/var/lib/postgresql/data postgres:17-alpine
docker run -d --name archivos --hostname archivos --network clinica_interna --ip 172.30.20.50 \
  -e FTP_USERNAME -e FTP_PASSWORD is803-archivos:v1
until docker exec postgres pg_isready -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"; do sleep 1; done

# Misma imagen, dos instancias: cambian el nombre, la IP, el puerto y BACKEND_INSTANCE.
for n in 1 2; do
  docker run -d --name backend$n --hostname backend$n --network clinica_interna --ip 172.30.20.3$n \
    --env-file backend.env -e BACKEND_INSTANCE=backend$n \
    is803-api:v2 php artisan serve --host=0.0.0.0 --port=800$n
done
docker exec backend1 php artisan migrate --force

docker create --name proxy --hostname proxy --network clinica_interna --ip 172.30.20.10 \
  -p 8080:80 -v "$PWD/nginx/balanceador.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.27-alpine >/dev/null
docker network connect --ip 172.30.10.10 clinica_publica proxy
docker start proxy

docker run -d --name cliente --hostname cliente --network clinica_publica --ip 172.30.10.100 is803-cliente:v1
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Command}}\t{{.Ports}}'

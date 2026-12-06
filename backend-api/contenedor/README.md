# Backend en contenedor: dos instancias (Proyecto de Aula 4.1)

Estos pasos construyen la imagen del backend desde el repositorio, levantan PostgreSQL y
dos instancias de la API con la misma imagen, y prueban el mismo endpoint en las dos.
Funcionan igual en Linux y en Windows (PowerShell) con Docker Desktop o Docker Engine.
Los comandos se ejecutan desde la raíz del repositorio.

| Contenedor | Imagen | Puerto interno | Puerto en el anfitrión |
|---|---|---|---|
| `postgres` | `postgres:17-alpine` | 5432 | no se publica |
| `backend1` | `clinica-api:1.0` | 8000 | 8001 |
| `backend2` | `clinica-api:1.0` | 8000 | 8002 |

Variables (detalle en el encabezado del `Dockerfile` y en `.env.docker.example`):

| Variable | Dónde | Para qué |
|---|---|---|
| `APP_KEY` | `backend.env` | Clave de Laravel; la misma en las dos instancias |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | `backend.env` | Conexión con PostgreSQL |
| `BACKEND_INSTANCE` | `-e` en cada `docker run` | Nombre de la instancia (cabecera `X-Backend-Instance`) |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | `postgres.env` | Crean la base y el usuario del contenedor de PostgreSQL |
| `DOCTORA_PASSWORD` | `seed.env` | Contraseña de la cuenta inicial que crea el seeder |

`backend.env`, `postgres.env` y `seed.env` están en `.gitignore`: nunca se suben.

## 1. Obtener el código y construir la imagen

```bash
git clone -b proyecto-aula-4.1-contenedores https://github.com/4NDR3S-01/proyect_clinico.git
cd proyect_clinico
docker build -t clinica-api:1.0 backend-api
```

También se puede construir sin clonar, directamente desde la rama en GitHub:

```bash
docker build -t clinica-api:1.0 "https://github.com/4NDR3S-01/proyect_clinico.git#proyecto-aula-4.1-contenedores:backend-api"
```

## 2. Archivos de variables

Linux:

```bash
cp backend-api/.env.docker.example backend-api/backend.env
sed -i "s|^APP_KEY=.*|APP_KEY=$(docker run --rm clinica-api:1.0 php artisan key:generate --show)|" backend-api/backend.env
```

PowerShell:

```powershell
Copy-Item backend-api\.env.docker.example backend-api\backend.env
$k = docker run --rm clinica-api:1.0 php artisan key:generate --show
(Get-Content backend-api\backend.env) -replace '^APP_KEY=.*', "APP_KEY=$k" | Set-Content backend-api\backend.env
```

Después, con un editor, completar `DB_PASSWORD` en `backend-api/backend.env` y crear:

```
# backend-api/postgres.env
POSTGRES_DB=proyect_clinico
POSTGRES_USER=clinica_app
POSTGRES_PASSWORD=la-misma-que-DB_PASSWORD

# backend-api/seed.env
DOCTORA_PASSWORD=una-contraseña-de-8-o-más
```

## 3. Red, base de datos y dos instancias

```bash
docker network create clinica
docker run -d --name postgres --network clinica --env-file backend-api/postgres.env postgres:17-alpine
docker exec postgres sh -c 'until pg_isready -q -h localhost; do sleep 1; done'

docker run -d --name backend1 --network clinica -p 8001:8000 --env-file backend-api/backend.env -e BACKEND_INSTANCE=backend1 clinica-api:1.0
docker run -d --name backend2 --network clinica -p 8002:8000 --env-file backend-api/backend.env -e BACKEND_INSTANCE=backend2 clinica-api:1.0

docker exec backend1 php artisan migrate --force
docker exec --env-file backend-api/seed.env backend1 php artisan db:seed --force
docker ps
```

Las migraciones y el seeder se ejecutan una sola vez porque las dos instancias comparten
la misma base de datos.

## 4. Probar el mismo endpoint en las dos instancias

```bash
curl -i http://localhost:8001/api/health
curl -i http://localhost:8002/api/health
```

Las dos responden `200` con `"estado":"ok"`; cambia la cabecera `X-Backend-Instance`
y el campo `instancia`. En PowerShell usar `curl.exe` en lugar de `curl`.

Para comprobar que comparten los datos, iniciar sesión en una instancia y usar el
token en la otra:

```bash
curl -s -X POST http://localhost:8001/api/auth/login -H "Accept: application/json" \
  -d username=doctora -d password=LA-CONTRASEÑA-DE-seed.env
curl -s http://localhost:8002/api/user -H "Accept: application/json" -H "Authorization: Bearer EL-TOKEN"
```

## 5. Detener y limpiar

```bash
docker rm -f backend1 backend2 postgres
docker network rm clinica
```

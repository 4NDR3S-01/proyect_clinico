#!/usr/bin/env bash
# Elimina los contenedores y las redes del laboratorio. Los datos de PostgreSQL
# quedan en el volumen is803_pgdata (borrarlo con: docker volume rm is803_pgdata).
docker rm -f cliente proxy backend archivos postgres 2>/dev/null
docker network rm clinica_publica clinica_interna 2>/dev/null
true

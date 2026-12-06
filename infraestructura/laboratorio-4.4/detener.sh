#!/usr/bin/env bash
# Elimina contenedores y redes del laboratorio. Los datos quedan en el volumen is803_pgdata.
docker rm -f cliente proxy backend1 backend2 archivos postgres 2>/dev/null
docker network rm clinica_publica clinica_interna 2>/dev/null
true

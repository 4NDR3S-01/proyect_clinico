#!/bin/sh
# Prueba desde el cliente: verifica las conexiones entre los cinco nodos entrando
# solo por el balanceador, y comprueba que los nodos internos no aceptan al cliente.
#
# Se ejecuta en un equipo que NO sea uno de los cinco nodos (un cliente de la red).
# Lee las direcciones de infraestructura/red.env; no usa ninguna credencial.
# Necesita curl y nc.
#
# Uso: infraestructura/pruebas/conexiones.sh [PETICIONES]
#      RED_ENV=/ruta/a/red.env infraestructura/pruebas/conexiones.sh 60
#
# PETICIONES (40 por defecto) debe superar el número de procesos de NGINX del
# balanceador: cada proceso lleva su propia cuenta y empieza por backend1.
set -u

DIR="$(cd "$(dirname "$0")/.." && pwd)"
RED="${RED_ENV:-$DIR/red.env}"
[ -f "$RED" ] || { echo "No existe $RED (copia red.tailscale.env.example a red.env)." >&2; exit 2; }
# shellcheck source=/dev/null
. "$RED"

TOTAL="${1:-40}"
URL="http://${SERVER_NAME}"
fallos=0

ok()   { printf '  [ OK ]  %s\n' "$1"; }
mal()  { printf '  [FALLA] %s\n' "$1"; fallos=$((fallos + 1)); }
abierto() { nc -z -w 3 "$1" "$2" >/dev/null 2>&1; }

echo "Cliente: $(hostname)   Entrada del sistema: $URL"
echo
echo "1. Balanceador (Laptop 1)"
if abierto "$BALANCEADOR_IP" 80; then ok "$BALANCEADOR_IP:80 acepta conexiones"; else mal "$BALANCEADOR_IP:80 no responde"; fi

echo "2. Web a través del proxy (Laptop 2)"
codigo="$(curl -s -o /tmp/conexiones_web.$$ -w '%{http_code}' --max-time 8 "$URL/")"
if [ "$codigo" = 200 ] && grep -q 'id="root"' /tmp/conexiones_web.$$; then ok "GET / -> 200, la página de la clínica llega desde $WEB_IP:$WEB_PORT"
else mal "GET / -> ${codigo:-000} (la web no responde por el proxy)"; fi
rm -f /tmp/conexiones_web.$$

echo "3. Backend, base de datos y archivos (Laptops 3, 4 y 5)"
salud="$(curl -s --max-time 8 "$URL/api/health")"
estado_de() { printf '%s' "$salud" | sed -n "s/.*\"$1\":{\"estado\":\"\([a-z_]*\)\".*/\1/p"; }
general="$(printf '%s' "$salud" | sed -n 's/^{"estado":"\([a-z]*\)".*/\1/p')"
bd="$(estado_de base_datos)"; ftp="$(estado_de archivos)"
if [ -n "$general" ]; then ok "GET /api/health responde: estado=$general"; else mal "GET /api/health no devuelve el estado (ninguna instancia responde)"; fi
if [ "$bd" = ok ]; then ok "backend -> PostgreSQL ($BD_IP:$BD_PORT): ok"; else mal "backend -> PostgreSQL ($BD_IP:$BD_PORT): ${bd:-sin dato}"; fi
if [ "$ftp" = ok ]; then ok "backend -> servidor de archivos ($ARCHIVOS_IP:$FTP_PORT): ok"; else mal "backend -> servidor de archivos ($ARCHIVOS_IP:$FTP_PORT): ${ftp:-sin dato}"; fi

echo "4. Balanceo entre las dos instancias ($TOTAL peticiones)"
n1=0; n2=0; otras=0; i=0
while [ "$i" -lt "$TOTAL" ]; do
    i=$((i + 1))
    inst="$(curl -s -o /dev/null -D - --max-time 8 "$URL/api/health" | tr -d '\r' | sed -n 's/^[Xx]-[Bb]ackend-[Ii]nstance: //p')"
    case "$inst" in backend1) n1=$((n1 + 1));; backend2) n2=$((n2 + 1));; *) otras=$((otras + 1));; esac
done
echo "          backend1: $n1   backend2: $n2   sin respuesta: $otras"
if [ "$n1" -gt 0 ] && [ "$n2" -gt 0 ]; then ok "las dos instancias atienden peticiones"; else mal "no responden las dos instancias"; fi

echo "5. Los nodos internos no aceptan al cliente directamente"
cerrado() {
    if abierto "$2" "$3"; then mal "$1 $2:$3 está ABIERTO para el cliente (revisar firewall)"
    else ok "$1 $2:$3 cerrado para el cliente"; fi
}
cerrado "Web       " "$WEB_IP" "$WEB_PORT"
cerrado "Backend 1 " "$BACKEND_IP" "$BACKEND1_PORT"
cerrado "Backend 2 " "$BACKEND_IP" "$BACKEND2_PORT"
cerrado "PostgreSQL" "$BD_IP" "$BD_PORT"
cerrado "FTP       " "$ARCHIVOS_IP" "$FTP_PORT"

echo
if [ "$fallos" -eq 0 ]; then echo "RESULTADO: TODAS LAS CONEXIONES CORRECTAS"; else echo "RESULTADO: $fallos comprobaciones con falla"; fi
exit "$fallos"

#!/bin/sh
# Crea el usuario del FTP con la contraseña que llega por variable de entorno.
set -e
: "${FTP_USERNAME:?falta FTP_USERNAME}" "${FTP_PASSWORD:?falta FTP_PASSWORD}"
id "$FTP_USERNAME" >/dev/null 2>&1 || adduser -D -h "/srv/ftp/$FTP_USERNAME" "$FTP_USERNAME"
echo "$FTP_USERNAME:$FTP_PASSWORD" | chpasswd >/dev/null
exec vsftpd /etc/vsftpd/vsftpd.conf

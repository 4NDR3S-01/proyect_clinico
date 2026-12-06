# Servidor de archivos FTP (vsftpd) para las evidencias clínicas.
FROM alpine:3.20
RUN apk add --no-cache vsftpd && mkdir -p /srv/ftp
COPY vsftpd.conf /etc/vsftpd/vsftpd.conf
COPY iniciar.sh /usr/local/bin/iniciar.sh
RUN chmod +x /usr/local/bin/iniciar.sh
EXPOSE 2121 21100-21110
CMD ["/usr/local/bin/iniciar.sh"]

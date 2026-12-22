#!/bin/sh
# Railway uses its private DNS resolver and sets the remote-client header at the edge.
set -eu
: "${NETRIX_API_HOST:?Set NETRIX_API_HOST to the private API service domain}"
export NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
. /docker-entrypoint.d/15-local-resolvers.envsh
: "${NGINX_LOCAL_RESOLVERS:?No platform DNS resolver is available}"

sed -e "s|resolver 127.0.0.11 valid=10s ipv6=off;|resolver ${NGINX_LOCAL_RESOLVERS} valid=10s ipv6=off;|" \
    -e "s|http://api:8000|http://${NETRIX_API_HOST}:8000|" \
    -e 's|$remote_addr|$http_x_real_ip|g' \
    /etc/nginx/conf.d/default.conf > /tmp/netrix.conf
mv /tmp/netrix.conf /etc/nginx/conf.d/default.conf
exec nginx -g 'daemon off;'

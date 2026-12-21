#!/bin/sh
set -eu
umask 077

if [ -e .env.public-demo ]; then
  echo '.env.public-demo already exists.'
  exit 0
fi

cat > .env.public-demo <<EOF
COMPOSE_PROFILES=
OBSERVENET_VERSION=netrix-demo
POSTGRES_PASSWORD=$(openssl rand -hex 32)
OBSERVENET_SECRET_KEY=$(openssl rand -hex 32)
OBSERVENET_BOOTSTRAP_AGENT_TOKEN=$(openssl rand -hex 32)
OBSERVENET_DEMO_MODE=true
OBSERVENET_PUBLIC_DEMO_MODE=true
OBSERVENET_BIND=127.0.0.1
OBSERVENET_PORT=8082
OBSERVENET_PUBLIC_URL=http://localhost:8082
OBSERVENET_ALLOWED_HOSTS=localhost,127.0.0.1
EOF

echo 'Created .env.public-demo with isolated demo settings.'

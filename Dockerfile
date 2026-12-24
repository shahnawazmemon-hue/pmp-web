# The console as static files behind nginx. One image for every environment: the sign-in settings
# come from environment variables at start-up (see deploy/nginx/15-pmp-config.envsh).

FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# Runs as an unprivileged user on port 8080. Mainline: nginx's security fixes land there first
# (stable is patched later), and the console needs nothing stable has that mainline lacks.
# Debian, not Alpine: no busybox (whose shell had fixes that took days to reach Alpine's stable branch).
FROM nginxinc/nginx-unprivileged:mainline
# Debian's security fixes without waiting for a new base image. ship.sh passes a new value each run,
# so this layer is never cached with old packages.
ARG OS_UPDATES=unset
USER 0
RUN echo "OS updates: ${OS_UPDATES}" \
 && apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get -y upgrade --no-install-recommends \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/*
ENV PMP_OIDC_AUTHORITY=http://localhost:8180/realms/pmp \
    PMP_OIDC_CLIENT_ID=pmp-web \
    PMP_API_BASE=""
COPY deploy/nginx/default.conf.template deploy/nginx/security-headers.inc.template /etc/nginx/templates/
COPY --chmod=755 deploy/nginx/15-pmp-config.envsh /docker-entrypoint.d/
COPY --from=build /app/dist /usr/share/nginx/html
USER 101
EXPOSE 8080
# No wget or curl in the Debian image: bash's /dev/tcp asks /healthz (Kubernetes has its own probes)
HEALTHCHECK --interval=30s --timeout=3s CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/8080 && printf 'GET /healthz HTTP/1.0\\r\\nHost: localhost\\r\\n\\r\\n' >&3 && head -1 <&3 | grep -q ' 200 '"]

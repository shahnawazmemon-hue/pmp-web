# The console as static files behind nginx. One image for every environment: the sign-in settings
# come from environment variables at start-up (see deploy/nginx/15-pmp-config.envsh).

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# Runs as an unprivileged user on port 8080. Mainline: nginx's security fixes land there first
# (stable is patched later), and the console needs nothing stable has that mainline lacks.
FROM nginxinc/nginx-unprivileged:mainline-alpine
# Alpine's security fixes (busybox, zlib, ...) without waiting for a new base image. CI passes the
# date, so this layer is rebuilt at least daily and never cached with old packages.
ARG OS_UPDATES=unset
USER 0
RUN echo "OS updates: ${OS_UPDATES}" && apk upgrade --no-cache
ENV PMP_OIDC_AUTHORITY=http://localhost:8180/realms/pmp \
    PMP_OIDC_CLIENT_ID=pmp-web \
    PMP_API_BASE=""
COPY deploy/nginx/default.conf.template deploy/nginx/security-headers.inc.template /etc/nginx/templates/
COPY --chmod=755 deploy/nginx/15-pmp-config.envsh /docker-entrypoint.d/
COPY --from=build /app/dist /usr/share/nginx/html
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

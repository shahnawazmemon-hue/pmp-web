#!/usr/bin/env bash
# Builds, tests and deploys pmp-web from this Mac: what .github/workflows/ci.yml does, for when
# GitHub Actions is not available (minutes used up, GitHub down).
#
#   deploy/ship.sh check     build and test the current branch (before merging a pull request)
#   deploy/ship.sh deploy    on main: build, test, publish the image, point the LAN cluster at it
#   deploy/ship.sh deploy --skip-tests    the same, trusting a check that just passed
#
# Needs Node (the version in .nvmrc), Docker (Colima or Docker Desktop) for the image, and the
# GitHub CLI signed in (`gh auth login`). The first deploy asks GitHub, in the browser, to let the CLI
# publish packages; no token is typed or shown.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
IMAGE="ghcr.io/shahnawazmemon-hue/pmp-web"
VALUES="deploy/helm/pmp-web/values-lan.yaml"
# Both, like CI: the ARM image builds natively here, the Intel one emulated (slower)
PLATFORMS="${PMP_PLATFORMS:-linux/amd64,linux/arm64}"
BUILDER=pmp-ship

say()  { printf '\n== %s\n' "$*"; }
fail() { printf '✗ %s\n' "$*" >&2; exit 1; }

need() {
  command -v "$1" >/dev/null || fail "$1 is missing: $2"
}

docker_ready() {
  need docker "brew install colima docker docker-buildx && colima start --cpu 4 --memory 8"
  docker info >/dev/null 2>&1 || fail "Docker is not running: colima start (or open Docker Desktop)"
}

build_and_test() {
  say "Build and test ($(git rev-parse --abbrev-ref HEAD) at $(git rev-parse --short HEAD))"
  need node "brew install node@$(cat .nvmrc) (or nvm install)"
  [[ "$(node -v | sed 's/^v//; s/\..*//')" == "$(cat .nvmrc)" ]] ||
    echo "(Node $(node -v) here; CI uses $(cat .nvmrc). nvm use, if the build differs)"
  # The same as CI
  npm ci --no-audit --no-fund
  npm run typecheck
  npm test
  npm run build
  say "Known vulnerabilities in production dependencies"
  npm audit --omit=dev --audit-level=high
  if command -v helm >/dev/null; then
    say "Helm chart"
    helm lint deploy/helm/pmp-web --values "$VALUES" >/dev/null
    helm template pmp-web deploy/helm/pmp-web --namespace pmp --values "$VALUES" >/dev/null
    echo "✓ renders"
  fi
  if command -v trivy >/dev/null; then
    say "Secrets and misconfiguration scan"
    trivy fs --quiet --scanners secret,misconfig --severity HIGH,CRITICAL --exit-code 1 --skip-dirs node_modules .
  else
    echo "(trivy not installed: brew install trivy to scan for leaked secrets and vulnerabilities as CI does)"
  fi
}

registry_login() {
  need gh "brew install gh && gh auth login"
  gh auth status >/dev/null 2>&1 || fail "Sign the GitHub CLI in first: gh auth login"
  if ! gh auth status 2>&1 | grep -q "write:packages"; then
    say "Allow the GitHub CLI to publish images (once, in the browser)"
    gh auth refresh -h github.com -s write:packages
  fi
  gh auth token | docker login ghcr.io -u "$(gh api user -q .login)" --password-stdin >/dev/null
  echo "✓ signed in to ghcr.io"
}

publish() {
  local sha="$1" meta digest
  say "Container image for $PLATFORMS"
  docker buildx inspect "$BUILDER" >/dev/null 2>&1 || docker buildx create --name "$BUILDER" --driver docker-container >/dev/null
  # A new value each run: Alpine's fixes (apk upgrade) are fetched on every deploy, not once a day,
  # so a fix published since this morning's build is not kept out by the build cache
  local OS_STAMP
  OS_STAMP="$(date -u +%Y%m%dT%H%M%S)"
  if command -v trivy >/dev/null; then
    # Scan before anything is published, as CI does
    docker buildx build --builder "$BUILDER" --platform "linux/$(uname -m | sed 's/x86_64/amd64/;s/aarch64/arm64/')" \
      --build-arg OS_UPDATES="$OS_STAMP" --load -t pmp-web:scan .
    trivy image --quiet --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 pmp-web:scan
  fi
  meta="$(mktemp)"
  docker buildx build --builder "$BUILDER" --platform "$PLATFORMS" \
    --build-arg OS_UPDATES="$OS_STAMP" \
    --label org.opencontainers.image.source=https://github.com/shahnawazmemon-hue/pmp-web \
    --label org.opencontainers.image.revision="$sha" \
    --sbom=true --provenance=mode=max \
    -t "$IMAGE:sha-$sha" -t "$IMAGE:main" \
    --metadata-file "$meta" --push .
  digest="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["containerimage.digest"])' "$meta")"
  rm -f "$meta"
  [[ "$digest" == sha256:* ]] || fail "no digest from the build"
  echo "✓ $IMAGE@$digest"
  DIGEST="$digest"
}

promote() {
  local digest="$1"
  say "Point the LAN cluster at the new image"
  for attempt in 1 2 3; do
    git fetch -q origin main
    # CI deploys main by itself too (job "promote"). If it already deployed this source, or a newer
    # one, there is nothing to add: keep its image rather than fight over the same line.
    if [[ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]] && git merge-base --is-ancestor "$SHA" origin/main \
        && git log -1 --format=%s origin/main | grep -q '^Deploy sha256:'; then
      git reset -q --hard origin/main
      echo "✓ CI already deployed main ($(grep -o 'sha256:[0-9a-f]*' "$VALUES")); keeping its image"
      return
    fi
    git reset -q --hard origin/main
    sed -i '' -E "s|^(  digest: ).*|\1\"$digest\"|" "$VALUES"
    grep -q "$digest" "$VALUES" || fail "could not write the digest into $VALUES"
    git add "$VALUES"
    # [skip ci]: no workflow run for this commit
    git commit -q -m "Deploy $digest to the LAN cluster [skip ci]" -m "Built and tested on $(hostname -s) by deploy/ship.sh."
    if git push -q origin HEAD:main; then
      echo "✓ pushed; Argo CD starts the canary release within about 3 minutes"
      echo "  watch: kubectl -n pmp rollout status deploy/pmp-web   (or the Argo CD page)"
      return
    fi
    # Someone pushed in between: start again from what is on GitHub now
    git reset -q --hard origin/main
    sleep 5
  done
  fail "could not push the deploy commit"
}

case "${1:-}" in
  check)
    build_and_test
    echo; echo "✓ $(git rev-parse --abbrev-ref HEAD) builds and passes its tests"
    ;;
  deploy)
    [[ "$(git rev-parse --abbrev-ref HEAD)" == main ]] || fail "deploy runs on main: git checkout main"
    [[ -z "$(git status --porcelain)" ]] || fail "uncommitted changes; commit or stash them first"
    git pull -q --ff-only origin main
    SHA="$(git rev-parse HEAD)"
    # The image builds the site itself (Dockerfile); tests run here first unless skipped
    [[ "${2:-}" == --skip-tests ]] || build_and_test
    docker_ready
    registry_login
    publish "$SHA"
    promote "$DIGEST"
    ;;
  *)
    sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
    ;;
esac

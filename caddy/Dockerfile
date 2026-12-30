# Caddy with the plugin that proves to Let's Encrypt, through Cloudflare's DNS, that the domain is ours.
# Go can build for another processor, so this runs on the computer's own, which is much faster.
FROM --platform=$BUILDPLATFORM caddy:2.11.9-builder AS build
ARG TARGETOS TARGETARCH
RUN GOOS=$TARGETOS GOARCH=$TARGETARCH xcaddy build v2.11.9 --with github.com/caddy-dns/cloudflare@v0.2.4

FROM caddy:2.11.9
COPY --from=build /usr/bin/caddy /usr/bin/caddy

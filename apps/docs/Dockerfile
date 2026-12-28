# syntax=docker/dockerfile:1.23
# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

FROM --platform=$BUILDPLATFORM node:26-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS builder

WORKDIR /build

ENV PNPM_HOME=/pnpm
ENV PATH="${PNPM_HOME}:${PATH}"
ENV CI=true

RUN npm install -g corepack@0.36.0 && corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json biome.json ./
COPY patches/ patches/
COPY apps/docs/package.json apps/docs/package.json
COPY libs/consent/package.json libs/consent/package.json
COPY libs/theme/package.json libs/theme/package.json
COPY libs/sdk-typescript/package.json libs/sdk-typescript/package.json
COPY libs/api-client/package.json libs/api-client/package.json
COPY libs/contracts/package.json libs/contracts/package.json
COPY libs/legal/package.json libs/legal/package.json
COPY libs/schemas/package.json libs/schemas/package.json
COPY libs/toolbox-api-client/package.json libs/toolbox-api-client/package.json

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
	pnpm install --filter @snapflow/docs... --frozen-lockfile --ignore-scripts \
	&& pnpm rebuild esbuild sharp

COPY libs/sdk-typescript libs/sdk-typescript
COPY libs/api-client libs/api-client
COPY libs/contracts libs/contracts
COPY libs/legal libs/legal
COPY libs/schemas libs/schemas
COPY libs/toolbox-api-client libs/toolbox-api-client
COPY libs/consent libs/consent
COPY libs/theme libs/theme
COPY apps/docs apps/docs

ARG PUBLIC_SITE_URL
ARG SNAPFLOW_RELEASE_VERSION=development
ARG SNAPFLOW_SOURCE_REVISION=unknown

ARG PUBLIC_POSTHOG_PROJECT_KEY=
ARG PUBLIC_POSTHOG_HOST=

ENV PUBLIC_SITE_URL=$PUBLIC_SITE_URL
ENV PUBLIC_POSTHOG_PROJECT_KEY=$PUBLIC_POSTHOG_PROJECT_KEY
ENV PUBLIC_POSTHOG_HOST=$PUBLIC_POSTHOG_HOST

WORKDIR /build/apps/docs

RUN ../../node_modules/.bin/astro build \
	&& printf '{"application":"docs","release":"%s","revision":"%s"}\n' \
		"$SNAPFLOW_RELEASE_VERSION" "$SNAPFLOW_SOURCE_REVISION" \
		> ../../dist/apps/docs/version.json \
	&& node ../../libs/consent/scripts/render-nginx-config.ts \
		../../dist/apps/docs \
		nginx.conf \
		/build/nginx.conf \
		--analytics-host "$PUBLIC_POSTHOG_HOST"

FROM cgr.dev/chainguard/nginx:latest@sha256:d3a7b97eb956c84b4818456e886afa019629f66b0dee9265ce5fd78c8fbec714 AS runtime

COPY --from=builder /build/nginx.conf /etc/nginx/nginx.conf
COPY --from=builder /build/dist/apps/docs/ /srv/snapflow/docs/

USER 65532

EXPOSE 8080

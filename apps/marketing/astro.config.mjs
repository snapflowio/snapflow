/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Agent } from 'node:http';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { analyticsConnectSources } from '@snapflow/consent/csp';
import {
	hasNextLegalDocument,
	LEGAL_DOCUMENT_KINDS,
	LegalDocumentVariant,
	legalDocumentPath,
} from '@snapflow/legal';
import { TURNSTILE_SCRIPT_URL } from '@snapflow/schemas/auth/constants/turnstile.constants';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, envField } from 'astro/config';
import { SOCIAL_IMAGE_ROUTE } from './src/components/social/social-image-config.ts';
import { Path } from './src/constants/paths.ts';
import { BLOG_POSTS } from './src/data/blog-posts.ts';

const DEV_PROXY_AGENT = new Agent({ keepAlive: true });
const LEGAL_ENV_FIELDS = [
	'PUBLIC_LEGAL_ENTITY_NAME',
	'PUBLIC_LEGAL_ENTITY_FORM',
	'PUBLIC_LEGAL_ENTITY_STATE',
	'PUBLIC_LEGAL_ENTITY_ADDRESS',
	'PUBLIC_LEGAL_ENTITY_EMAIL',
	'PUBLIC_LEGAL_ENTITY_BILLING_EMAIL',
	'PUBLIC_LEGAL_ENTITY_PHONE',
	'PUBLIC_LEGAL_ENTITY_REGISTRATION',
	'PUBLIC_LEGAL_ENTITY_VAT_ID',
	'PUBLIC_LEGAL_ENTITY_UK_VAT_ID',
	'PUBLIC_LEGAL_EU_REPRESENTATIVE_NAME',
	'PUBLIC_LEGAL_EU_REPRESENTATIVE_ADDRESS',
	'PUBLIC_LEGAL_EU_REPRESENTATIVE_EMAIL',
	'PUBLIC_LEGAL_UK_REPRESENTATIVE_NAME',
	'PUBLIC_LEGAL_UK_REPRESENTATIVE_ADDRESS',
	'PUBLIC_LEGAL_UK_REPRESENTATIVE_EMAIL',
	'PUBLIC_LEGAL_DMCA_AGENT_NAME',
	'PUBLIC_LEGAL_DMCA_AGENT_ADDRESS',
	'PUBLIC_LEGAL_DMCA_AGENT_EMAIL',
	'PUBLIC_LEGAL_REMOVAL_ORDER_EMAIL',
	'PUBLIC_LEGAL_SUBPROCESSOR_RPC_PROVIDER',
];
const SANCTIONED_REGION_ENV_FIELDS = [
	'PUBLIC_SANCTIONED_COUNTRIES',
	'PUBLIC_SANCTIONED_SUBDIVISIONS',
];
const COUNTRY_CODE_LENGTH = 2;
const TURNSTILE_ORIGIN = new URL(TURNSTILE_SCRIPT_URL).origin;
const ANALYTICS_ORIGINS = analyticsConnectSources(
	process.env.PUBLIC_POSTHOG_HOST
);

const TRAILING_SLASH_PATTERN = /\/$/;
const LEGAL_REDIRECT_PATHS = new Set(
	LEGAL_DOCUMENT_KINDS.filter((kind) => !hasNextLegalDocument(kind)).map(
		(kind) => legalDocumentPath(kind, LegalDocumentVariant.NEXT)
	)
);

function includeInSitemap(page) {
	const path = new URL(page).pathname;
	if (LEGAL_REDIRECT_PATHS.has(path.replace(TRAILING_SLASH_PATTERN, ''))) {
		return false;
	}
	return BLOG_POSTS.length > 0 || !path.startsWith(Path.BLOG);
}

function socialImagePreview() {
	return {
		name: 'snapflow-social-image-preview',
		hooks: {
			'astro:config:setup': ({ command, injectRoute }) => {
				if (command !== 'dev') return;
				injectRoute({
					pattern: `${SOCIAL_IMAGE_ROUTE}/[variant]`,
					entrypoint: './src/components/social/social-image-page.astro',
				});
			},
		},
	};
}

export default defineConfig({
	site: process.env.PUBLIC_SITE_URL,
	outDir: '../../dist/apps/marketing',
	output: 'static',
	trailingSlash: 'ignore',
	compressHTML: true,
	redirects: {
		'/how-to-earn': '/#hosts',
	},
	devToolbar: { enabled: false },
	security: {
		csp: {
			directives: [
				"default-src 'self'",
				"img-src 'self' data:",
				["connect-src 'self'", ...ANALYTICS_ORIGINS].join(' '),
				`frame-src ${TURNSTILE_ORIGIN}`,
				"object-src 'none'",
				"base-uri 'none'",
				"form-action 'self'",
			],
			scriptDirective: {
				resources: ["'self'", TURNSTILE_ORIGIN],
			},
			styleDirective: {
				resources: [
					"'self'",
					{ resource: "'unsafe-inline'", kind: 'attribute' },
				],
			},
		},
	},
	env: {
		schema: {
			PUBLIC_SITE_URL: envField.string({
				context: 'client',
				access: 'public',
				url: true,
			}),
			PUBLIC_POSTHOG_PROJECT_KEY: envField.string({
				context: 'client',
				access: 'public',
				optional: true,
			}),
			PUBLIC_POSTHOG_HOST: envField.string({
				context: 'client',
				access: 'public',
				url: true,
				optional: true,
			}),
			...Object.fromEntries(
				SANCTIONED_REGION_ENV_FIELDS.map((name) => [
					name,
					envField.string({
						context: 'client',
						access: 'public',
						min: COUNTRY_CODE_LENGTH,
					}),
				])
			),
			...Object.fromEntries(
				LEGAL_ENV_FIELDS.map((name) => [
					name,
					envField.string({
						context: 'client',
						access: 'public',
						optional: true,
					}),
				])
			),
		},
	},
	integrations: [
		react(),
		sitemap({ filter: includeInSitemap }),
		socialImagePreview(),
	],
	server: {
		host: true,
		port: 4321,
	},
	vite: {
		plugins: [tailwindcss()],
		server: {
			strictPort: true,
			proxy: {
				'/api': {
					target: 'http://127.0.0.1:3001',
					changeOrigin: false,
					ws: true,
					agent: DEV_PROXY_AGENT,
				},
				'/dashboard': {
					target: 'http://127.0.0.1:3000',
					changeOrigin: false,
					ws: true,
					agent: DEV_PROXY_AGENT,
				},
				'/docs': {
					target: 'http://127.0.0.1:4322',
					changeOrigin: false,
					ws: true,
					agent: DEV_PROXY_AGENT,
				},
			},
		},
		build: {
			sourcemap: false,
			minify: 'oxc',
			cssMinify: 'lightningcss',
		},
		environments: {
			client: {
				build: {
					rolldownOptions: {
						output: {
							entryFileNames: '_astro/[hash].js',
							chunkFileNames: '_astro/[hash].js',
							assetFileNames: '_astro/[hash][extname]',
						},
					},
				},
			},
			prerender: {
				build: {
					rolldownOptions: {
						output: {
							assetFileNames: '_astro/[hash][extname]',
						},
					},
				},
			},
		},
		ssr: {
			noExternal: ['cookie'],
		},
	},
});

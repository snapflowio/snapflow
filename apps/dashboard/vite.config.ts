/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import path from 'node:path';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import icons from 'unplugin-icons/vite';
import { defineConfig } from 'vite';

const ICON_SIZE = '16';

export default defineConfig({
	server: {
		port: 3000,
		host: '0.0.0.0',
		strictPort: true,
		fs: { allow: [path.resolve(import.meta.dirname, '../../libs/theme')] },
		proxy: {
			'/api': {
				target: 'http://localhost:3001',
				changeOrigin: false,
				ws: true,
			},
		},
	},
	plugins: [
		tailwindcss(),
		icons({
			compiler: 'svelte',
			iconCustomizer: (_collection, _icon, props) => {
				props['aria-hidden'] = 'true';
				props['width'] = ICON_SIZE;
				props['height'] = ICON_SIZE;
			},
		}),
		sveltekit({
			adapter: adapter({
				pages: '../../dist/apps/dashboard',
				assets: '../../dist/apps/dashboard',
				fallback: '200.html',
			}),
			compilerOptions: { runes: true },
			paths: { base: '/dashboard', relative: false },
			version: { name: process.env['SNAPFLOW_RELEASE_VERSION'] },
		}),
	],
	resolve: {
		alias: [
			{
				find: /^zod$/,
				replacement: path.resolve(
					import.meta.dirname,
					'./src/lib/config/zod-config.ts'
				),
			},
		],
	},
});

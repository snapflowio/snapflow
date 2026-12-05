/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

const SCRIPT_HASHES_PLACEHOLDER = '__SCRIPT_HASHES__';
const STYLE_HASHES_PLACEHOLDER = '__STYLE_HASHES__';
const ANALYTICS_ORIGINS_PLACEHOLDER = '__ANALYTICS_ORIGINS__';
const HASH_ALGORITHM = 'sha256';
const HTML_EXTENSION = '.html';
const INLINE_SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi;
const INLINE_STYLE = /<style\b[^>]*>([\s\S]*?)<\/style\b[^>]*>/gi;
const NON_EXECUTED_SCRIPT = /\bsrc=|\btype=["']?application\/(?:ld\+)?json/i;
const POSTHOG_CLOUD_DOMAIN = 'i.posthog.com';

const [siteDirectory, configTemplate, output, analyticsHost] =
	process.argv.slice(2);
if (!(siteDirectory && configTemplate && output)) {
	throw new Error(
		'Usage: render-nginx-config.ts <site directory> <nginx.conf> <output> [analytics host]'
	);
}

function htmlFiles(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) return htmlFiles(path);
		return entry.name.endsWith(HTML_EXTENSION) ? [path] : [];
	});
}

function cspHash(content: string) {
	const digest = createHash(HASH_ALGORITHM).update(content).digest('base64');
	return `'${HASH_ALGORITHM}-${digest}'`;
}

function analyticsOrigins(host: string | undefined) {
	if (!host) return [];
	const url = new URL(host);
	return url.hostname.endsWith(`.${POSTHOG_CLOUD_DOMAIN}`)
		? [`${url.protocol}//*.${POSTHOG_CLOUD_DOMAIN}`]
		: [url.origin];
}

const scriptHashes = new Set<string>();
const styleHashes = new Set<string>();
for (const file of htmlFiles(siteDirectory)) {
	const html = readFileSync(file, 'utf8');
	for (const [, attributes = '', content = ''] of html.matchAll(
		INLINE_SCRIPT
	)) {
		if (!NON_EXECUTED_SCRIPT.test(attributes))
			scriptHashes.add(cspHash(content));
	}
	for (const [, content = ''] of html.matchAll(INLINE_STYLE)) {
		styleHashes.add(cspHash(content));
	}
}

const template = readFileSync(configTemplate, 'utf8');
for (const placeholder of [
	SCRIPT_HASHES_PLACEHOLDER,
	STYLE_HASHES_PLACEHOLDER,
	ANALYTICS_ORIGINS_PLACEHOLDER,
]) {
	if (!template.includes(placeholder)) {
		throw new Error(`${configTemplate} has no ${placeholder} placeholder.`);
	}
}

writeFileSync(
	output,
	template
		.replaceAll(SCRIPT_HASHES_PLACEHOLDER, [...scriptHashes].join(' '))
		.replaceAll(STYLE_HASHES_PLACEHOLDER, [...styleHashes].join(' '))
		.replaceAll(
			ANALYTICS_ORIGINS_PLACEHOLDER,
			analyticsOrigins(analyticsHost).join(' ')
		)
);

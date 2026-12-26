/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { dev } from 'astro';
import { type Browser, launch } from 'puppeteer-core';
import {
	SOCIAL_IMAGE_FORMAT,
	SOCIAL_IMAGE_OUTPUTS,
	SOCIAL_IMAGE_ROUTE,
	SOCIAL_IMAGE_SIZE,
	SOCIAL_IMAGE_VARIANTS,
	type SocialImageVariant,
} from '../src/components/social/social-image-config.ts';

const BROWSER_ENVIRONMENT = 'CHROME_PATH';
const DEV_HOST = '127.0.0.1';
const DEV_PORT = 4391;
const RENDER_TIMEOUT_MS = 60_000;
const SETTLE_MS = 750;
const PENDING_SELECTOR = '[data-load-gate="pending"], astro-island[ssr]';
const BROWSER_ARGUMENTS = [
	'--disable-dev-shm-usage',
	'--enable-unsafe-swiftshader',
];

type Job = { variant: SocialImageVariant; output: string };

function planJobs(): Job[] {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: { out: { type: 'string' } },
	});
	if (positionals.length === 0) {
		return Object.entries(SOCIAL_IMAGE_OUTPUTS).map(([variant, output]) => ({
			variant: variant as SocialImageVariant,
			output: resolve(output),
		}));
	}
	if (!values.out) {
		throw new Error('Pass --out <directory> when naming variants');
	}
	const outDir = values.out;
	return positionals.map((name) => {
		if (!SOCIAL_IMAGE_VARIANTS.includes(name as SocialImageVariant)) {
			throw new Error(
				`Unknown variant ${name}; expected ${SOCIAL_IMAGE_VARIANTS.join(', ')}`
			);
		}
		return {
			variant: name as SocialImageVariant,
			output: resolve(outDir, `${name}.${SOCIAL_IMAGE_FORMAT.extension}`),
		};
	});
}

function variantUrl(variant: SocialImageVariant) {
	return `http://${DEV_HOST}:${DEV_PORT}${SOCIAL_IMAGE_ROUTE}/${variant}/`;
}

function startDevServer() {
	return dev({
		logLevel: 'error',
		server: { host: DEV_HOST, port: DEV_PORT },
	});
}

async function capture(browser: Browser, { variant, output }: Job) {
	const page = await browser.newPage();
	page.setDefaultTimeout(RENDER_TIMEOUT_MS);
	await page.setViewport({ ...SOCIAL_IMAGE_SIZE, deviceScaleFactor: 1 });
	await page.emulateMediaFeatures([
		{ name: 'prefers-reduced-motion', value: 'reduce' },
	]);
	await page.goto(variantUrl(variant));
	await page.waitForFunction(
		async (selector) => {
			await document.fonts.ready;
			return document.querySelector(selector) === null;
		},
		{},
		PENDING_SELECTOR
	);
	await delay(SETTLE_MS);
	await writeFile(
		output,
		await page.screenshot({
			type: SOCIAL_IMAGE_FORMAT.format,
			quality: SOCIAL_IMAGE_FORMAT.quality,
		})
	);
	await page.close();
	process.stdout.write(`${variant} -> ${output}\n`);
}

async function main() {
	const executablePath = process.env[BROWSER_ENVIRONMENT];
	if (!executablePath) {
		throw new Error(
			`Set ${BROWSER_ENVIRONMENT} to a Chromium or Edge executable`
		);
	}
	const jobs = planJobs();
	const server = await startDevServer();
	try {
		await using browser = await launch({
			executablePath,
			args: BROWSER_ARGUMENTS,
		});
		for (const job of jobs) await capture(browser, job);
	} finally {
		await server.stop();
	}
}

main().catch((error: unknown) => {
	process.stderr.write(`${error instanceof Error ? error.message : error}\n`);
	process.exitCode = 1;
});

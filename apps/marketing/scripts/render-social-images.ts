/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { dev } from 'astro';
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
const POLL_INTERVAL_MS = 250;
const SETTLE_MS = 750;
const DEVTOOLS_PATTERN = /DevTools listening on (ws:\/\/\S+)/;

type CdpMessage = {
	id?: number;
	method?: string;
	sessionId?: string;
	result?: Record<string, unknown>;
	error?: { message: string };
};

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

function launchBrowser(executable: string, profile: string) {
	const browser = spawn(
		executable,
		[
			'--headless',
			'--remote-debugging-port=0',
			`--user-data-dir=${profile}`,
			'--no-first-run',
			'--no-default-browser-check',
			'--hide-scrollbars',
			'--disable-dev-shm-usage',
			'--enable-unsafe-swiftshader',
			'--force-device-scale-factor=1',
			`--window-size=${SOCIAL_IMAGE_SIZE.width},${SOCIAL_IMAGE_SIZE.height}`,
			'about:blank',
		],
		{ stdio: ['ignore', 'ignore', 'pipe'] }
	);
	const endpoint = new Promise<string>((resolveEndpoint, reject) => {
		let output = '';
		browser.stderr?.on('data', (chunk: Buffer) => {
			output += chunk.toString();
			const match = output.match(DEVTOOLS_PATTERN);
			if (match?.[1]) resolveEndpoint(match[1]);
		});
		browser.once('error', reject);
		browser.once('exit', (code) =>
			reject(new Error(`Browser exited with code ${code}: ${output}`))
		);
	});
	return { browser, endpoint };
}

async function connect(endpoint: string) {
	const socket = new WebSocket(endpoint);
	await new Promise((resolveOpen, reject) => {
		socket.addEventListener('open', resolveOpen, { once: true });
		socket.addEventListener('error', reject, { once: true });
	});
	let nextId = 0;
	const pending = new Map<number, (message: CdpMessage) => void>();
	const listeners = new Set<(message: CdpMessage) => void>();
	socket.addEventListener('message', (event) => {
		const message = JSON.parse(String(event.data)) as CdpMessage;
		if (message.id !== undefined) pending.get(message.id)?.(message);
		for (const listener of listeners) listener(message);
	});
	const send = (
		method: string,
		params: Record<string, unknown> = {},
		sessionId?: string
	) =>
		new Promise<Record<string, unknown>>((resolveSend, reject) => {
			nextId += 1;
			const id = nextId;
			pending.set(id, (message) => {
				pending.delete(id);
				if (message.error)
					reject(new Error(`${method}: ${message.error.message}`));
				else resolveSend(message.result ?? {});
			});
			socket.send(JSON.stringify({ id, method, params, sessionId }));
		});
	const once = (method: string, sessionId: string) =>
		new Promise<void>((resolveEvent) => {
			const listener = (message: CdpMessage) => {
				if (message.method === method && message.sessionId === sessionId) {
					listeners.delete(listener);
					resolveEvent();
				}
			};
			listeners.add(listener);
		});
	return { socket, send, once };
}

type Cdp = Awaited<ReturnType<typeof connect>>;

async function waitForScenes(cdp: Cdp, sessionId: string) {
	const deadline = Date.now() + RENDER_TIMEOUT_MS;
	while (Date.now() < deadline) {
		const { result } = (await cdp.send(
			'Runtime.evaluate',
			{
				expression:
					'document.fonts.ready.then(() => document.querySelectorAll(\'[data-load-gate="pending"], astro-island[ssr]\').length)',
				awaitPromise: true,
				returnByValue: true,
			},
			sessionId
		)) as { result: { value: number } };
		if (result.value === 0) {
			await delay(SETTLE_MS);
			return;
		}
		await delay(POLL_INTERVAL_MS);
	}
	throw new Error('Scenes did not finish drawing');
}

async function capture(cdp: Cdp, job: Job) {
	const { targetId } = (await cdp.send('Target.createTarget', {
		url: 'about:blank',
	})) as { targetId: string };
	const { sessionId } = (await cdp.send('Target.attachToTarget', {
		targetId,
		flatten: true,
	})) as { sessionId: string };
	await cdp.send('Page.enable', {}, sessionId);
	await cdp.send(
		'Emulation.setDeviceMetricsOverride',
		{ ...SOCIAL_IMAGE_SIZE, deviceScaleFactor: 1, mobile: false },
		sessionId
	);
	await cdp.send(
		'Emulation.setEmulatedMedia',
		{ features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] },
		sessionId
	);
	const loaded = cdp.once('Page.loadEventFired', sessionId);
	await cdp.send('Page.navigate', { url: variantUrl(job.variant) }, sessionId);
	await loaded;
	await waitForScenes(cdp, sessionId);
	const { data } = (await cdp.send(
		'Page.captureScreenshot',
		{
			format: SOCIAL_IMAGE_FORMAT.format,
			quality: SOCIAL_IMAGE_FORMAT.quality,
			clip: { x: 0, y: 0, ...SOCIAL_IMAGE_SIZE, scale: 1 },
		},
		sessionId
	)) as { data: string };
	await writeFile(job.output, Buffer.from(data, 'base64'));
	await cdp.send('Target.closeTarget', { targetId });
	process.stdout.write(`${job.variant} -> ${job.output}\n`);
}

function stop(child: ChildProcess | undefined) {
	if (child?.exitCode === null) child.kill('SIGTERM');
}

async function main() {
	const executable = process.env[BROWSER_ENVIRONMENT];
	if (!executable) {
		throw new Error(
			`Set ${BROWSER_ENVIRONMENT} to a Chromium or Edge executable`
		);
	}
	const jobs = planJobs();
	const profile = await mkdtemp(join(tmpdir(), 'snapflow-social-'));
	const server = await startDevServer();
	let browser: ChildProcess | undefined;
	try {
		const launched = launchBrowser(executable, profile);
		browser = launched.browser;
		const cdp = await connect(await launched.endpoint);
		for (const job of jobs) await capture(cdp, job);
		await cdp.send('Browser.close').catch(() => undefined);
		cdp.socket.close();
	} finally {
		stop(browser);
		await server.stop();
		await rm(profile, { recursive: true, force: true });
	}
}

main().catch((error: unknown) => {
	process.stderr.write(`${error instanceof Error ? error.message : error}\n`);
	process.exitCode = 1;
});

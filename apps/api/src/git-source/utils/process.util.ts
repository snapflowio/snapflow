/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ChildProcess,
	type SpawnOptions,
	spawn,
} from 'node:child_process';
import { once } from 'node:events';
import type { Readable } from 'node:stream';
import { stripVTControlCharacters } from 'node:util';
import { OutboundResponseSizeError } from '../../infra/outbound/exceptions/outbound-response-size.exception';
import { readLimitedBody } from '../../infra/outbound/utils/outbound-body.util';
import { GIT_PROCESS } from '../constants/git-fetch.constants';
import { ProcessFailedError } from '../exceptions/process-failed.exception';

interface ProcessOptions extends Required<Pick<SpawnOptions, 'cwd' | 'env'>> {
	signal: AbortSignal;
	input?: string;
}

const PROCESS_GONE = 'ESRCH';
const EXISTENCE_CHECK = 0;

export function processOutput(
	command: string,
	args: readonly string[],
	options: ProcessOptions
): Promise<Buffer> {
	return runProcess(command, args, options, async (stdout) => {
		const { body, truncated } = await readLimitedBody(
			stdout,
			GIT_PROCESS.MAXIMUM_OUTPUT_BYTES
		);
		if (truncated) {
			throw new OutboundResponseSizeError(GIT_PROCESS.MAXIMUM_OUTPUT_BYTES);
		}
		return body;
	});
}

export async function runProcess<Result>(
	command: string,
	args: readonly string[],
	{ cwd, env, signal, input = '' }: ProcessOptions,
	consume: (stdout: Readable) => Promise<Result>
): Promise<Result> {
	signal.throwIfAborted();
	const child = spawn(command, args, {
		cwd,
		env,
		detached: true,
		stdio: 'pipe',
	});
	child.stdin.on('error', () => child.stdin.destroy());
	child.stdin.end(input);
	const stop = () => killGroup(child);
	signal.addEventListener('abort', stop, { once: true });
	const [closed, diagnostics, consumed] = await Promise.allSettled([
		once(child, 'close'),
		lastText(child.stderr),
		consume(child.stdout).catch((error: unknown) => {
			stop();
			throw error;
		}),
	]);
	signal.removeEventListener('abort', stop);
	signal.throwIfAborted();
	if (closed.status === 'rejected') throw closed.reason;
	if (consumed.status === 'rejected') throw consumed.reason;
	if (child.exitCode !== 0) {
		throw new ProcessFailedError(
			command,
			diagnostics.status === 'fulfilled' ? diagnostics.value : ''
		);
	}
	return consumed.value;
}

function killGroup({ pid }: ChildProcess): void {
	if (pid === undefined) return;
	try {
		process.kill(-pid, GIT_PROCESS.KILL_SIGNAL);
	} catch (error) {
		if (!isProcessGone(error)) throw error;
	}
}

function isProcessGone(error: unknown): boolean {
	return (
		error instanceof Error && 'code' in error && error.code === PROCESS_GONE
	);
}

export function isProcessRunning(pid: number): boolean {
	if (!Number.isInteger(pid)) return false;
	try {
		return process.kill(pid, EXISTENCE_CHECK);
	} catch (error) {
		return !isProcessGone(error);
	}
}

async function lastText(stream: Readable): Promise<string> {
	let text = '';
	for await (const chunk of stream.setEncoding('utf8')) {
		text = `${text}${chunk}`.slice(-GIT_PROCESS.MAXIMUM_DIAGNOSTIC_BYTES);
	}
	return stripVTControlCharacters(text).trim();
}

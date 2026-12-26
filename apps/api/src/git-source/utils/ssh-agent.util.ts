/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { once } from 'node:events';
import { dirname } from 'node:path';
import { finished } from 'node:stream/promises';
import { GIT_PROCESS } from '../constants/git-fetch.constants';
import { ProcessFailedError } from '../exceptions/process-failed.exception';
import { processOutput, runProcess } from './process.util';

export async function startSshAgent(
	socketPath: string,
	privateKey: string,
	signal: AbortSignal
): Promise<AsyncDisposable> {
	const stopping = new AbortController();
	const listening = new AbortController();
	const options = {
		cwd: dirname(socketPath),
		env: { PATH: GIT_PROCESS.PATH, SSH_AUTH_SOCK: socketPath },
		signal: AbortSignal.any([signal, stopping.signal]),
	};
	const running = runProcess(
		GIT_PROCESS.SSH_AGENT,
		['-D', '-a', socketPath],
		options,
		async (announcement) => {
			announcement.once('data', () => listening.abort());
			await finished(announcement.resume());
		}
	);
	const ended = Promise.allSettled([running]);
	const agent = {
		[Symbol.asyncDispose]: async () => {
			stopping.abort();
			await ended;
		},
	};
	try {
		await Promise.race([
			once(listening.signal, 'abort'),
			running.then(() => {
				throw new ProcessFailedError(GIT_PROCESS.SSH_AGENT, '');
			}),
		]);
		await processOutput(GIT_PROCESS.SSH_ADD, ['-q', '-'], {
			...options,
			input: privateKey.endsWith('\n') ? privateKey : `${privateKey}\n`,
		});
		return agent;
	} catch (error) {
		await agent[Symbol.asyncDispose]();
		throw error;
	}
}

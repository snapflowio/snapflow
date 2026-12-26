/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type INestApplicationContext, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { errorMessage } from '../error/error.util';
import {
	activeProcessWork,
	interruptProcessWork,
	stopTakingProcessWork,
} from './process-shutdown.util';

const SHUTDOWN_SIGNALS = [
	'SIGTERM',
	'SIGINT',
] as const satisfies readonly NodeJS.Signals[];

export const INTERRUPTED_WORK_UNWIND_SECONDS = 3;

const CLEAN_EXIT_CODE = 0;
const FORCED_EXIT_CODE = 1;

interface RunningProcess {
	readonly apps: readonly INestApplicationContext[];
	readonly graceSeconds: number;
}

export function handleShutdownSignals(
	logger: Logger
): (running: RunningProcess) => void {
	let running: RunningProcess | undefined;
	let closing = false;
	for (const signal of SHUTDOWN_SIGNALS) {
		process.on(signal, () => {
			if (closing) return;
			closing = true;
			if (!running) {
				Logger.flush();
				logger.warn(`${signal} received during startup: stopping`);
				process.exit(FORCED_EXIT_CODE);
			}
			void closeWithinGrace(running, signal, logger);
		});
	}
	return (started) => {
		running = started;
	};
}

async function closeWithinGrace(
	{ apps, graceSeconds }: RunningProcess,
	signal: NodeJS.Signals,
	logger: Logger
): Promise<void> {
	logger.log(
		`${signal} received: no new work is taken and running work has ${graceSeconds} s to finish`
	);
	stopTakingProcessWork();
	const interruption = setTimeout(() => {
		const unfinished = activeProcessWork();
		logger.warn(
			`Shutdown did not finish within ${graceSeconds} s; interrupting what is left, its leases and claims hand it to the next run${unfinished.length > 0 ? `: ${unfinished.join(', ')}` : ''}`
		);
		interruptProcessWork();
		setTimeout(
			() => process.exit(FORCED_EXIT_CODE),
			INTERRUPTED_WORK_UNWIND_SECONDS * MILLISECONDS_PER_SECOND
		);
	}, graceSeconds * MILLISECONDS_PER_SECOND);
	try {
		for (const app of apps) await app.close();
	} catch (error) {
		logger.error(`Shutdown failed: ${errorMessage(error)}`);
		process.exit(FORCED_EXIT_CODE);
	}
	clearTimeout(interruption);
	logger.log('Shutdown complete');
	process.exit(CLEAN_EXIT_CODE);
}

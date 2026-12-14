/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus, Logger } from '@nestjs/common';
import type { BetterAuthOptions } from 'better-auth';
import { isAPIError } from 'better-auth/api';

type AuthLogger = NonNullable<BetterAuthOptions['logger']>;
type AuthLogLevel = Parameters<NonNullable<AuthLogger['log']>>[0];

const AUTH_LOGGER_CONTEXT = 'BetterAuth';

const logger = new Logger(AUTH_LOGGER_CONTEXT);

const LOG_BY_LEVEL: Record<
	AuthLogLevel,
	(message: string, ...args: unknown[]) => void
> = {
	debug: (message, ...args) => logger.debug(message, ...args),
	info: (message, ...args) => logger.log(message, ...args),
	warn: (message, ...args) => logger.warn(message, ...args),
	error: (message, ...args) => logger.error(message, ...args),
};

function isClientError(cause: unknown): cause is Error {
	return (
		isAPIError(cause) && cause.statusCode < HttpStatus.INTERNAL_SERVER_ERROR
	);
}

export function createAuthLogger(): AuthLogger {
	return {
		log: (level, message, ...args: unknown[]) => {
			const [cause] = args;
			if (isClientError(cause)) {
				logger.warn(`${message} ${cause.message}`);
				return;
			}
			LOG_BY_LEVEL[level](message, ...args);
		},
	};
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ForkOptions } from '@mikro-orm/core';

export const DISCONNECTED_CLIENT_QUERY_ABORT = {
	inflightQueryAbortStrategy: 'cancel query',
} as const satisfies Pick<ForkOptions, 'inflightQueryAbortStrategy'>;

export const CANCELLABLE_REQUEST_METHODS: ReadonlySet<string> = new Set([
	'GET',
	'HEAD',
	'OPTIONS',
]);

export const REQUEST_CONTEXT_ROUTES = '{*all}';

export const RESPONSE_CLOSE_EVENT = 'close';

export const SCHEDULED_JOB_STATEMENT_BUDGET_PERIODS = 30;

export const POSTGRES_MAXIMUM_STATEMENT_TIMEOUT_MILLISECONDS = 2_147_483_647;

export const STATEMENT_TIMEOUT_SETTING = 'statement_timeout';

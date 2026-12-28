/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
} from '@snapflow/schemas/common/constants/time.constants';
import { NETWORKING_RECONCILIATION } from './networking.constants';

export const MANAGED_HOSTNAME_LOCK = {
	keyPrefix: 'managed-hostname:',
	ttlSeconds: 30,
	waitMilliseconds: 30 * MILLISECONDS_PER_SECOND,
} as const;

export const MANAGED_DNS_MOVE = {
	batchSize: 50,
	concurrency: 5,
	backoff: {
		baseMilliseconds: NETWORKING_RECONCILIATION.baseRetryDelayMilliseconds,
		capMilliseconds: NETWORKING_RECONCILIATION.maximumRetryDelayMilliseconds,
	},
} as const;

export const MANAGED_HOSTNAME_RELEASE = {
	batchSize: 50,
	concurrency: 5,
	backoff: {
		baseMilliseconds: MILLISECONDS_PER_MINUTE,
		capMilliseconds: 60 * MILLISECONDS_PER_MINUTE,
	},
} as const;

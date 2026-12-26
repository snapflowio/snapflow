/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { NETWORKING_RECONCILIATION } from './networking.constants';

const DRAIN_SETTLE_SECONDS = 15;

export const SERVICE_ROUTE_POLL_INTERVAL_MILLISECONDS = 1_000;

export const SERVICE_ROUTE_ACTIVATION = {
	timeoutSeconds: 120,
} as const;

export const SERVICE_ROUTE_DRAIN = {
	timeoutSeconds:
		NETWORKING_RECONCILIATION.drainDurationMilliseconds /
			MILLISECONDS_PER_SECOND +
		DRAIN_SETTLE_SECONDS,
} as const;

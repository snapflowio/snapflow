/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const MAXIMUM_RESERVED_PUBLIC_PORTS_PER_ORGANIZATION = 20;

export const PUBLIC_PORT_RESERVATION = {
	lockKey: 'public-port-reservation',
	maximumBlockSpan: 16,
} as const;

export const DEPLOYMENT_ADDRESS = {
	labelPattern: /^[a-z][a-z0-9-]{2,30}[a-z0-9]$/,
	maximumLabelLength: 32,
} as const;

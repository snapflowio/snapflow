/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MAXIMUM_EGRESS_BANDWIDTH_BPS,
	MINIMUM_EGRESS_BANDWIDTH_BPS,
} from '@snapflow/schemas/workload/constants/network.constants';
import * as z from 'zod';
import {
	DOMAIN_ALLOW_LIST_EXAMPLE,
	NETWORK_ALLOW_LIST_EXAMPLE,
} from '../../../workload/constants/network.constants';

export const egressBandwidthBps = z
	.int()
	.min(MINIMUM_EGRESS_BANDWIDTH_BPS)
	.max(MAXIMUM_EGRESS_BANDWIDTH_BPS);

export const networkAllowList = z.string().meta({
	description:
		'Comma-separated list of allowed CIDR network addresses for the sandbox',
	example: NETWORK_ALLOW_LIST_EXAMPLE,
});

export const domainAllowList = z.string().meta({
	description: 'Comma-separated list of allowed domains for the sandbox',
	example: DOMAIN_ALLOW_LIST_EXAMPLE,
});

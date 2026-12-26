/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { EGRESS_BANDWIDTH_BPS_EXAMPLE } from '../../workload/constants/network.constants';
import {
	domainAllowList,
	egressBandwidthBps,
	networkAllowList,
} from './fields/network-policy.field';

export const updateSandboxNetworkSettingsSchema = contract(
	'UpdateSandboxNetworkSettings',
	z.strictObject({
		networkBlockAll: z.boolean().optional().meta({
			description:
				'Whether to block all network access for the sandbox. Block-all clears the allow lists, so turning it off needs networkAllowList or domainAllowList (an empty string allows all egress)',
			example: false,
		}),
		networkAllowList: networkAllowList.optional(),
		domainAllowList: domainAllowList.optional(),
		egressBandwidthBps: egressBandwidthBps.nullable().optional().meta({
			description:
				'Maximum sandbox egress bandwidth in bits per second; null removes the limit',
			example: EGRESS_BANDWIDTH_BPS_EXAMPLE,
		}),
	})
);

export type UpdateSandboxNetworkSettingsDto = z.output<
	typeof updateSandboxNetworkSettingsSchema
>;

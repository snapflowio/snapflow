/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { queryDateTime } from '@snapflow/schemas/common/fields/query.field';
import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { ORGANIZATION_SUSPENSION_REASON_MAX_LENGTH } from '../constants/organization-suspension.constants';

export const organizationSuspensionSchema = contract(
	'OrganizationSuspension',
	z.strictObject({
		reason: safeDisplayString
			.max(ORGANIZATION_SUSPENSION_REASON_MAX_LENGTH)
			.optional()
			.meta({ description: 'Suspension reason shown to members' }),
		until: queryDateTime.optional().meta({
			description:
				'Time the suspension ends; omit for an indefinite suspension',
		}),
		cleanupGracePeriodHours: z.int().nonnegative().optional().meta({
			description:
				'Hours before the sandboxes and snapshots of the organization are stopped',
		}),
	})
);

export type OrganizationSuspensionDto = z.output<
	typeof organizationSuspensionSchema
>;

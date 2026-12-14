/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { dateTimeCodec } from '@snapflow/schemas/common/fields/date-time.field';
import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { ORGANIZATION_SUSPENSION_REASON_MAX_LENGTH } from '@snapflow/schemas/organization/constants/organization-suspension.constants';
import * as z from 'zod';
import { nonnegativeInteger } from '../../common/dto/fields/number.field';

export const organizationSuspensionSchema = contract(
	'OrganizationSuspension',
	z.strictObject({
		reason: safeDisplayString
			.max(ORGANIZATION_SUSPENSION_REASON_MAX_LENGTH)
			.optional()
			.meta({ description: 'Suspension reason shown to members' }),
		until: dateTimeCodec.optional().meta({
			description:
				'Time the suspension ends; omit for an indefinite suspension',
		}),
		cleanupGracePeriodHours: nonnegativeInteger.optional().meta({
			description:
				'Hours before the sandboxes and snapshots of the organization are stopped',
		}),
	})
);

export type OrganizationSuspensionDto = z.output<
	typeof organizationSuspensionSchema
>;

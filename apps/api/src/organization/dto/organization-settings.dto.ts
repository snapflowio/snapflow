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
import { archiveAfterStoppedDays } from './fields/archive-after-stopped-days.field';

const ARCHIVE_AFTER_STOPPED_DAYS_DESCRIPTION =
	'Days a stopped sandbox stays on its machine before it is archived to Snapflow storage; 0 archives it once its stop backup completed';

const SANDBOX_LIMITED_NETWORK_EGRESS_DESCRIPTION =
	'Limit network egress of new sandboxes';

export const organizationSettingsSchema = contract(
	'OrganizationSettings',
	z.object({
		telemetryEnabled: z.boolean(),
		sandboxLimitedNetworkEgress: z
			.boolean()
			.meta({ description: SANDBOX_LIMITED_NETWORK_EGRESS_DESCRIPTION }),
		archiveAfterStoppedDays: archiveAfterStoppedDays.meta({
			description: ARCHIVE_AFTER_STOPPED_DAYS_DESCRIPTION,
		}),
	})
);

export type OrganizationSettingsDto = z.input<
	typeof organizationSettingsSchema
>;

export const updateOrganizationSettingsSchema = contract(
	'UpdateOrganizationSettings',
	z.strictObject({
		telemetryEnabled: z.boolean().optional(),
		sandboxLimitedNetworkEgress: z
			.boolean()
			.optional()
			.meta({ description: SANDBOX_LIMITED_NETWORK_EGRESS_DESCRIPTION }),
		archiveAfterStoppedDays: archiveAfterStoppedDays
			.optional()
			.meta({ description: ARCHIVE_AFTER_STOPPED_DAYS_DESCRIPTION }),
	})
);

export type UpdateOrganizationSettingsDto = z.output<
	typeof updateOrganizationSettingsSchema
>;

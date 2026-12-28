/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	maintenanceHtmlFits,
	SERVICE_MAINTENANCE_MESSAGES,
} from '@snapflow/schemas/service/constants/service-maintenance.constants';
import * as z from 'zod';
import type { ServiceMaintenance } from '../entities/service-maintenance.entity';

const maintenanceShape = {
	enabled: z.boolean().meta({
		description:
			'Answer every request to the domains of the service with a 503 page; the service keeps running',
	}),
	html: z
		.string()
		.trim()
		.nonempty()
		.refine(maintenanceHtmlFits, SERVICE_MAINTENANCE_MESSAGES.HTML_TOO_LARGE)
		.nullable()
		.meta({
			description:
				'Self-contained HTML document to show, at most 32 KiB; null shows the default page',
		}),
};

export const serviceMaintenanceSchema = contract(
	'ServiceMaintenance',
	z.object(maintenanceShape)
);

export type ServiceMaintenanceDto = z.input<typeof serviceMaintenanceSchema>;

export const serviceMaintenanceBundleSchema = z.strictObject(maintenanceShape);

export const saveServiceMaintenanceSchema = contract(
	'SaveServiceMaintenance',
	z
		.strictObject(maintenanceShape)
		.partial()
		.refine(
			({ enabled, html }) => enabled !== undefined || html !== undefined,
			SERVICE_MAINTENANCE_MESSAGES.NOTHING_TO_SAVE
		)
);

export type SaveServiceMaintenanceDto = z.output<
	typeof saveServiceMaintenanceSchema
>;

export function toServiceMaintenanceDto(
	maintenance: Pick<ServiceMaintenance, 'enabled' | 'html'> | null
): ServiceMaintenanceDto {
	return {
		enabled: maintenance?.enabled ?? false,
		html: maintenance?.html ?? null,
	};
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { NETWORKING_LIMITS } from '../../networking/constants/networking.constants';

const cloudflareIdentifier = z
	.string()
	.max(NETWORKING_LIMITS.maximumVersionLength)
	.optional();

export const cloudflareCustomHostnameWebhookSchema = z.object({
	metadata: z
		.object({ zone: z.object({ id: cloudflareIdentifier }).optional() })
		.optional(),
	data: z
		.object({
			id: cloudflareIdentifier,
			hostname: z
				.string()
				.max(NETWORKING_LIMITS.maximumHostnameLength)
				.optional(),
		})
		.optional(),
});

export type CloudflareCustomHostnameWebhookDto = z.output<
	typeof cloudflareCustomHostnameWebhookSchema
>;

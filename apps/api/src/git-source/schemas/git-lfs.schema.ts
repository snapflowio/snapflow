/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { OUTBOUND_HOST_HEADER } from '../../infra/outbound/constants/outbound.constants';

const requestHeaders = z
	.record(z.string().toLowerCase(), z.string())
	.default({})
	.transform(({ [OUTBOUND_HOST_HEADER]: _, ...headers }) => headers);

export const lfsEndpointSchema = z.object({
	href: z.url(),
	header: requestHeaders,
});

export const lfsPointerSchema = z.object({
	oid: z.string().regex(/^[a-f0-9]{64}$/),
	size: z.coerce.number().int().nonnegative(),
});

export type LfsPointer = z.output<typeof lfsPointerSchema>;

export type LfsEndpoint = z.output<typeof lfsEndpointSchema>;

export const lfsBatchSchema = z.object({
	objects: z.array(
		z.object({
			oid: lfsPointerSchema.shape.oid,
			actions: z.object({ download: lfsEndpointSchema.optional() }).optional(),
			error: z.object({ message: z.string() }).optional(),
		})
	),
});

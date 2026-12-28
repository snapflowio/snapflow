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
import { int32 } from '../../common/dto/fields/number.field';
import { PROTECTED_ACCESS } from '../constants/protected-access.constants';

export const createProtectedAccessGrantSchema = contract(
	'CreateProtectedAccessGrant',
	z.strictObject({
		sessionLifetimeSeconds: int32
			.min(PROTECTED_ACCESS.minimumSessionLifetimeSeconds)
			.max(PROTECTED_ACCESS.maximumSessionLifetimeSeconds)
			.default(PROTECTED_ACCESS.defaultSessionLifetimeSeconds)
			.meta({
				description:
					'Idle lifetime of the access session. The session slides by this much while it carries requests, up to a fixed absolute lifetime.',
			}),
	})
);

export type CreateProtectedAccessGrantDto = z.output<
	typeof createProtectedAccessGrantSchema
>;

export const protectedAccessGrantSchema = contract(
	'ProtectedAccessGrant',
	z.object({
		token: z.string(),
		backendId: z.uuid(),
		expiresAt: z.iso.datetime(),
		sessionExpiresAt: z.iso.datetime(),
		url: z.url(),
	})
);

export type ProtectedAccessGrantDto = z.input<
	typeof protectedAccessGrantSchema
>;

export const redeemProtectedAccessGrantSchema = contract(
	'RedeemProtectedAccessGrant',
	z.strictObject({
		token: z.string().max(PROTECTED_ACCESS.maximumGrantLength),
		backendId: z.uuid(),
	})
);

export type RedeemProtectedAccessGrantDto = z.output<
	typeof redeemProtectedAccessGrantSchema
>;

export const protectedAccessGrantRedemptionSchema = contract(
	'ProtectedAccessGrantRedemption',
	z.object({
		backendId: z.uuid(),
		workloadId: z.uuid(),
		serviceId: z.uuid().nullable(),
		exposureId: z.uuid(),
		exposureName: z.string(),
		targetPort: int32,
		interactive: z.boolean(),
		sessionId: z.uuid().meta({
			description:
				'Session the Edge reports while it carries requests, so the control plane can renew or revoke it',
		}),
		expiresAt: z.iso.datetime().meta({
			description:
				'Current idle expiry; renewed while the session is in use and authorized',
		}),
		absoluteExpiresAt: z.iso.datetime().meta({
			description: 'Hard expiry the session can never be renewed beyond',
		}),
	})
);

export type ProtectedAccessGrantRedemptionDto = z.input<
	typeof protectedAccessGrantRedemptionSchema
>;

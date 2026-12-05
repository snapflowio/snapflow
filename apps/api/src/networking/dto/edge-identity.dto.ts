/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { SHA256_HEX_LENGTH } from '../../common/constants/digest.constants';
import { positiveInteger } from '../../common/dto/fields/number.field';
import {
	BASE64_URL_PATTERN,
	EDGE_IDENTITY,
	EDGE_KEY_ID_PATTERN,
	MAXIMUM_EDGE_IDENTITY_PUBLIC_KEY_LENGTH,
} from '../constants/edge.constants';
import { NETWORKING_LIMITS } from '../constants/networking.constants';

const edgeIdentityProofShape = {
	issuedAt: offsetDateTime,
	nonce: z
		.string()
		.regex(BASE64_URL_PATTERN)
		.meta({ description: 'Unique unpadded base64url nonce' }),
	signature: z
		.string()
		.regex(BASE64_URL_PATTERN)
		.meta({ description: 'Unpadded base64url Ed25519 signature' }),
	edgeId: z.uuid(),
};

export const completeEdgeEnrollmentSchema = contract(
	'CompleteEdgeEnrollmentDto',
	z.strictObject({
		...edgeIdentityProofShape,
		enrollmentSecret: z
			.string()
			.meta({ description: 'One-time enrollment secret' }),
		identityPublicKey: z
			.string()
			.max(MAXIMUM_EDGE_IDENTITY_PUBLIC_KEY_LENGTH)
			.meta({ description: 'PEM-encoded Ed25519 public identity key' }),
		identityKeyId: z
			.string()
			.max(NETWORKING_LIMITS.maximumIdentityKeyIdLength)
			.regex(EDGE_KEY_ID_PATTERN)
			.meta({
				example: `${EDGE_IDENTITY.keyIdPrefix}${'0'.repeat(SHA256_HEX_LENGTH)}`,
			}),
	})
);

export type CompleteEdgeEnrollmentDto = z.output<
	typeof completeEdgeEnrollmentSchema
>;

export const edgeEnrollmentSchema = contract(
	'EdgeEnrollmentDto',
	z.object({
		edgeId: z.uuid(),
		enrolledAt: z.iso.datetime(),
		credentialGeneration: positiveInteger,
	})
);

export type EdgeEnrollmentDto = z.input<typeof edgeEnrollmentSchema>;

export const createEdgeSessionSchema = contract(
	'CreateEdgeSessionDto',
	z.strictObject(edgeIdentityProofShape)
);

export type CreateEdgeSessionDto = z.output<typeof createEdgeSessionSchema>;

export const edgeSessionSchema = contract(
	'EdgeSessionDto',
	z.object({
		id: z.uuid(),
		token: z
			.string()
			.meta({ description: 'One-time bearer token for this Edge session' }),
		expiresAt: z.iso.datetime(),
		generation: positiveInteger,
	})
);

export type EdgeSessionDto = z.input<typeof edgeSessionSchema>;

export const renewEdgeSessionSchema = contract(
	'RenewEdgeSessionDto',
	z.object({ expiresAt: z.iso.datetime() })
);

export type RenewEdgeSessionDto = z.input<typeof renewEdgeSessionSchema>;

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
import { MINIMUM_POSITIVE_INTEGER } from '../../common/constants/integer.constants';
import { int32 } from '../../common/dto/fields/number.field';
import { sha256Hex } from '../../usage/schemas/machine-usage-envelope.schema';
import { MACHINE_TUNNEL_CERTIFICATE_REQUEST } from '../constants/machine-tunnel.constants';

export const issueMachineTunnelCertificateSchema = contract(
	'IssueMachineTunnelCertificateDto',
	z.strictObject({
		edgeId: z.uuid(),
		bindingId: z.uuid(),
		bindingRevision: int32.min(MINIMUM_POSITIVE_INTEGER),
		bindingDigest: sha256Hex,
		csr: z
			.string()
			.max(MACHINE_TUNNEL_CERTIFICATE_REQUEST.MAXIMUM_LENGTH)
			.regex(MACHINE_TUNNEL_CERTIFICATE_REQUEST.PATTERN)
			.meta({
				description:
					'PEM-encoded PKCS#10 request using an ephemeral Ed25519 key',
			}),
	})
);

export type IssueMachineTunnelCertificateDto = z.output<
	typeof issueMachineTunnelCertificateSchema
>;

export const machineTunnelCertificateSchema = contract(
	'MachineTunnelCertificateDto',
	z.object({
		certificateChain: z.string(),
		expiresAt: z.iso.datetime(),
		spiffeId: z.string(),
	})
);

export type MachineTunnelCertificateDto = z.input<
	typeof machineTunnelCertificateSchema
>;

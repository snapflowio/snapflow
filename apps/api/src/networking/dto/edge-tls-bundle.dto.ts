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

export const edgeTlsBundleSchema = contract(
	'EdgeTlsBundle',
	z.object({
		certificateChain: z.string().meta({
			description: 'PEM certificate chain the edge serves, leaf first',
		}),
		privateKey: z
			.string()
			.meta({ description: 'PEM private key of the certificate' }),
		tunnelClientCa: z.string().meta({
			description: 'PEM root that signs Machine and origin tunnel certificates',
		}),
		originClientCa: z.string().meta({
			description: 'PEM root of the CDN origin-pull client certificate',
		}),
		digest: z.string().meta({
			description:
				'SHA-256 of the bundle, lowercase hex; unchanged content keeps it',
		}),
	})
);

export type EdgeTlsBundleDto = z.input<typeof edgeTlsBundleSchema>;

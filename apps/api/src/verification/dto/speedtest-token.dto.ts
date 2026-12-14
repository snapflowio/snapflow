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

export const speedtestTokenKeySchema = contract(
	'SpeedtestTokenKey',
	z.object({
		keyId: z
			.string()
			.meta({ description: 'Key ID prefixing every token it signed' }),
		publicKey: z
			.string()
			.meta({ description: 'Ed25519 public key as SPKI PEM' }),
	})
);

export type SpeedtestTokenKeyDto = z.input<typeof speedtestTokenKeySchema>;

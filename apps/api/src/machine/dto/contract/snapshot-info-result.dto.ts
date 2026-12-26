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
import { sha256Hex } from '../../../usage/schemas/machine-usage-envelope.schema';

export const snapshotInfoResultSchema = contract(
	'SnapshotInfoResult',
	z.strictObject({
		name: z.string(),
		sizeGB: z.number().nonnegative(),
		hash: sha256Hex,
	})
);

export type SnapshotInfoResult = z.output<typeof snapshotInfoResultSchema>;

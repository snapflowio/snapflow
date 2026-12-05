/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const createSandboxSnapshotSchema = contract(
	'CreateSandboxSnapshot',
	z.strictObject({
		name: safeDisplayString.meta({
			description: 'Name for the new snapshot',
			example: 'my-dev-env-v1',
		}),
	})
);

export type CreateSandboxSnapshotDto = z.output<
	typeof createSandboxSnapshotSchema
>;

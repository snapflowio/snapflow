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
import { positiveInteger } from '../../../common/dto/fields/number.field';

export const sandboxSecretsSchema = contract(
	'SandboxSecrets',
	z.object({
		sandboxId: z.uuid(),
		assignmentGeneration: positiveInteger,
		specGeneration: positiveInteger,
		env: z.record(z.string(), z.string()),
	})
);

export type SandboxSecrets = z.input<typeof sandboxSecretsSchema>;

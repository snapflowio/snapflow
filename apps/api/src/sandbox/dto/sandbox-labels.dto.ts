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
import { boundedRecord } from '../../common/dto/fields/record.field';
import { SANDBOX_LABEL_LIMITS } from '../constants/sandbox.constants';

export const sandboxLabels = boundedRecord(
	z.string().max(SANDBOX_LABEL_LIMITS.maxValueLength),
	SANDBOX_LABEL_LIMITS
);

export const sandboxLabelsSchema = contract(
	'SandboxLabels',
	z.strictObject({
		labels: sandboxLabels.meta({
			description: 'Key-value pairs of labels',
			example: { environment: 'dev', team: 'backend' },
		}),
	})
);

export type SandboxLabelsDto = z.output<typeof sandboxLabelsSchema>;

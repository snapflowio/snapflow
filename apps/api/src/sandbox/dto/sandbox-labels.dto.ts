/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { IsBoundedRecord } from '../../common/validators/is-bounded-record.validator';
import { SANDBOX_LABEL_LIMITS } from '../constants/sandbox.constants';

@ApiSchema({ name: 'SandboxLabels' })
export class SandboxLabelsDto {
	@ApiProperty({
		description: 'Key-value pairs of labels',
		example: { environment: 'dev', team: 'backend' },
		type: 'object',
		additionalProperties: { type: 'string' },
	})
	@IsBoundedRecord(SANDBOX_LABEL_LIMITS)
	labels: { [key: string]: string };
}

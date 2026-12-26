/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { logStreamSchema } from '@snapflow/schemas/log/enums/log-stream.enum';
import * as z from 'zod';
import { int64 } from '../../common/dto/fields/number.field';

export const logLineSchema = contract(
	'LogLine',
	z.object({
		id: z.string().meta({
			description:
				'Identifies the line. Reading the same log again returns the same id.',
		}),
		seq: int64,
		time: z.iso.datetime(),
		container: z.string(),
		stream: logStreamSchema,
		text: z.string(),
	})
);

export type LogLineDto = z.input<typeof logLineSchema>;

export const logLinesSchema = contract(
	'LogLines',
	z.object({ lines: z.array(logLineSchema) })
);

export type LogLinesDto = z.input<typeof logLinesSchema>;

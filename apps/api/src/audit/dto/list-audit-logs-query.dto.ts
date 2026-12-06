/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { dateTimeCodec } from '@snapflow/schemas/common/fields/date-time.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import * as z from 'zod';

export const listAuditLogsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	from: dateTimeCodec
		.optional()
		.meta({ description: 'From date (ISO 8601 format)' }),
	to: dateTimeCodec
		.optional()
		.meta({ description: 'To date (ISO 8601 format)' }),
});

export type ListAuditLogsQueryDto = z.output<typeof listAuditLogsQuerySchema>;

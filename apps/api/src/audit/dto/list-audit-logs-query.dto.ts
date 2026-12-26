/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { auditOriginSchema } from '@snapflow/schemas/audit/enums/audit-origin.enum';
import { auditTargetSchema } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { dateTimeCodec } from '@snapflow/schemas/common/fields/date-time.field';
import {
	queryArray,
	searchQuery,
} from '@snapflow/schemas/common/fields/query.field';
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
	actorIds: queryArray(z.string().nonempty()).meta({
		description: 'Users or machines that acted',
	}),
	credentialIds: queryArray(z.string().nonempty()).meta({
		description: 'API keys or sessions the events were made with',
	}),
	targetTypes: queryArray(auditTargetSchema).meta({
		description: 'Kinds of resources the events changed',
	}),
	origins: queryArray(auditOriginSchema).meta({
		description: 'Where the events came from',
	}),
	query: searchQuery(
		'Words to find in the action, the actor, the resource or the error'
	),
});

export type ListAuditLogsQueryDto = z.output<typeof listAuditLogsQuerySchema>;

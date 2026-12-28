/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { queryBoolean } from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import * as z from 'zod';

export const listSandboxForksQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	includeDestroyed: queryBoolean(),
});

export type ListSandboxForksQueryDto = z.output<
	typeof listSandboxForksQuerySchema
>;

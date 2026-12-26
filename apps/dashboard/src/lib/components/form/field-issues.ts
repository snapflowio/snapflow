/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type * as z from 'zod';

export function addFieldIssue(
	context: z.RefinementCtx,
	path: string,
	field: z.ZodType,
	value: unknown
): void {
	const issue = field.safeParse(value).error?.issues[0];
	if (issue) {
		context.addIssue({ code: 'custom', path: [path], message: issue.message });
	}
}

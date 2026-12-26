/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';

export const TRANSACTION_PARAM = 'id';
export const ACCOUNT_CHANGES_PARAM = 'changes';
const ACCOUNT_CHANGES_ON = String(true);

export const transactionsSearchSchema = z.object({
	[ACCOUNT_CHANGES_PARAM]: z
		.string()
		.optional()
		.transform((value) => value === ACCOUNT_CHANGES_ON)
		.catch(false),
});

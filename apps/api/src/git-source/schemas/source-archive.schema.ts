/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { BUILD_CONTEXT_HASH_PATTERN } from '../../object-storage/constants/build-context.constants';

export const fetchedArchiveSchema = z.object({
	hash: z.string().regex(BUILD_CONTEXT_HASH_PATTERN),
	subject: z.string(),
});

export type FetchedArchive = z.output<typeof fetchedArchiveSchema>;

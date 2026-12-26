/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GIT_COMMIT_PATTERN } from '@snapflow/schemas/git-provider/constants/git-provider.constants';
import * as z from 'zod';

const NULL_CHARACTER = '\0';

export const payloadText = z
	.string()
	.transform((value) => value.replaceAll(NULL_CHARACTER, ''));

export const webhookRepositorySchema = z.object({
	id: z.int(),
	full_name: payloadText.pipe(z.string().regex(/^[^/]+\/[^/]+$/)),
});

export type WebhookRepository = z.output<typeof webhookRepositorySchema>;

export const commitId = z.string().regex(GIT_COMMIT_PATTERN);

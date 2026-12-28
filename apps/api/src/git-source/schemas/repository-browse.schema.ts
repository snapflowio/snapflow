/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';

export const repositoryBrowseRequestSchema = z.object({
	id: z.uuid(),
	organizationId: z.uuid(),
	sshKeyId: z.uuid().nullable(),
	url: z.string(),
	commit: z.string(),
	filePath: z.string().optional(),
	expiresAt: z.number(),
});

export type RepositoryBrowseRequest = z.output<
	typeof repositoryBrowseRequestSchema
>;

export const repositoryBrowseOutcomeSchema = z.object({
	failure: z.string().nullable(),
});

export type RepositoryBrowseOutcome = z.output<
	typeof repositoryBrowseOutcomeSchema
>;

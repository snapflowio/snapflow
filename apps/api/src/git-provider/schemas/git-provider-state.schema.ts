/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';

export enum GitProviderStatePurpose {
	GITHUB_MANIFEST = 'github_manifest',
	GITHUB_INSTALL = 'github_install',
	OAUTH = 'oauth',
}

const owner = {
	organizationId: z.uuid(),
	userId: z.string(),
	sessionId: z.string(),
	providerId: z.uuid(),
};

export const gitProviderStateSchema = z.discriminatedUnion('purpose', [
	z.strictObject({
		...owner,
		purpose: z.literal(GitProviderStatePurpose.GITHUB_MANIFEST),
		name: z.string().nullable(),
		url: z.string(),
		sharedWithOrganization: z.boolean(),
	}),
	z.strictObject({
		...owner,
		purpose: z.literal(GitProviderStatePurpose.GITHUB_INSTALL),
	}),
	z.strictObject({
		...owner,
		purpose: z.literal(GitProviderStatePurpose.OAUTH),
		codeVerifier: z.string(),
	}),
]);

export type GitProviderState = z.output<typeof gitProviderStateSchema>;

export type GitProviderStateOf<Purpose extends GitProviderStatePurpose> =
	Extract<GitProviderState, { purpose: Purpose }>;

export type GitProviderStateInput = {
	[Purpose in GitProviderStatePurpose]: Omit<
		GitProviderStateOf<Purpose>,
		'organizationId' | 'userId' | 'sessionId'
	>;
}[GitProviderStatePurpose];

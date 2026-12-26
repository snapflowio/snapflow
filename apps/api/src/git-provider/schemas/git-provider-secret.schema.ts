/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';

export const githubAppCredentialsSchema = z.strictObject({
	privateKey: z.string().min(1),
	webhookSecret: z.string().min(1),
});

export type GithubAppCredentials = z.output<typeof githubAppCredentialsSchema>;

export const gitProviderTokensSchema = z.strictObject({
	accessToken: z.string().min(1),
	refreshToken: z.string().min(1),
});

export type GitProviderTokens = z.output<typeof gitProviderTokensSchema>;

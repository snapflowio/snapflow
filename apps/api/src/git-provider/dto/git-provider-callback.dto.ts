/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';

const MAXIMUM_PARAMETER_LENGTH = 2_048;

const parameter = z.string().min(1).max(MAXIMUM_PARAMETER_LENGTH);

export const oauthCallbackQuerySchema = z.object({
	state: parameter,
	code: parameter.optional(),
	error: parameter.optional(),
	iss: parameter.optional(),
});

export type OauthCallbackQuery = z.output<typeof oauthCallbackQuerySchema>;

export const githubCreatedQuerySchema = z.object({
	state: parameter,
	code: parameter,
});

export type GithubCreatedQuery = z.output<typeof githubCreatedQuerySchema>;

export const githubInstalledQuerySchema = z.object({
	state: parameter.optional(),
	installation_id: z.coerce.number().int().positive().optional(),
	setup_action: parameter.optional(),
});

export type GithubInstalledQuery = z.output<typeof githubInstalledQuerySchema>;

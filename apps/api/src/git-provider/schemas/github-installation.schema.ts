/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';

export enum GithubInstallationAction {
	CREATED = 'created',
	DELETED = 'deleted',
	SUSPEND = 'suspend',
	UNSUSPEND = 'unsuspend',
}

export const githubInstallationEventSchema = z.object({
	action: z.string(),
	installation: z.object({
		id: z.int().positive(),
		account: z.object({ login: z.string().optional() }).nullish(),
		html_url: z.url(),
	}),
});

export type GithubInstallationEvent = z.output<
	typeof githubInstallationEventSchema
>;

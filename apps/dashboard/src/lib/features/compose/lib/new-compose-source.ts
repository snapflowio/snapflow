/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ComposeSourceType } from '@snapflow/api-client';

export const NEW_COMPOSE_SOURCES = {
	[ComposeSourceType.Raw]: {
		title: 'Compose file',
		source: 'Written in the dashboard',
		description: 'Paste a docker-compose.yml and run all of its containers.',
	},
	[ComposeSourceType.Github]: {
		title: 'Compose from git',
		source: 'GitHub, GitLab or any git server',
		description: 'Deploy the Compose file of a public or private repository.',
	},
} as const;

export type NewComposeSource = keyof typeof NEW_COMPOSE_SOURCES;

export function isNewComposeSource(value: string): value is NewComposeSource {
	return Object.hasOwn(NEW_COMPOSE_SOURCES, value);
}

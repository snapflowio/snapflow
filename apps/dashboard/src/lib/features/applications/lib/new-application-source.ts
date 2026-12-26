/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApplicationSourceType } from '@snapflow/api-client';

export const NEW_APPLICATION_SOURCES = {
	[ApplicationSourceType.Github]: {
		title: 'Git repository',
		source: 'GitHub, GitLab or any git server',
		description: 'Build and deploy a branch of a public or private repository.',
	},
	[ApplicationSourceType.Dockerfile]: {
		title: 'Dockerfile',
		source: 'Written in the dashboard',
		description: 'Build an image from a Dockerfile without a repository.',
	},
	[ApplicationSourceType.Drop]: {
		title: 'Zip file',
		source: 'Uploaded from your computer',
		description: 'Upload the files of an application and build them.',
	},
} as const;

export type NewApplicationSource = keyof typeof NEW_APPLICATION_SOURCES;

export function isNewApplicationSource(
	value: string
): value is NewApplicationSource {
	return Object.hasOwn(NEW_APPLICATION_SOURCES, value);
}

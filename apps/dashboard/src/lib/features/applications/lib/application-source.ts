/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Application, ApplicationSourceType } from '@snapflow/api-client';
import * as z from 'zod';
import Docker from '#lib/components/icons/docker.svelte';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import {
	GIT_SOURCE_ICON,
	GIT_SOURCE_LABEL,
	GIT_SOURCE_ORDER,
	SOURCE_PARAM,
} from '#lib/features/git-sources/lib/git-source.ts';
import type { SourceCardState } from '#lib/features/services/lib/service-source.ts';
import FileCode from '~icons/keyline-icons/file-code-two-tone';
import FileZip from '~icons/keyline-icons/file-zip-two-tone';

export interface SourceCardProps extends SourceCardState {
	application: Application;
}

export const SOURCE_LABEL: Readonly<Record<ApplicationSourceType, string>> = {
	...GIT_SOURCE_LABEL,
	[ApplicationSourceType.Dockerfile]: 'Dockerfile',
	[ApplicationSourceType.Docker]: 'Docker image',
	[ApplicationSourceType.Drop]: 'Zip file',
};

const SOURCE_ICON: Readonly<Record<ApplicationSourceType, IconComponent>> = {
	...GIT_SOURCE_ICON,
	[ApplicationSourceType.Dockerfile]: FileCode,
	[ApplicationSourceType.Docker]: Docker,
	[ApplicationSourceType.Drop]: FileZip,
};

const SOURCE_ORDER = [
	...GIT_SOURCE_ORDER,
	ApplicationSourceType.Docker,
	ApplicationSourceType.Dockerfile,
	ApplicationSourceType.Drop,
] as const;

export const SOURCE_OPTIONS = SOURCE_ORDER.map((value) => ({
	value,
	title: SOURCE_LABEL[value],
	icon: SOURCE_ICON[value],
}));

export const applicationSourceSearchSchema = z.object({
	[SOURCE_PARAM]: z.enum(ApplicationSourceType).optional().catch(undefined),
});

export function savedSourceLabel(application: Application): string | null {
	const { sourceType } = application;
	return hasSavedSource(application, sourceType)
		? SOURCE_LABEL[sourceType]
		: null;
}

function hasSavedSource(
	application: Application,
	source: ApplicationSourceType
): boolean {
	switch (source) {
		case ApplicationSourceType.Docker:
			return application.dockerImage !== null;
		case ApplicationSourceType.Dockerfile:
			return application.dockerfileContent !== null;
		default:
			return application[source] !== null;
	}
}

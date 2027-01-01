/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ApiErrorCode,
	ApplicationSourceType,
	ComposeSourceType,
	RepositoryFileUnavailable,
	type ServicePatch,
	ServicePatchType,
} from '@snapflow/api-client';
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { REPOSITORY_BROWSE_LIMITS } from '@snapflow/schemas/service/constants/repository-browse.constants';
import * as z from 'zod';
import type { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import Docker from '#lib/components/icons/docker.svelte';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import type { GitSourceService } from '#lib/features/git-sources/lib/git-source.ts';
import { deleteRecordCopy } from '#lib/features/services/lib/forms/advanced-forms.ts';
import FileCode from '~icons/keyline-icons/file-code-two-tone';

export const PatchView = { Files: 'files' } as const;

export const patchesSearchSchema = z.object({
	view: z.enum(PatchView).optional().catch(undefined),
	file: z.string().optional().catch(undefined),
});

export const PATCH_TYPE_LABEL: Readonly<Record<ServicePatchType, string>> = {
	[ServicePatchType.Create]: 'Create',
	[ServicePatchType.Update]: 'Update',
	[ServicePatchType.Delete]: 'Delete',
};

export const PATCH_TYPE_BADGE: Readonly<
	Record<ServicePatchType, BadgeVariant>
> = {
	[ServicePatchType.Create]: 'success',
	[ServicePatchType.Update]: 'warning',
	[ServicePatchType.Delete]: 'error',
};

export const FILE_UNAVAILABLE_MESSAGE: Readonly<
	Record<RepositoryFileUnavailable, string>
> = {
	[RepositoryFileUnavailable.Permission]:
		"You can't see file contents because your role can't read environment variables. You can still mark this file for deletion.",
	[RepositoryFileUnavailable.Missing]:
		'The repository does not have this file anymore.',
	[RepositoryFileUnavailable.NotAFile]:
		"This is a link, not a regular file, so it can't be edited here.",
	[RepositoryFileUnavailable.TooLarge]: `This file is larger than ${formatBytes(REPOSITORY_BROWSE_LIMITS.MAXIMUM_FILE_BYTES)}, so it can't be edited here.`,
	[RepositoryFileUnavailable.Binary]: "Binary files can't be edited here.",
};

const CONFLICT_TITLE: ReadonlyMap<string | null, string> = new Map([
	[
		ApiErrorCode.ServicePatchPathTaken,
		'Somebody already added a patch for this file.',
	],
	[
		ApiErrorCode.ServicePatchContentChanged,
		'Somebody changed this patch after you opened it.',
	],
	[ApiErrorCode.ServicePatchNotFound, 'Somebody deleted this patch.'],
]);

export function patchConflictTitle({
	code,
}: SnapflowError): string | undefined {
	return CONFLICT_TITLE.get(code);
}

interface UnpatchableSource {
	readonly icon: IconComponent;
	readonly description: string;
}

const UNPATCHABLE_SOURCES: ReadonlyMap<
	GitSourceService['sourceType'],
	UnpatchableSource
> = new Map([
	[
		ApplicationSourceType.Docker,
		{
			icon: Docker,
			description:
				'This application runs a Docker image, so there is no build to patch. Deploy it from a git repository, a Dockerfile or a zip file to use patches.',
		},
	],
	[
		ComposeSourceType.Raw,
		{
			icon: FileCode,
			description:
				'This project uses a Compose file written in the dashboard, so you can change that file directly. Deploy it from a git repository to use patches.',
		},
	],
]);

export function unpatchableSource({
	sourceType,
}: Pick<GitSourceService, 'sourceType'>): UnpatchableSource | undefined {
	return UNPATCHABLE_SOURCES.get(sourceType);
}

export function patchName({ filePath }: ServicePatch): string {
	return filePath;
}

export function deletePatchCopy(patch: ServicePatch): ConfirmCopy {
	return deleteRecordCopy(
		'patch',
		patch.filePath,
		patch.type === ServicePatchType.Create
			? 'The next deploy builds without this file.'
			: 'The next deploy uses the file from your source.'
	);
}

export function markForDeletionCopy(filePath: string): ConfirmCopy {
	return {
		title: 'Mark for deletion',
		text: [
			'Delete ',
			{ text: filePath, bold: true },
			' before each build? ',
			{ text: 'Your changes to this file are lost.', error: true },
		],
		confirmLabel: 'Mark for deletion',
	};
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { repositoryEntryTypeSchema } from '@snapflow/schemas/service/enums/repository-entry-type.enum';
import { repositoryFileUnavailableSchema } from '@snapflow/schemas/service/enums/repository-file-unavailable.enum';
import {
	normalizedPatchPath,
	patchPathIssue,
} from '@snapflow/schemas/service/utils/patch-path.util';
import * as z from 'zod';
import {
	servicePatchSchema,
	toServicePatchDto,
} from '../../service/dto/service-patch.dto';
import type {
	BrowsedDirectory,
	BrowsedFile,
} from '../types/repository-browser.types';

const TRAILING_SLASHES = /\/+$/;

const commit = z.string().meta({
	description: 'Commit the repository was read at',
});

export const repositoryTreeQuerySchema = z.strictObject({
	path: z
		.string()
		.overwrite((value) => value.replace(TRAILING_SLASHES, ''))
		.superRefine((value, context) => {
			const message = value ? patchPathIssue(value) : null;
			if (message) context.addIssue({ code: 'custom', message });
		})
		.overwrite((value) => value && normalizedPatchPath(value))
		.default('')
		.meta({
			description:
				'Directory to list, relative to the root of the repository; empty lists the root',
			example: 'src',
		}),
});

export type RepositoryTreeQuery = z.output<typeof repositoryTreeQuerySchema>;

export const repositoryFileQuerySchema = z.strictObject({
	path: z
		.string()
		.superRefine((value, context) => {
			const message = patchPathIssue(value);
			if (message) context.addIssue({ code: 'custom', message });
		})
		.overwrite(normalizedPatchPath)
		.meta({
			description: 'File to read, relative to the root of the repository',
			example: 'src/config.json',
		}),
});

export type RepositoryFileQuery = z.output<typeof repositoryFileQuerySchema>;

export const repositoryDirectorySchema = contract(
	'RepositoryDirectory',
	z.object({
		commit,
		path: z.string(),
		entries: z
			.array(
				contract(
					'RepositoryDirectoryEntry',
					z.object({
						name: z.string(),
						path: z.string(),
						type: repositoryEntryTypeSchema,
						size: z.int().nullable().meta({
							description:
								'Size of a file in bytes; null when the git server does not report it',
						}),
					})
				)
			)
			.meta({ description: 'Directories first, then by name' }),
		truncated: z.boolean().meta({
			description: 'Whether the directory has more entries than listed',
		}),
	})
);

export type RepositoryDirectoryDto = z.input<typeof repositoryDirectorySchema>;

export const repositoryFileSchema = contract(
	'RepositoryFile',
	z.object({
		commit: commit.nullable(),
		path: z.string(),
		size: z.int().nullable(),
		content: z.string().nullable().meta({
			description:
				'Content of the file in the repository, without its patch; null when it is unavailable',
		}),
		unavailable: repositoryFileUnavailableSchema.nullable(),
		patch: servicePatchSchema.nullable().meta({
			description: 'Patch the service has for this file',
		}),
	})
);

export type RepositoryFileDto = z.input<typeof repositoryFileSchema>;

export function toRepositoryDirectoryDto({
	commit,
	path,
	entries,
	truncated,
}: BrowsedDirectory): RepositoryDirectoryDto {
	return {
		commit,
		path,
		entries: entries.map(({ name, type, size }) => ({
			name,
			path: path ? `${path}/${name}` : name,
			type,
			size,
		})),
		truncated,
	};
}

export function toRepositoryFileDto(
	{ patch, ...file }: BrowsedFile,
	contentReadable: boolean
): RepositoryFileDto {
	return {
		...file,
		patch: patch && toServicePatchDto(patch, contentReadable),
	};
}

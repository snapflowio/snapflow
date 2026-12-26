/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import {
	PROJECT_FILE_EXTENSION,
	PROJECT_FILE_MAX_BYTES,
	PROJECT_PASSPHRASE_MIN_LENGTH,
} from '@snapflow/schemas/project/constants/project-transfer.constants';
import * as z from 'zod';
import type { OrganizationPermission } from '#lib/features/organizations/lib/organization-permission.ts';
import { randomAlphanumeric } from '#lib/utils/random.ts';

const GENERATED_PASSPHRASE_LENGTH = 32;
const FILE_REQUIRED_MESSAGE = `Choose a ${PROJECT_FILE_EXTENSION} file`;

export const EXPORT_PROJECT_PERMISSIONS: readonly OrganizationPermission[] = [
	{ projects: ['read'] },
	{ services: ['read'] },
	{ env_vars: ['read'] },
];

export const IMPORT_PROJECT_PERMISSIONS: readonly OrganizationPermission[] = [
	{ projects: ['write'] },
	{ environments: ['write'] },
	{ services: ['write'] },
	{ env_vars: ['write'] },
	{ domains: ['write'] },
];

export const exportProjectFormSchema = z
	.object({
		passphrase: z
			.string()
			.min(
				PROJECT_PASSPHRASE_MIN_LENGTH,
				`Use at least ${PROJECT_PASSPHRASE_MIN_LENGTH} characters`
			),
		confirmation: z.string(),
	})
	.refine(({ passphrase, confirmation }) => passphrase === confirmation, {
		path: ['confirmation'],
		message: 'The passphrases do not match',
	});

export const importProjectFormSchema = z.object({
	file: z
		.instanceof(File)
		.nullable()
		.refine(
			(file) => file?.name.toLowerCase().endsWith(PROJECT_FILE_EXTENSION),
			FILE_REQUIRED_MESSAGE
		)
		.refine(
			(file) => !file || file.size <= PROJECT_FILE_MAX_BYTES,
			`The file can be at most ${formatBytes(PROJECT_FILE_MAX_BYTES)}`
		),
	passphrase: z.string().nonempty('Enter the passphrase of the file'),
});

export function generatePassphrase(): string {
	return randomAlphanumeric(GENERATED_PASSPHRASE_LENGTH);
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SERVICE_PATCH_MESSAGES } from '@snapflow/schemas/service/constants/service-patch.constants';
import {
	normalizedPatchPath,
	patchPathIssue,
} from '@snapflow/schemas/service/utils/patch-path.util';
import * as z from 'zod';

export const PATH_SEPARATOR = '/';

export function parentPath(path: string): string {
	return path.slice(0, Math.max(0, path.lastIndexOf(PATH_SEPARATOR)));
}

export function ancestorPaths(path: string): string[] {
	const parent = parentPath(path);
	return parent ? [...ancestorPaths(parent), parent] : [];
}

export function patchFileFormSchema(isDirectory: (path: string) => boolean) {
	return z.object({
		filePath: z
			.string()
			.trim()
			.superRefine((value, context) => {
				const message =
					patchPathIssue(value) ??
					(isDirectory(normalizedPatchPath(value))
						? SERVICE_PATCH_MESSAGES.PATH_DIRECTORY
						: null);
				if (message) context.addIssue({ code: 'custom', message });
			})
			.overwrite(normalizedPatchPath),
	});
}

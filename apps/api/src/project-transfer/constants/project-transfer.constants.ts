/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PROJECT_FILE_MAX_BYTES } from '@snapflow/schemas/project/constants/project-transfer.constants';

export const PROJECT_TRANSFER_ROUTE = {
	EXPORT: 'projects/:projectId/export',
	PREVIEW: 'projects/import/preview',
	IMPORT: 'projects/import',
} as const;

const REQUEST_ENVELOPE_BYTES = 16 * 1_024;

export const PROJECT_IMPORT_BODY_LIMIT =
	PROJECT_FILE_MAX_BYTES + REQUEST_ENVELOPE_BYTES;

export const PROJECT_FILE = {
	FORMAT: 'snapflow-project',
	VERSION: 1,
} as const;

export const PROJECT_FILE_ENCRYPTION = {
	SALT_BYTES: 16,
	SCRYPT: { N: 32_768, r: 8, p: 1, maxmem: 64 * 1_024 * 1_024 },
} as const;

export const PROJECT_TRANSFER_LIMITS = {
	ENVIRONMENTS: 50,
	SERVICES: 100,
	CONTENT_BYTES: 4 * 1_024 * 1_024,
} as const;

export const IMPORTED_PROJECT_PREFIX = 'imported-';

export const PROJECT_TRANSFER_WARNING = {
	repositoryNotIncluded: (
		service: string,
		repository: string,
		branch: string
	) =>
		`"${service}" deploys ${repository} (branch ${branch}). Connect the repository again after the import.`,
	archiveNotIncluded: (service: string) =>
		`"${service}" deploys an uploaded zip file. Upload it again after the import.`,
	machineNotIncluded: (name: string) =>
		`"${name}" is set to run on a chosen machine. It uses automatic placement after the import.`,
	domainDisabled: (host: string, service: string) =>
		`${host} is already in use. It was added to "${service}" but switched off.`,
	domainSkipped: (host: string, service: string, reason: string) =>
		`${host} was not added to "${service}": ${reason}`,
	portChanged: (port: number, service: string, replacement: number) =>
		`Public port ${port} is taken. "${service}" uses ${replacement} instead.`,
} as const;

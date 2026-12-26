/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DeploymentStatus,
	type DomainListItem,
	DomainVerificationState,
} from '@snapflow/api-client';
import * as z from 'zod';
import { BackupKind, type ListedBackup } from '#lib/api/backups.ts';
import { DOMAIN_STATE } from '#lib/features/domains/lib/domain-form.ts';
import {
	ServicePage,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';

const BACKUP_PAGE: Readonly<Record<BackupKind, ServicePage>> = {
	[BackupKind.Database]: ServicePage.Backups,
	[BackupKind.Volume]: ServicePage.VolumeBackups,
};

const BACKUP_KIND_LABEL: Readonly<Record<BackupKind, string>> = {
	[BackupKind.Database]: 'Database',
	[BackupKind.Volume]: 'Volume',
};

export const DOMAIN_STATE_OPTIONS = Object.values(DomainVerificationState).map(
	(state) => ({ value: state, label: DOMAIN_STATE[state].label })
);

export const BACKUP_KIND_OPTIONS = Object.values(BackupKind).map((kind) => ({
	value: kind,
	label: BACKUP_KIND_LABEL[kind],
}));

export const domainStatesSchema = searchParamArray(
	z.enum(DomainVerificationState)
).catch([]);
export const backupKindsSchema = searchParamArray(z.enum(BackupKind)).catch([]);
export const runStatusesSchema = searchParamArray(
	z.enum(DeploymentStatus)
).catch([]);

export const domainsOverviewSchema = z.object({
	search: z.string().catch(''),
	project: searchParamArray(z.string()).catch([]),
	state: domainStatesSchema,
});

export const backupsOverviewSchema = z.object({
	search: z.string().catch(''),
	project: searchParamArray(z.string()).catch([]),
	kind: backupKindsSchema,
	run: runStatusesSchema,
});

export function domainPageHref({ service }: DomainListItem): string {
	return servicePageHref(service, service.projectId, ServicePage.Domains);
}

export function backupPageHref({ kind, service }: ListedBackup): string {
	return servicePageHref(service, service.projectId, BACKUP_PAGE[kind]);
}

export function backupKindLabel(kind: BackupKind): string {
	return BACKUP_KIND_LABEL[kind];
}

export function backupTitle(backup: ListedBackup): string {
	return backup.kind === BackupKind.Database
		? backup.customName || backup.databaseName
		: backup.name;
}

export function backupSource(backup: ListedBackup): string {
	return backup.kind === BackupKind.Database
		? backup.databaseName
		: backup.volumeName;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ServiceChange,
	ServiceChangeType,
	ServiceConfigurationField,
} from '@snapflow/api-client';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';

const NAMED_CHANGES = 3;
const NAME_SEPARATOR = ', ';

const FIELD_LABEL: Readonly<Record<ServiceConfigurationField, string>> = {
	[ServiceConfigurationField.SourceType]: 'Source',
	[ServiceConfigurationField.DockerImage]: 'Docker image',
	[ServiceConfigurationField.RegistryUrl]: 'Registry URL',
	[ServiceConfigurationField.RegistryUsername]: 'Registry username',
	[ServiceConfigurationField.RegistryPassword]: 'Registry password',
	[ServiceConfigurationField.GitProvider]: 'Git provider',
	[ServiceConfigurationField.GitRepository]: 'Repository',
	[ServiceConfigurationField.GitUrl]: 'Repository URL',
	[ServiceConfigurationField.GitSshKey]: 'SSH key',
	[ServiceConfigurationField.GitBranch]: 'Branch',
	[ServiceConfigurationField.GitSubmodules]: 'Submodules',
	[ServiceConfigurationField.GitLfs]: 'Git LFS',
	[ServiceConfigurationField.DockerfileContent]: 'Dockerfile',
	[ServiceConfigurationField.DropArchive]: 'Zip file',
	[ServiceConfigurationField.ComposeFile]: 'Compose file',
	[ServiceConfigurationField.ComposePath]: 'Compose file path',
	[ServiceConfigurationField.Patches]: 'Patch',
	[ServiceConfigurationField.BuildType]: 'Build type',
	[ServiceConfigurationField.BuildPath]: 'Build path',
	[ServiceConfigurationField.DockerfilePath]: 'Dockerfile path',
	[ServiceConfigurationField.DockerContextPath]: 'Docker context path',
	[ServiceConfigurationField.DockerBuildStage]: 'Docker build stage',
	[ServiceConfigurationField.PublishDirectory]: 'Publish directory',
	[ServiceConfigurationField.StaticSpa]: 'Single page app',
	[ServiceConfigurationField.CreateEnvFile]: 'Environment file',
	[ServiceConfigurationField.BuildArgs]: 'Build argument',
	[ServiceConfigurationField.BuildSecrets]: 'Build secret',
	[ServiceConfigurationField.PreDeployCommand]: 'Pre-deployment command',
	[ServiceConfigurationField.PostDeployCommand]: 'Post-deployment command',
	[ServiceConfigurationField.Command]: 'Command',
	[ServiceConfigurationField.Args]: 'Arguments',
	[ServiceConfigurationField.Env]: 'Variable',
	[ServiceConfigurationField.Mounts]: 'Mount',
	[ServiceConfigurationField.HealthCheck]: 'Health check',
	[ServiceConfigurationField.RestartPolicy]: 'Restart policy',
	[ServiceConfigurationField.StopGracePeriodSeconds]: 'Stop grace period',
	[ServiceConfigurationField.ShmSizeBytes]: 'Shared memory',
	[ServiceConfigurationField.Ulimits]: 'Ulimits',
	[ServiceConfigurationField.Cpu]: 'CPU',
	[ServiceConfigurationField.CpuClass]: 'CPU type',
	[ServiceConfigurationField.MemoryGiB]: 'Memory',
	[ServiceConfigurationField.DiskGiB]: 'Disk',
	[ServiceConfigurationField.Gpu]: 'GPU',
	[ServiceConfigurationField.GpuType]: 'GPU model',
	[ServiceConfigurationField.Interruptible]: 'Rental type',
	[ServiceConfigurationField.Replicas]: 'Replicas',
	[ServiceConfigurationField.DeployTarget]: 'Deploy target',
	[ServiceConfigurationField.MachineId]: 'Machine',
};

export const CHANGE_TYPE_LABEL: Readonly<Record<ServiceChangeType, string>> = {
	[ServiceChangeType.Added]: 'Added',
	[ServiceChangeType.Changed]: 'Changed',
	[ServiceChangeType.Removed]: 'Removed',
};

export const CHANGE_TYPE_BADGE: Readonly<
	Record<ServiceChangeType, BadgeVariant>
> = {
	[ServiceChangeType.Added]: 'success',
	[ServiceChangeType.Changed]: 'warning',
	[ServiceChangeType.Removed]: 'error',
};

export function changeFieldLabel({ field }: ServiceChange): string {
	return FIELD_LABEL[field];
}

export function changeId({ field, key }: ServiceChange): string {
	return JSON.stringify([field, key]);
}

export function changesSummary(changes: readonly ServiceChange[]): string {
	const names = changes
		.slice(0, NAMED_CHANGES)
		.map((change) =>
			change.key
				? `${changeFieldLabel(change)} ${change.key}`
				: changeFieldLabel(change)
		);
	const rest = changes.length - names.length;
	return rest > 0
		? `${names.join(NAME_SEPARATOR)} and ${rest} more`
		: names.join(NAME_SEPARATOR);
}

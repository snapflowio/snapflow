/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ServiceChangeType } from '@snapflow/schemas/service/enums/service-change-type.enum';
import { ServiceConfigurationField } from '@snapflow/schemas/service/enums/service-configuration-field.enum';
import { canonicalJsonDigest } from '../../common/utils/canonical-json.util';
import type { ServiceChangeDto } from '../dto/service-changes.dto';
import type { Service } from '../entities/service.entity';
import type {
	ServiceConfiguration,
	ServiceConfigurationEntry,
} from '../schemas/service-configuration.schema';
import type { OpenedServiceMount } from '../types/service-mount.types';

type ServiceSettings = Readonly<
	Partial<Record<ServiceConfigurationField, unknown>>
>;

const DEPLOYMENT_FIELDS: ReadonlySet<ServiceConfigurationField> = new Set([
	ServiceConfigurationField.SOURCE_TYPE,
	ServiceConfigurationField.DOCKER_IMAGE,
	ServiceConfigurationField.REGISTRY_URL,
	ServiceConfigurationField.REGISTRY_USERNAME,
	ServiceConfigurationField.REGISTRY_PASSWORD,
	ServiceConfigurationField.GIT_PROVIDER,
	ServiceConfigurationField.GIT_REPOSITORY,
	ServiceConfigurationField.GIT_URL,
	ServiceConfigurationField.GIT_SSH_KEY,
	ServiceConfigurationField.GIT_BRANCH,
	ServiceConfigurationField.GIT_SUBMODULES,
	ServiceConfigurationField.GIT_LFS,
	ServiceConfigurationField.DOCKERFILE_CONTENT,
	ServiceConfigurationField.DROP_ARCHIVE,
	ServiceConfigurationField.COMPOSE_FILE,
	ServiceConfigurationField.COMPOSE_PATH,
	ServiceConfigurationField.PATCHES,
	ServiceConfigurationField.BUILD_TYPE,
	ServiceConfigurationField.BUILD_PATH,
	ServiceConfigurationField.DOCKERFILE_PATH,
	ServiceConfigurationField.DOCKER_CONTEXT_PATH,
	ServiceConfigurationField.DOCKER_BUILD_STAGE,
	ServiceConfigurationField.PUBLISH_DIRECTORY,
	ServiceConfigurationField.STATIC_SPA,
	ServiceConfigurationField.CREATE_ENV_FILE,
	ServiceConfigurationField.BUILD_ARGS,
	ServiceConfigurationField.BUILD_SECRETS,
	ServiceConfigurationField.PRE_DEPLOY_COMMAND,
	ServiceConfigurationField.POST_DEPLOY_COMMAND,
]);

const FIELD_ORDER: ReadonlyMap<ServiceConfigurationField, number> = new Map(
	Object.values(ServiceConfigurationField).map((field, index) => [field, index])
);

export function settingEntries(
	settings: ServiceSettings
): ServiceConfigurationEntry[] {
	return Object.values(ServiceConfigurationField).flatMap((field) => {
		const value = settings[field];
		return value === undefined || value === null
			? []
			: [{ field, key: null, digest: canonicalJsonDigest(value) }];
	});
}

export function keyedEntries(
	field: ServiceConfigurationField,
	values: ReadonlyMap<string, unknown>
): ServiceConfigurationEntry[] {
	return [...values].map(([key, value]) => ({
		field,
		key,
		digest: canonicalJsonDigest(value),
	}));
}

function mountsByPath(
	mounts: readonly OpenedServiceMount[]
): ReadonlyMap<string, unknown> {
	const mounted = new Map<string, unknown[]>();
	for (const { mountPath, type, volumeName, content } of mounts) {
		mounted.set(mountPath, [
			...(mounted.get(mountPath) ?? []),
			{ type, volumeName, content },
		]);
	}
	return mounted;
}

export function runtimeEntries(
	service: Service,
	env: ReadonlyMap<string, unknown>,
	mounts: readonly OpenedServiceMount[]
): ServiceConfigurationEntry[] {
	return [
		...settingEntries({
			[ServiceConfigurationField.COMMAND]: service.command?.trim() || null,
			[ServiceConfigurationField.ARGS]: service.args?.length
				? service.args
				: null,
			[ServiceConfigurationField.HEALTH_CHECK]: service.healthCheck,
			[ServiceConfigurationField.RESTART_POLICY]: service.restartPolicy,
			[ServiceConfigurationField.STOP_GRACE_PERIOD_SECONDS]:
				service.stopGracePeriodSeconds,
			[ServiceConfigurationField.SHM_SIZE_BYTES]: service.shmSizeBytes,
			[ServiceConfigurationField.ULIMITS]: service.ulimits?.length
				? service.ulimits
				: null,
			[ServiceConfigurationField.CPU]: service.cpu,
			[ServiceConfigurationField.CPU_CLASS]: service.cpuClass,
			[ServiceConfigurationField.MEMORY_GIB]: service.memoryGiB,
			[ServiceConfigurationField.DISK_GIB]: service.diskGiB,
			[ServiceConfigurationField.GPU]: service.gpu,
			[ServiceConfigurationField.GPU_TYPE]: service.gpuType,
			[ServiceConfigurationField.INTERRUPTIBLE]: service.interruptible,
			[ServiceConfigurationField.REPLICAS]: service.replicas,
		}),
		...keyedEntries(ServiceConfigurationField.ENV, env),
		...keyedEntries(ServiceConfigurationField.MOUNTS, mountsByPath(mounts)),
	];
}

export function sourceEntries(
	configuration: ServiceConfiguration
): ServiceConfigurationEntry[] {
	return configuration.filter(({ field }) => DEPLOYMENT_FIELDS.has(field));
}

function entryId({ field, key }: ServiceConfigurationEntry): string {
	return JSON.stringify([field, key]);
}

function compareChanges(
	left: ServiceChangeDto,
	right: ServiceChangeDto
): number {
	return (
		(FIELD_ORDER.get(left.field) ?? 0) - (FIELD_ORDER.get(right.field) ?? 0) ||
		(left.key ?? '').localeCompare(right.key ?? '')
	);
}

export function configurationChanges(
	deployed: ServiceConfiguration,
	current: ServiceConfiguration,
	reloadable: boolean
): ServiceChangeDto[] {
	const remaining = new Map(deployed.map((entry) => [entryId(entry), entry]));
	const changes: ServiceChangeDto[] = [];
	const record = (
		{ field, key }: ServiceConfigurationEntry,
		type: ServiceChangeType
	) =>
		changes.push({
			field,
			key,
			type,
			requiresDeploy: !reloadable || DEPLOYMENT_FIELDS.has(field),
		});
	for (const entry of current) {
		const id = entryId(entry);
		const previous = remaining.get(id);
		remaining.delete(id);
		if (!previous) record(entry, ServiceChangeType.ADDED);
		else if (previous.digest !== entry.digest) {
			record(entry, ServiceChangeType.CHANGED);
		}
	}
	for (const entry of remaining.values()) {
		record(entry, ServiceChangeType.REMOVED);
	}
	return changes.sort(compareChanges);
}

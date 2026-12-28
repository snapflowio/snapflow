/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS } from '@snapflow/schemas/workload/constants/workload.constants';
import { workloadStopSignalSchema } from '@snapflow/schemas/workload/schemas/workload-settings.schema';
import type {
	ContainerMount,
	ContainerRestartPolicy,
	ContainerWorkload,
	WorkloadContainer,
} from '../../machine/dto/contract/workload-pod.dto';
import { containerHealth } from '../../service/utils/readiness/container-health.util';
import { ContainerDependencyCondition } from '../../workload/enums/container-dependency-condition.enum';
import { ContainerMountKind } from '../../workload/enums/container-mount-kind.enum';
import { ContainerRestartPolicyKind } from '../../workload/enums/container-restart-policy-kind.enum';
import { ContainerSeccompProfile } from '../../workload/enums/container-seccomp-profile.enum';
import {
	COMPOSE_PROBLEMS,
	COMPOSE_WARNINGS,
} from '../constants/compose-message.constants';
import {
	type ComposeConfig,
	type ComposeServiceConfig,
	ignoredBuildKeys,
	ignoredServiceKeys,
} from '../schemas/compose-config.schema';
import { durationSeconds } from './compose-duration.util';
import { composeHealth } from './compose-health.util';
import type { ComposeReport } from './compose-report.util';
import type { ComposeSecretEnv } from './compose-secret-env.util';

const DEFAULT_STOP_GRACE_SECONDS = 10;
const GPU_REFUSED_CAPABILITIES: ReadonlySet<string> = new Set([
	'ALL',
	'SYS_ADMIN',
	'SYS_BOOT',
	'SYS_MODULE',
	'SYS_RAWIO',
]);
const HOST_PROCESS_NAMESPACE = 'host';
const UNCONFINED_SECCOMP = /^seccomp[:=]unconfined$/;
const CAPABILITY_PREFIX = /^CAP_/;
const SIGNAL_PREFIX = 'SIG';
const LINK_SEPARATOR = ':';

const NETWORK_MODE = {
	BRIDGE: 'bridge',
	HOST: 'host',
	NONE: 'none',
} as const;
const SHARED_NETWORK_PREFIX = 'service:';

const DEPENDENCY_CONDITIONS: Readonly<
	Record<string, ContainerDependencyCondition>
> = {
	service_started: ContainerDependencyCondition.STARTED,
	service_healthy: ContainerDependencyCondition.HEALTHY,
	service_completed_successfully:
		ContainerDependencyCondition.COMPLETED_SUCCESSFULLY,
};

const RESTART_KINDS: Readonly<Record<string, ContainerRestartPolicyKind>> = {
	no: ContainerRestartPolicyKind.NEVER,
	none: ContainerRestartPolicyKind.NEVER,
	always: ContainerRestartPolicyKind.ALWAYS,
	any: ContainerRestartPolicyKind.ALWAYS,
	'unless-stopped': ContainerRestartPolicyKind.UNLESS_STOPPED,
	'on-failure': ContainerRestartPolicyKind.ON_FAILURE,
};

export interface ContainerContext {
	config: ComposeConfig;
	image: string;
	mounts: ContainerMount[];
	secretEnv: ComposeSecretEnv;
	gpu: boolean;
	report: ComposeReport;
}

export function composeContainer(
	name: string,
	service: ComposeServiceConfig,
	{ config, image, mounts, secretEnv, gpu, report }: ContainerContext
): WorkloadContainer {
	reportUnsupported(name, service, gpu, report);
	if (
		gpu &&
		mounts.some(({ kind }) => kind === ContainerMountKind.DOCKER_SOCKET)
	) {
		report.problem(COMPOSE_PROBLEMS.gpuDocker(name));
	}
	const networkMode = containerNetworkMode(name, service, report);
	const aliases = networkMode ? [] : networkAliases(name, service, config);
	const { entrypoint, command } = startCommand(service);
	return {
		name,
		image,
		entrypoint,
		command,
		workdir: service.working_dir,
		user: service.user,
		hostname: service.hostname,
		secretEnv: secretEnv.environment(service.environment ?? {}),
		...secretEnv.arguments([...(entrypoint ?? []), ...(command ?? [])]),
		mounts: mounts.length > 0 ? mounts : undefined,
		workload: containerWorkload(name, service, report),
		dependsOn: dependencies(service, config),
		capAdd: capabilities(service.cap_add),
		capDrop: capabilities(service.cap_drop),
		privileged: service.privileged || undefined,
		gpu: requestsGpu(service) || undefined,
		seccomp: service.security_opt?.some((option) =>
			UNCONFINED_SECCOMP.test(option)
		)
			? ContainerSeccompProfile.UNCONFINED
			: ContainerSeccompProfile.DEFAULT,
		shmSizeBytes: service.shm_size,
		ulimits: Object.entries(service.ulimits ?? {}).map(([limit, value]) => ({
			name: limit,
			...value,
		})),
		sysctls: service.sysctls ?? undefined,
		init: service.init,
		tty: service.tty,
		stdinOpen: service.stdin_open,
		networkMode,
		networkAliases: aliases.length > 0 ? aliases : undefined,
	};
}

function startCommand({
	entrypoint,
	command,
}: ComposeServiceConfig): Pick<WorkloadContainer, 'entrypoint' | 'command'> {
	return entrypoint?.length === 0 && command?.length
		? { entrypoint: command }
		: { entrypoint: entrypoint ?? undefined, command: command ?? undefined };
}

export function containerRestartPolicy({
	restart,
	deploy,
}: ComposeServiceConfig): ContainerRestartPolicy {
	const [name = '', attempts] = restart
		? restart.split(':')
		: [deploy?.restart_policy?.condition, deploy?.restart_policy?.max_attempts];
	const kind = RESTART_KINDS[name] ?? ContainerRestartPolicyKind.NEVER;
	return kind === ContainerRestartPolicyKind.ON_FAILURE && attempts
		? { kind, maxRetries: Number(attempts) }
		: { kind };
}

function containerWorkload(
	name: string,
	service: ComposeServiceConfig,
	report: ComposeReport
): ContainerWorkload {
	const health = composeHealth(service);
	const stopGrace =
		durationSeconds(service.stop_grace_period) ?? DEFAULT_STOP_GRACE_SECONDS;
	return {
		restartPolicy: containerRestartPolicy(service),
		stopSignal: stopSignal(name, service, report),
		stopGracePeriodSeconds: Math.min(
			stopGrace,
			MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS
		),
		...(health && containerHealth(health)),
	};
}

function stopSignal(
	name: string,
	{ stop_signal: signal }: ComposeServiceConfig,
	report: ComposeReport
): ContainerWorkload['stopSignal'] {
	if (!signal) return undefined;
	const parsed = workloadStopSignalSchema.safeParse(
		signal.startsWith(SIGNAL_PREFIX) ? signal : `${SIGNAL_PREFIX}${signal}`
	);
	if (!parsed.success) {
		report.problem(COMPOSE_PROBLEMS.stopSignal(name, signal));
	}
	return parsed.data;
}

function dependencies(
	{ depends_on: dependsOn }: ComposeServiceConfig,
	{ services }: ComposeConfig
): WorkloadContainer['dependsOn'] {
	const known = Object.entries(dependsOn ?? {}).filter(([container]) =>
		Object.hasOwn(services, container)
	);
	return known.length > 0
		? known.map(([container, { condition }]) => ({
				container,
				condition:
					DEPENDENCY_CONDITIONS[condition] ??
					ContainerDependencyCondition.STARTED,
			}))
		: undefined;
}

function containerNetworkMode(
	name: string,
	{ network_mode: mode }: ComposeServiceConfig,
	report: ComposeReport
): string | undefined {
	if (!mode || mode === NETWORK_MODE.BRIDGE) return undefined;
	if (mode === NETWORK_MODE.HOST) {
		report.warn(COMPOSE_WARNINGS.hostNetwork(name));
		return undefined;
	}
	if (mode !== NETWORK_MODE.NONE && !mode.startsWith(SHARED_NETWORK_PREFIX)) {
		report.problem(COMPOSE_PROBLEMS.networkMode(name, mode));
	}
	return mode;
}

function networkAliases(
	name: string,
	service: ComposeServiceConfig,
	{ services }: ComposeConfig
): string[] {
	const aliases = [
		...Object.values(service.networks ?? {}).flatMap(
			(network) => network?.aliases ?? []
		),
		...(service.container_name ? [service.container_name] : []),
		...Object.values(services).flatMap(({ links }) =>
			(links ?? []).flatMap((link) => {
				const [target, alias] = link.split(LINK_SEPARATOR);
				return target === name && alias ? [alias] : [];
			})
		),
	];
	return [...new Set(aliases)].filter(
		(alias) => !Object.hasOwn(services, alias)
	);
}

function capabilities(
	names: readonly string[] | null | undefined
): string[] | undefined {
	return names?.map((name) =>
		name.toUpperCase().replace(CAPABILITY_PREFIX, '')
	);
}

function requestsGpu({ gpus, deploy }: ComposeServiceConfig): boolean {
	return Boolean(
		gpus?.length || deploy?.resources?.reservations?.devices?.length
	);
}

function controlsHardware({
	privileged,
	cap_add: added,
}: ComposeServiceConfig): boolean {
	return (
		privileged === true ||
		capabilities(added)?.some((name) => GPU_REFUSED_CAPABILITIES.has(name)) ===
			true
	);
}

function reportUnsupported(
	name: string,
	service: ComposeServiceConfig,
	gpu: boolean,
	report: ComposeReport
): void {
	if (service.devices?.length) report.problem(COMPOSE_PROBLEMS.devices(name));
	if (requestsGpu(service) && !gpu) report.problem(COMPOSE_PROBLEMS.gpu(name));
	if (gpu && controlsHardware(service)) {
		report.problem(COMPOSE_PROBLEMS.gpuPrivileges(name));
	}
	if (service.pid === HOST_PROCESS_NAMESPACE) {
		report.problem(COMPOSE_PROBLEMS.processNamespace(name));
	}
	if (Math.max(service.scale ?? 1, service.deploy?.replicas ?? 1) > 1) {
		report.problem(COMPOSE_PROBLEMS.replicas(name));
	}
	if (service.pull_policy) report.warn(COMPOSE_WARNINGS.pullPolicy(name));
	if (service.deploy?.resources?.limits) {
		report.warn(COMPOSE_WARNINGS.resourceLimits(name));
	}
	const ignored = [
		...ignoredServiceKeys(service),
		...ignoredBuildKeys(service),
	];
	if (ignored.length > 0) {
		report.warn(COMPOSE_WARNINGS.ignoredKeys(name, ignored));
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type PodPort,
	type WorkloadPod,
	workloadPodSchema,
} from '../../machine/dto/contract/workload-pod.dto';
import type { WorkloadRestart } from '../../machine/dto/contract/workload-spec.dto';
import type { OpenedServiceMount } from '../../service/types/service-mount.types';
import type { SealedEnv } from '../../service/utils/env/env-resolution.util';
import { ENVIRONMENT_NETWORK_DOMAIN } from '../../service/utils/service-pod.util';
import { WORKLOAD_POD_LIMITS } from '../../workload/constants/workload-pod.constants';
import { ContainerRestartPolicyKind } from '../../workload/enums/container-restart-policy-kind.enum';
import {
	COMPOSE_PROBLEMS,
	COMPOSE_WARNINGS,
} from '../constants/compose-message.constants';
import { COMPOSE_ERRORS } from '../exceptions/compose.exception';
import type { ComposeRoutes } from '../queries/compose-route.query';
import type {
	ComposeBuild,
	ComposeConfig,
} from '../schemas/compose-config.schema';
import type {
	ComposeProject,
	MappedComposePod,
} from '../types/compose-project.types';
import { buildDirectory, containerBuilds } from './compose-build.util';
import { composeContainer } from './compose-container.util';
import type { ComposeEnvFile } from './compose-env-file.util';
import { checkDeclaredPorts, composePodPorts } from './compose-port.util';
import { ComposeReport } from './compose-report.util';
import { ComposeSecretEnv } from './compose-secret-env.util';
import { ComposeStorage } from './compose-storage.util';

const HOST_GATEWAY = 'host-gateway';
const EXTRA_HOST = /^([^=]+)=\[?([^\]]+)\]?$/;

const RESTART_ORDER = [
	[
		ContainerRestartPolicyKind.ALWAYS,
		ContainerRestartPolicyKind.UNLESS_STOPPED,
	],
	[ContainerRestartPolicyKind.ON_FAILURE],
] as const;

export interface ComposePodInput {
	project: ComposeProject;
	hasRepository: boolean;
	mounts: readonly OpenedServiceMount[];
	variables: Readonly<Record<string, string>>;
	secrets: SealedEnv['secrets'];
	routes: ComposeRoutes;
	previousPorts: readonly PodPort[];
	gpu: boolean;
	filesImage: string | undefined;
	environmentFile: ComposeEnvFile | undefined;
}

export function composePod(input: ComposePodInput): MappedComposePod {
	const { project, hasRepository, mounts, routes, gpu } = input;
	const { config } = project;
	const report = new ComposeReport();
	checkServices(config, report);
	const builds = new Map(
		containerBuilds(config, hasRepository).map(({ container, build }) => [
			container,
			build,
		])
	);
	checkImages(project, builds, report);
	const secretEnv = new ComposeSecretEnv(input.secrets);
	const storage = new ComposeStorage(project, mounts, input.variables, report);
	const containers = Object.entries(config.services).map(([name, service]) =>
		composeContainer(name, service, {
			config,
			image: service.image ?? name,
			mounts: storage.mountsOf(name, service),
			secretEnv,
			gpu,
			report,
		})
	);
	const buildSecrets = new Map(
		[...builds].map(([container, build]) => [
			container,
			storage.buildSecrets(container, build),
		])
	);
	checkDeclaredPorts(config, routes.ports, report);
	const pod: WorkloadPod = {
		containers,
		ports: composePodPorts(
			config,
			[...routes.domains, ...routes.ports],
			input.previousPorts,
			report
		),
		hosts: hostAliases(config, report),
		searchDomains: [ENVIRONMENT_NETWORK_DOMAIN],
		filesImage: input.filesImage,
	};
	report.assertValid();
	const misplaced = containers.flatMap((container) =>
		secretEnv.misplaced(container, input.environmentFile)
	);
	if (misplaced.length > 0) throw COMPOSE_ERRORS.secretOutsideEnv(misplaced);
	return {
		pod: {
			spec: validPod(pod),
			restart: podRestart(pod, report),
		},
		env: secretEnv.env,
		buildSecrets,
		warnings: [...project.warnings, ...report.warnings],
	};
}

function checkServices(
	{ services }: ComposeConfig,
	report: ComposeReport
): void {
	const count = Object.keys(services).length;
	if (count === 0) report.problem(COMPOSE_PROBLEMS.noServices);
	if (count > WORKLOAD_POD_LIMITS.maximumContainers) {
		report.problem(COMPOSE_PROBLEMS.tooManyServices(count));
	}
	const networks = new Set(
		Object.values(services).flatMap((service) =>
			Object.keys(service.networks ?? {})
		)
	);
	if (networks.size > 1) report.warn(COMPOSE_WARNINGS.networks);
}

function checkImages(
	{ config, sourceRoot }: ComposeProject,
	builds: ReadonlyMap<string, ComposeBuild>,
	report: ComposeReport
): void {
	for (const [name, { image, build }] of Object.entries(config.services)) {
		const runnable = builds.get(name);
		if (runnable) {
			if (buildDirectory(sourceRoot, runnable) === null) {
				report.problem(COMPOSE_PROBLEMS.buildContext(name, runnable.context));
			}
		} else if (!image) {
			report.problem(
				build
					? COMPOSE_PROBLEMS.buildNeedsRepository(name)
					: COMPOSE_PROBLEMS.noImage(name)
			);
		}
	}
}

function hostAliases(
	{ services }: ComposeConfig,
	report: ComposeReport
): WorkloadPod['hosts'] {
	const hostnames = new Map<string, Set<string>>();
	for (const [service, { extra_hosts: entries }] of Object.entries(services)) {
		for (const entry of entries ?? []) {
			const [, hostname, address] = EXTRA_HOST.exec(entry) ?? [];
			if (!hostname || !address) continue;
			if (address === HOST_GATEWAY) {
				report.warn(COMPOSE_WARNINGS.hostGateway(service, hostname));
				continue;
			}
			hostnames.set(
				address,
				(hostnames.get(address) ?? new Set()).add(hostname)
			);
		}
	}
	return [...hostnames].map(([address, names]) => ({
		address,
		hostnames: [...names],
	}));
}

function podRestart(
	{ containers }: WorkloadPod,
	report: ComposeReport
): WorkloadRestart {
	const kinds = new Set(
		containers.map(({ workload }) => workload?.restartPolicy?.kind)
	);
	for (const candidates of RESTART_ORDER) {
		if (candidates.some((kind) => kinds.has(kind))) {
			return { policy: candidates[0] };
		}
	}
	report.warn(COMPOSE_WARNINGS.stopsWhenDone);
	return { policy: ContainerRestartPolicyKind.NEVER };
}

function validPod(pod: WorkloadPod): WorkloadPod {
	const parsed = workloadPodSchema.safeParse(pod);
	if (parsed.success) return parsed.data;
	throw COMPOSE_ERRORS.fileInvalid(
		parsed.error.issues.map(({ path, message }) =>
			COMPOSE_PROBLEMS.setting(settingName(pod, path), message)
		)
	);
}

function settingName(pod: WorkloadPod, path: readonly PropertyKey[]): string {
	const [list, index, ...setting] = path;
	const container =
		list === 'containers' && typeof index === 'number'
			? pod.containers[index]?.name
			: undefined;
	return (container ? [container, ...setting] : path).map(String).join('.');
}

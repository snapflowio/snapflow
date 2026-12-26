/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash } from 'node:crypto';
import { SERVICE_PORT_LIMITS } from '@snapflow/schemas/service/constants/service-port.constants';
import {
	ServicePortProtocol,
	servicePortProtocolSchema,
} from '@snapflow/schemas/service/enums/service-port-protocol.enum';
import type { PodPort } from '../../machine/dto/contract/workload-pod.dto';
import { RESERVED_SERVICE_TARGET_PORTS } from '../../networking/constants/exposure.constants';
import type { CreateServicePortDto } from '../../service/dto/service-port.dto';
import { containerPortProtocol } from '../../service/utils/service-port-protocol.util';
import { WORKLOAD_POD_LIMITS } from '../../workload/constants/workload-pod.constants';
import { PodPortProtocol } from '../../workload/enums/pod-port-protocol.enum';
import type { ContainerPort } from '../../workload/utils/pod-port.util';
import { COMPOSE_GUEST_PORTS } from '../constants/compose.constants';
import {
	COMPOSE_PROBLEMS,
	COMPOSE_WARNINGS,
} from '../constants/compose-message.constants';
import type { ComposeConfig } from '../schemas/compose-config.schema';
import type { ComposeReport } from './compose-report.util';

const PORT_DIGEST_ALGORITHM = 'sha256';
const EXPOSED_PORT = /^(\d+)(?:-(\d+))?(?:\/(tcp|udp))?$/;
const RESERVED_GUEST_PORTS: ReadonlySet<number> = new Set(
	RESERVED_SERVICE_TARGET_PORTS
);
const LOOPBACK_ADDRESS = /^(127\.|::1$|localhost$)/;

interface WantedPort {
	container: string;
	port: number;
	protocol: PodPortProtocol;
	published?: number;
}

type DeclaredPort = CreateServicePortDto & { serviceName: string };

export function declaredPorts(config: ComposeConfig): CreateServicePortDto[] {
	return [...firstOfEachTarget(publicPorts(config)).values()];
}

export function checkDeclaredPorts(
	config: ComposeConfig,
	ownPorts: readonly ContainerPort[],
	report: ComposeReport
): void {
	const ports = publicPorts(config);
	const opened = firstOfEachTarget(ports);
	for (const port of ports) {
		const published = opened.get(declaredPortKey(port))?.publishedPort;
		if (published !== port.publishedPort) {
			report.warn(
				COMPOSE_WARNINGS.portPublishedAgain(port.serviceName, port.targetPort)
			);
		}
	}
	const targets = new Set([
		...opened.keys(),
		...ownPorts.map(({ serviceName, port, protocol }) =>
			portKey({ container: serviceName, port, protocol })
		),
	]);
	if (
		opened.size > 0 &&
		targets.size > SERVICE_PORT_LIMITS.MAXIMUM_PORTS_PER_SERVICE
	) {
		report.problem(COMPOSE_PROBLEMS.tooManyPublishedPorts(targets.size));
	}
}

function firstOfEachTarget(
	ports: readonly DeclaredPort[]
): ReadonlyMap<string, DeclaredPort> {
	const first = new Map<string, DeclaredPort>();
	for (const port of ports) {
		const key = declaredPortKey(port);
		if (!first.has(key)) first.set(key, port);
	}
	return first;
}

function declaredPortKey({
	serviceName,
	targetPort,
	protocol,
}: DeclaredPort): string {
	return portKey({
		container: serviceName,
		port: targetPort,
		protocol: containerPortProtocol(protocol),
	});
}

function publicPorts(config: ComposeConfig): DeclaredPort[] {
	return Object.entries(config.services).flatMap(([serviceName, { ports }]) =>
		(ports ?? []).flatMap(({ target, published, protocol, host_ip }) => {
			const parsed = servicePortProtocolSchema.safeParse(protocol);
			return !parsed.success || LOOPBACK_ADDRESS.test(host_ip ?? '')
				? []
				: [
						{
							serviceName,
							targetPort: target,
							protocol: parsed.data,
							publishedPort: Number(published) || undefined,
						},
					];
		})
	);
}

export function composePodPorts(
	config: ComposeConfig,
	routes: readonly ContainerPort[],
	previous: readonly PodPort[],
	report: ComposeReport
): PodPort[] {
	const wanted = new Map(
		[
			...listenedPorts(config, report),
			...routedPorts(config, routes, report),
		].map((port) => [portKey(port), port])
	);
	if (wanted.size > WORKLOAD_POD_LIMITS.maximumPorts) {
		report.problem(COMPOSE_PROBLEMS.tooManyPorts);
		return [];
	}
	const assigned = new Map<string, number>();
	const taken = new Set<string>();
	const assign = (port: WantedPort, guestPort: number): boolean => {
		const place = `${guestPort}/${port.protocol}`;
		if (RESERVED_GUEST_PORTS.has(guestPort) || taken.has(place)) return false;
		taken.add(place);
		assigned.set(portKey(port), guestPort);
		return true;
	};
	for (const { container, containerPort, protocol, guestPort } of previous) {
		const port = wanted.get(
			portKey({ container, port: containerPort, protocol })
		);
		if (port) assign(port, guestPort);
	}
	for (const [key, port] of wanted) {
		if (assigned.has(key) || assign(port, port.port)) continue;
		if (port.published && assign(port, port.published)) continue;
		fallbackPorts(key).some((candidate) => assign(port, candidate));
	}
	return [...wanted].flatMap(([key, { container, port, protocol }]) => {
		const guestPort = assigned.get(key);
		return guestPort === undefined
			? []
			: [{ container, containerPort: port, guestPort, protocol }];
	});
}

function listenedPorts(
	{ services }: ComposeConfig,
	report: ComposeReport
): WantedPort[] {
	return Object.entries(services).flatMap(([container, { ports, expose }]) => [
		...(ports ?? []).flatMap(({ target, published, protocol }) => {
			const parsed = servicePortProtocolSchema.safeParse(protocol);
			if (!parsed.success) {
				report.problem(COMPOSE_PROBLEMS.portProtocol(container, protocol));
				return [];
			}
			return [
				{
					container,
					port: target,
					protocol: containerPortProtocol(parsed.data),
					published: Number(published) || undefined,
				},
			];
		}),
		...(expose ?? []).flatMap((entry) => exposedPorts(container, `${entry}`)),
	]);
}

function exposedPorts(container: string, entry: string): WantedPort[] {
	const match = EXPOSED_PORT.exec(entry);
	if (!match) return [];
	const [, first, last = first, transport] = match;
	const protocol =
		transport === ServicePortProtocol.UDP
			? PodPortProtocol.UDP
			: PodPortProtocol.TCP;
	return Array.from(
		{
			length: Math.min(
				Number(last) - Number(first) + 1,
				WORKLOAD_POD_LIMITS.maximumPorts + 1
			),
		},
		(_, offset) => ({ container, port: Number(first) + offset, protocol })
	);
}

function routedPorts(
	config: ComposeConfig,
	routes: readonly ContainerPort[],
	report: ComposeReport
): WantedPort[] {
	const [first] = Object.keys(config.services);
	const listened = listenedPorts(config, report);
	return routes.flatMap(({ serviceName, port, protocol }) => {
		const container =
			serviceName ??
			listened.find(
				(candidate) =>
					candidate.port === port && candidate.protocol === protocol
			)?.container ??
			first;
		if (!container) return [];
		if (!Object.hasOwn(config.services, container)) {
			report.warn(COMPOSE_WARNINGS.routeUnknownService(container, port));
			return [];
		}
		return [{ container, port, protocol }];
	});
}

function portKey({
	container,
	port,
	protocol,
}: Pick<WantedPort, 'port' | 'protocol'> & {
	container: string | null;
}): string {
	return `${container}:${port}/${protocol}`;
}

function fallbackPorts(key: string): number[] {
	const digest = createHash(PORT_DIGEST_ALGORITHM).update(key).digest();
	const start = digest.readUInt32BE();
	return Array.from(
		{ length: WORKLOAD_POD_LIMITS.maximumPorts },
		(_, offset) =>
			COMPOSE_GUEST_PORTS.FIRST + ((start + offset) % COMPOSE_GUEST_PORTS.COUNT)
	);
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DomainCertificateType } from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import { ServicePortProtocol } from '@snapflow/schemas/service/enums/service-port-protocol.enum';
import type { PodPort } from '../../machine/dto/contract/workload-pod.dto';
import { NETWORKING_LIMITS } from '../../networking/constants/networking.constants';
import { EXPOSURE_VISIBILITY } from '../../networking/enums/exposure-visibility.enum';
import { HTTP_UPSTREAM_PROTOCOL } from '../../networking/enums/http-upstream-protocol.enum';
import { NETWORK_PROTOCOL } from '../../networking/enums/network-protocol.enum';
import { PROXY_PROTOCOL } from '../../networking/enums/proxy-protocol.enum';
import type { ServiceRoute } from '../../networking/services/exposure/service-exposure.service';
import type {
	EdgeHttpBasicCredential,
	EdgeHttpRedirect,
	ExposurePolicy,
	HttpExposurePolicy,
} from '../../networking/types/networking.types';
import type { ServicePort } from '../../service/entities/service-port.entity';
import {
	containerPortProtocol,
	publicPortProtocol,
} from '../../service/utils/service-port-protocol.util';
import { PodPortProtocol } from '../../workload/enums/pod-port-protocol.enum';
import {
	type ContainerPort,
	guestPort,
} from '../../workload/utils/pod-port.util';
import { DOMAIN_EXPOSURE_NAME } from '../constants/domain.constants';
import type { Domain } from '../entities/domain.entity';

const ROOT_PATH = '/';
const UUID_SEPARATOR_PATTERN = /-/g;

const PUBLIC_PORT_POLICY = {
	idleTimeoutSeconds: NETWORKING_LIMITS.maximumTimeoutSeconds,
	connectionOrFlowLimit: 1_024,
	packetsPerSecond: 10_000,
} as const;

export interface RouteTarget {
	workloadIds: readonly string[];
	podPorts: readonly PodPort[];
}

export interface DomainRouteContext extends RouteTarget {
	redirects: readonly EdgeHttpRedirect[];
	basicAuth: readonly EdgeHttpBasicCredential[];
}

function exposureName(prefix: string, id: string): string {
	return `${prefix}${id.replace(UUID_SEPARATOR_PATTERN, '').slice(0, DOMAIN_EXPOSURE_NAME.idLength)}`;
}

export function upstreamPathPrefix(
	domain: Pick<Domain, 'path' | 'internalPath'>
): string {
	return domain.internalPath !== ROOT_PATH &&
		domain.internalPath !== domain.path
		? domain.internalPath
		: '';
}

function domainPolicy(domain: Domain): HttpExposurePolicy {
	return {
		protocol: NETWORK_PROTOCOL.HTTP,
		visibility: EXPOSURE_VISIBILITY.PUBLIC,
		path: domain.path,
		stripPath: domain.stripPath && domain.path !== ROOT_PATH,
		forceHttps:
			domain.https ||
			domain.certificateType === DomainCertificateType.CUSTOM_HOSTNAME,
		maxBodyBytes: NETWORKING_LIMITS.maximumHttpBodyBytes,
		readTimeoutSeconds: NETWORKING_LIMITS.maximumTimeoutSeconds,
		sendTimeoutSeconds: NETWORKING_LIMITS.maximumTimeoutSeconds,
		retries: 0,
		streaming: false,
		upstreamProtocol: HTTP_UPSTREAM_PROTOCOL.HTTP,
		allowedOrigins: [],
		allowCredentials: false,
		showBrowserWarning: false,
	};
}

function upstream(
	{ workloadIds, podPorts }: RouteTarget,
	target: ContainerPort
): Pick<ServiceRoute, 'targetPort' | 'workloadIds'> {
	const targetPort = guestPort(podPorts, target);
	return targetPort === null
		? { targetPort: target.port, workloadIds: [] }
		: { targetPort, workloadIds };
}

export function domainRoute(
	domain: Domain,
	context: DomainRouteContext
): ServiceRoute {
	return {
		name: exposureName(DOMAIN_EXPOSURE_NAME.domainPrefix, domain.id),
		protocol: NETWORK_PROTOCOL.HTTP,
		visibility: EXPOSURE_VISIBILITY.PUBLIC,
		policy: domainPolicy(domain),
		domainId: domain.id,
		domainRoute: {
			hostname: domain.host,
			upstreamPathPrefix: upstreamPathPrefix(domain),
			noIndex: domain.noIndex,
			redirects: [...context.redirects],
			basicAuth: [...context.basicAuth],
			allowCookieDomain:
				domain.certificateType === DomainCertificateType.CUSTOM_HOSTNAME,
		},
		dnsHostname:
			domain.certificateType === DomainCertificateType.PLATFORM
				? domain.host
				: domain.originHostname,
		publicPortReservationId: null,
		...upstream(context, {
			serviceName: domain.serviceName,
			port: domain.port,
			protocol: PodPortProtocol.TCP,
		}),
	};
}

function portPolicy(servicePort: ServicePort): ExposurePolicy {
	if (servicePort.protocol === ServicePortProtocol.TCP) {
		return {
			protocol: NETWORK_PROTOCOL.TCP,
			proxyProtocol: PROXY_PROTOCOL.DISABLED,
			idleTimeoutSeconds: PUBLIC_PORT_POLICY.idleTimeoutSeconds,
			connectionLimit: PUBLIC_PORT_POLICY.connectionOrFlowLimit,
		};
	}
	return {
		protocol: NETWORK_PROTOCOL.UDP,
		idleTimeoutSeconds: PUBLIC_PORT_POLICY.idleTimeoutSeconds,
		flowLimit: PUBLIC_PORT_POLICY.connectionOrFlowLimit,
		packetsPerSecond: PUBLIC_PORT_POLICY.packetsPerSecond,
		maximumDatagramPayloadBytes: NETWORKING_LIMITS.maximumDatagramPayloadBytes,
	};
}

export function portRoute(
	servicePort: ServicePort,
	target: RouteTarget
): ServiceRoute {
	return {
		name: exposureName(
			DOMAIN_EXPOSURE_NAME.portPrefix,
			servicePort.reservationId
		),
		protocol: publicPortProtocol(servicePort.protocol),
		visibility: null,
		policy: portPolicy(servicePort),
		domainId: null,
		domainRoute: null,
		dnsHostname: null,
		publicPortReservationId: servicePort.reservationId,
		...upstream(target, {
			serviceName: servicePort.serviceName,
			port: servicePort.targetPort,
			protocol: containerPortProtocol(servicePort.protocol),
		}),
	};
}

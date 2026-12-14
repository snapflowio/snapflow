/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TEMPLATE_EXPOSURE_PROTOCOL } from '@snapflow/schemas/template/enums/template-exposure-protocol.enum';
import { TEMPLATE_EXPOSURE_PUBLISH } from '@snapflow/schemas/template/enums/template-exposure-publish.enum';
import { TEMPLATE_EXPOSURE_VISIBILITY } from '@snapflow/schemas/template/enums/template-exposure-visibility.enum';
import type { TemplateExposure } from '@snapflow/schemas/template/schemas/template-exposure.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { TemplateInputValues } from '@snapflow/schemas/template/schemas/template-requests.schema';
import type { CreateExposureDto } from '../../networking/dto/exposure.dto';
import type { ExposurePolicy } from '../../networking/types/networking.types';
import { TEMPLATE_EXPOSURE_POLICY_DEFAULTS } from '../constants/template-deployment.constants';

function tightened(
	requested: number | undefined,
	platformDefault: number
): number {
	return Math.min(requested ?? platformDefault, platformDefault);
}

export function isTemplateExposurePublished(
	exposure: Pick<TemplateExposure, 'publish'>,
	inputs: TemplateInputValues
): boolean {
	if (exposure.publish === TEMPLATE_EXPOSURE_PUBLISH.ALWAYS) return true;
	if (exposure.publish === TEMPLATE_EXPOSURE_PUBLISH.NEVER) return false;
	return inputs[exposure.publish.input] === true;
}

export function publishedTemplateExposures(
	manifest: Pick<TemplateManifest, 'exposures'>,
	inputs: TemplateInputValues
): TemplateExposure[] {
	return manifest.exposures.filter((exposure) =>
		isTemplateExposurePublished(exposure, inputs)
	);
}

export function isPortExposure(exposure: TemplateExposure): boolean {
	return exposure.policy.protocol !== TEMPLATE_EXPOSURE_PROTOCOL.HTTP;
}

export function templateAddressExposure(
	published: readonly TemplateExposure[]
): TemplateExposure | undefined {
	const ports = published.filter(isPortExposure);
	return ports.find((exposure) => exposure.primary) ?? ports[0];
}

export function templateExposurePolicy(
	exposure: TemplateExposure,
	forceHttps: boolean,
	reservePublicPort = exposure.reservePort === true
): ExposurePolicy {
	const { policy } = exposure;
	switch (policy.protocol) {
		case TEMPLATE_EXPOSURE_PROTOCOL.HTTP: {
			const defaults = TEMPLATE_EXPOSURE_POLICY_DEFAULTS.http;
			return {
				...defaults,
				protocol: policy.protocol,
				visibility: exposure.firstRunClaim
					? TEMPLATE_EXPOSURE_VISIBILITY.PROTECTED
					: policy.visibility,
				forceHttps,
				maxBodyBytes: tightened(policy.maxBodyBytes, defaults.maxBodyBytes),
				readTimeoutSeconds: tightened(
					policy.readTimeoutSeconds,
					defaults.readTimeoutSeconds
				),
				sendTimeoutSeconds: tightened(
					policy.sendTimeoutSeconds,
					defaults.sendTimeoutSeconds
				),
				streaming: policy.streaming ?? defaults.streaming,
				upstreamProtocol: policy.upstreamProtocol ?? defaults.upstreamProtocol,
				allowedOrigins: [],
			};
		}
		case TEMPLATE_EXPOSURE_PROTOCOL.TCP: {
			const defaults = TEMPLATE_EXPOSURE_POLICY_DEFAULTS.tcp;
			const connectionLimit = tightened(
				policy.connectionLimit,
				defaults.connectionLimit
			);
			return {
				protocol: policy.protocol,
				proxyProtocol: policy.proxyProtocol ?? defaults.proxyProtocol,
				idleTimeoutSeconds: tightened(
					policy.idleTimeoutSeconds,
					defaults.idleTimeoutSeconds
				),
				connectionLimit,
				reservePublicPort,
				connectionsPerSource: tightened(
					policy.connectionsPerSource,
					connectionLimit
				),
			};
		}
		case TEMPLATE_EXPOSURE_PROTOCOL.UDP: {
			const defaults = TEMPLATE_EXPOSURE_POLICY_DEFAULTS.udp;
			const flowLimit = tightened(policy.flowLimit, defaults.flowLimit);
			const packetsPerSecond = tightened(
				policy.packetsPerSecond,
				defaults.packetsPerSecond
			);
			return {
				protocol: policy.protocol,
				idleTimeoutSeconds: tightened(
					policy.idleTimeoutSeconds,
					defaults.idleTimeoutSeconds
				),
				flowLimit,
				packetsPerSecond,
				maximumDatagramPayloadBytes: tightened(
					policy.maximumDatagramPayloadBytes,
					defaults.maximumDatagramPayloadBytes
				),
				reservePublicPort,
				flowsPerSource: tightened(policy.flowsPerSource, flowLimit),
				packetsPerSecondPerSource: tightened(
					policy.packetsPerSecondPerSource,
					packetsPerSecond
				),
			};
		}
	}
}

export function templateCreateExposure(
	exposure: TemplateExposure,
	forceHttps: boolean,
	pinned: boolean
): CreateExposureDto {
	return {
		name: exposure.name,
		targetPort: exposure.port,
		policy: templateExposurePolicy(
			exposure,
			forceHttps,
			pinned || exposure.reservePort === true
		),
	};
}

export function templateExposureGroups(
	exposures: readonly TemplateExposure[]
): TemplateExposure[][] {
	const blocks = new Map<string, TemplateExposure[]>();
	const groups: TemplateExposure[][] = [];
	for (const exposure of exposures) {
		const group = exposure.portBlock?.group;
		if (group === undefined) {
			groups.push([exposure]);
			continue;
		}
		const block = blocks.get(group);
		if (block) {
			block.push(exposure);
		} else {
			const created = [exposure];
			blocks.set(group, created);
			groups.push(created);
		}
	}
	return groups;
}

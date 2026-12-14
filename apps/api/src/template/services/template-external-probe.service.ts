/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { connect } from 'node:net';
import { Injectable, Logger } from '@nestjs/common';
import { TEMPLATE_EXTERNAL_PROBE_KIND } from '@snapflow/schemas/template/enums/template-external-probe-kind.enum';
import type { TemplateExternalProbe } from '@snapflow/schemas/template/schemas/template-workload.schema';
import { errorMessage } from '../../common/utils/error/error.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import type { ExposureDto } from '../../networking/dto/exposure.dto';
import { EXPOSURE_OBSERVED_STATE } from '../../networking/enums/exposure-observed-state.enum';
import { NETWORK_PROTOCOL } from '../../networking/enums/network-protocol.enum';
import { buildPlatformExposureUrl } from '../../networking/utils/exposure/platform-exposure-url.util';
import { TEMPLATE_EXTERNAL_PROBE } from '../constants/template-deployment.constants';
import type { TemplateDeploymentState } from './template-deployment-context.service';

type Endpoint = NonNullable<ExposureDto['endpoint']>;

function isServing(exposure: ExposureDto): boolean {
	return (
		exposure.observedState === EXPOSURE_OBSERVED_STATE.ACTIVE &&
		(exposure.protocol === NETWORK_PROTOCOL.HTTP ||
			exposure.endpoint !== undefined)
	);
}

function tcpConnects(endpoint: Endpoint): Promise<boolean> {
	return new Promise((resolve) => {
		const socket = connect({ host: endpoint.host, port: endpoint.port });
		const finish = (connected: boolean) => {
			socket.destroy();
			resolve(connected);
		};
		socket.setTimeout(TEMPLATE_EXTERNAL_PROBE.tcpTimeoutMilliseconds);
		socket.once('connect', () => finish(true));
		socket.once('timeout', () => finish(false));
		socket.once('error', () => finish(false));
	});
}

function endpointOrigin(endpoint: Endpoint): URL {
	const origin = new URL(
		`${TEMPLATE_EXTERNAL_PROBE.endpointHttpProtocol}//${endpoint.host}`
	);
	origin.port = String(endpoint.port);
	return origin;
}

@Injectable()
export class TemplateExternalProbeService {
	private readonly logger = new Logger(TemplateExternalProbeService.name);
	private readonly edgePublicOrigin: string;

	constructor(config: TypedConfigService) {
		this.edgePublicOrigin = config.getOrThrow('networking.edgePublicOrigin');
	}

	async probe(state: TemplateDeploymentState): Promise<boolean> {
		const probe = state.manifest.externalProbe;
		const exposure =
			probe.kind === TEMPLATE_EXTERNAL_PROBE_KIND.ROUTE_ACTIVE
				? undefined
				: state.exposures.find(({ name }) => name === probe.exposure);
		if (!exposure) return this.routesActive(state);
		try {
			return await this.reach(probe, exposure);
		} catch (error) {
			this.logger.warn(
				`External probe of template deployment ${state.deployment.id} failed: ${errorMessage(error)}`
			);
			return false;
		}
	}

	private routesActive(state: TemplateDeploymentState): boolean {
		const exposures = new Map(
			state.exposures.map((exposure) => [exposure.name, exposure])
		);
		return state.published.every(({ name }) => {
			const exposure = exposures.get(name);
			return exposure !== undefined && isServing(exposure);
		});
	}

	private async reach(
		probe: TemplateExternalProbe,
		exposure: ExposureDto
	): Promise<boolean> {
		if (!isServing(exposure)) return false;
		switch (probe.kind) {
			case TEMPLATE_EXTERNAL_PROBE_KIND.ROUTE_ACTIVE:
				return true;
			case TEMPLATE_EXTERNAL_PROBE_KIND.TCP_CONNECT:
				return exposure.endpoint ? tcpConnects(exposure.endpoint) : false;
			case TEMPLATE_EXTERNAL_PROBE_KIND.HTTP: {
				const origin = this.httpOrigin(exposure);
				return origin
					? this.httpAnswers(new URL(probe.path, origin), probe.expectStatus)
					: false;
			}
		}
	}

	private httpOrigin(exposure: ExposureDto): URL | null {
		if (exposure.protocol === NETWORK_PROTOCOL.HTTP) {
			return exposure.platformHostname
				? buildPlatformExposureUrl(
						this.edgePublicOrigin,
						exposure.platformHostname
					)
				: null;
		}
		return exposure.endpoint ? endpointOrigin(exposure.endpoint) : null;
	}

	private async httpAnswers(url: URL, expectStatus: number): Promise<boolean> {
		const response = await fetch(url, {
			method: 'GET',
			redirect: 'manual',
			signal: AbortSignal.timeout(
				TEMPLATE_EXTERNAL_PROBE.httpTimeoutMilliseconds
			),
		});
		await response.body?.cancel();
		return response.status === expectStatus;
	}
}

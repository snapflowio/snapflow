/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TEMPLATE_EXPOSURE_PROTOCOL } from '@snapflow/schemas/template/enums/template-exposure-protocol.enum';
import type { TemplateExposure } from '@snapflow/schemas/template/schemas/template-exposure.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type {
	TemplateInputValues,
	TemplatePublicPorts,
} from '@snapflow/schemas/template/schemas/template-requests.schema';
import {
	isTemplatePublicPortPinnable,
	templatePortBlockLead,
	templatePortBlockMembers,
	templatePublicPortOffset,
} from '@snapflow/schemas/template/utils/template-public-port.util';
import type { PublicPortProtocol } from '../../networking/types/networking.types';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateUnprocessableException } from '../exceptions/template-unprocessable.exception';
import { isTemplateExposurePublished } from './template-exposure.util';

type ExposureManifest = Pick<TemplateManifest, 'exposures'>;

export interface TemplatePublicPortRequest {
	readonly exposure: string;
	readonly protocol: PublicPortProtocol;
	readonly port: number;
}

function invalid(message: string): TemplateUnprocessableException {
	return new TemplateUnprocessableException(
		TemplateErrorCode.PUBLIC_PORTS_INVALID,
		message
	);
}

function choosableExposure(
	manifest: ExposureManifest,
	inputs: TemplateInputValues,
	name: string
): TemplateExposure | undefined {
	const exposure = manifest.exposures.find(
		(candidate) => candidate.name === name
	);
	return exposure &&
		isTemplatePublicPortPinnable(exposure, manifest.exposures) &&
		isTemplateExposurePublished(exposure, inputs)
		? exposure
		: undefined;
}

export function applicableTemplatePublicPorts(
	manifest: ExposureManifest,
	inputs: TemplateInputValues,
	publicPorts: TemplatePublicPorts
): TemplatePublicPorts {
	return Object.fromEntries(
		Object.entries(publicPorts).filter(
			([name]) => choosableExposure(manifest, inputs, name) !== undefined
		)
	);
}

export function templatePublicPortRequests(
	manifest: ExposureManifest,
	inputs: TemplateInputValues,
	publicPorts: TemplatePublicPorts
): TemplatePublicPortRequest[] {
	const requests: TemplatePublicPortRequest[] = [];
	for (const [name, port] of Object.entries(publicPorts)) {
		const exposure = choosableExposure(manifest, inputs, name);
		if (!exposure) {
			throw invalid(
				`The exposure "${name}" is not a published TCP or UDP port whose public port you can choose.`
			);
		}
		for (const member of templatePortBlockMembers(
			exposure,
			manifest.exposures
		)) {
			const { protocol } = member.policy;
			if (
				protocol === TEMPLATE_EXPOSURE_PROTOCOL.HTTP ||
				!isTemplateExposurePublished(member, inputs)
			) {
				continue;
			}
			requests.push({
				exposure: member.name,
				protocol,
				port: port + templatePublicPortOffset(member),
			});
		}
	}
	const keys = requests.map(({ protocol, port }) => `${protocol}/${port}`);
	const duplicate = keys.find((key, index) => keys.indexOf(key) !== index);
	if (duplicate !== undefined) {
		throw invalid(
			`Public port ${duplicate} is chosen twice. Choose another port.`
		);
	}
	return requests;
}

export function templatePinnedPublicPort(
	exposure: TemplateExposure,
	manifest: ExposureManifest,
	publicPorts: TemplatePublicPorts
): number | undefined {
	return publicPorts[templatePortBlockLead(exposure, manifest.exposures).name];
}

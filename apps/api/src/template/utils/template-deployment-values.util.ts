/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TEMPLATE_EXPOSURE_FIELD } from '@snapflow/schemas/template/enums/template-exposure-field.enum';
import { TEMPLATE_OUTPUT_KIND } from '@snapflow/schemas/template/enums/template-output-kind.enum';
import { TEMPLATE_VALUE_SOURCE_KIND } from '@snapflow/schemas/template/enums/template-value-source-kind.enum';
import type { TemplateExposure } from '@snapflow/schemas/template/schemas/template-exposure.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { TemplateOutput } from '@snapflow/schemas/template/schemas/template-output.schema';
import {
	isTemplateConfidentialInput,
	type TemplateConfidentialInput,
	templateInputsByName,
} from '@snapflow/schemas/template/utils/template-input.util';
import {
	buildPlatformExposureUrl,
	platformExposureHostname,
} from '../../networking/utils/exposure/platform-exposure-url.util';
import { TemplateUnprocessableException } from '../exceptions/template-unprocessable.exception';
import type {
	TemplateExposureValues,
	TemplateValueContext,
} from '../types/template-value-source.types';
import { isPortExposure } from './template-exposure.util';
import { resolveTemplateValue } from './template-value-source.util';

export interface TemplateExposureLocation {
	readonly sandboxId: string;
	readonly platformDomain: string;
	readonly edgePublicOrigin: string;
	readonly addressHostname: string | null;
	readonly reservedPorts: ReadonlyMap<string, number>;
}

export interface TemplateResolvedOutput {
	readonly id: string;
	readonly label: string;
	readonly kind: TemplateOutput['kind'];
	readonly value: string;
	readonly copyable: boolean;
}

export interface TemplateCredentialOutput {
	readonly output: TemplateOutput;
	readonly input: TemplateConfidentialInput;
}

function portExposureValues(
	exposure: TemplateExposure,
	location: TemplateExposureLocation
): TemplateExposureValues {
	const port = location.reservedPorts.get(exposure.name);
	return {
		...(location.addressHostname !== null && {
			[TEMPLATE_EXPOSURE_FIELD.PUBLIC_HOST]: location.addressHostname,
		}),
		...(port !== undefined && {
			[TEMPLATE_EXPOSURE_FIELD.PUBLIC_PORT]: String(port),
		}),
	};
}

function httpExposureValues(
	exposure: TemplateExposure,
	location: TemplateExposureLocation
): TemplateExposureValues {
	const hostname = platformExposureHostname(
		exposure.port,
		location.sandboxId,
		location.platformDomain
	);
	return {
		[TEMPLATE_EXPOSURE_FIELD.PUBLIC_HOST]: hostname,
		[TEMPLATE_EXPOSURE_FIELD.URL]: buildPlatformExposureUrl(
			location.edgePublicOrigin,
			hostname
		).origin,
	};
}

export function templateExposureValues(
	published: readonly TemplateExposure[],
	location: TemplateExposureLocation
): Map<string, TemplateExposureValues> {
	return new Map(
		published.map((exposure) => [
			exposure.name,
			isPortExposure(exposure)
				? portExposureValues(exposure, location)
				: httpExposureValues(exposure, location),
		])
	);
}

export function templateDeploymentAddress(
	published: readonly TemplateExposure[],
	exposures: ReadonlyMap<string, TemplateExposureValues>,
	addressHostname: string | null
): string {
	if (addressHostname !== null) return addressHostname;
	const http =
		published.find(
			(exposure) => exposure.primary && !isPortExposure(exposure)
		) ?? published.find((exposure) => !isPortExposure(exposure));
	return (
		(http && exposures.get(http.name)?.[TEMPLATE_EXPOSURE_FIELD.PUBLIC_HOST]) ??
		''
	);
}

export function resolvedTemplateOutputs(
	manifest: Pick<TemplateManifest, 'outputs'>,
	context: TemplateValueContext
): TemplateResolvedOutput[] {
	return manifest.outputs.flatMap((output) => {
		if (output.kind === TEMPLATE_OUTPUT_KIND.CREDENTIAL) return [];
		try {
			return [
				{
					id: output.id,
					label: output.label,
					kind: output.kind,
					value: resolveTemplateValue(output.value, context),
					copyable: output.copyable,
				},
			];
		} catch (error) {
			if (error instanceof TemplateUnprocessableException) return [];
			throw error;
		}
	});
}

export function templateCredentialOutputs(
	manifest: Pick<TemplateManifest, 'outputs' | 'inputs'>
): TemplateCredentialOutput[] {
	const inputs = templateInputsByName(manifest.inputs);
	return manifest.outputs.flatMap((output) => {
		if (
			output.kind !== TEMPLATE_OUTPUT_KIND.CREDENTIAL ||
			output.value.kind !== TEMPLATE_VALUE_SOURCE_KIND.INPUT
		) {
			return [];
		}
		const input = inputs.get(output.value.input);
		return input && isTemplateConfidentialInput(input)
			? [{ output, input }]
			: [];
	});
}

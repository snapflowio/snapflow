/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MEBIBYTES_PER_GIBIBYTE } from '@snapflow/schemas/template/constants/template.constants';
import { TEMPLATE_INPUT_KIND } from '@snapflow/schemas/template/enums/template-input-kind.enum';
import { TEMPLATE_MEMORY_UNIT } from '@snapflow/schemas/template/enums/template-memory-unit.enum';
import {
	TEMPLATE_PLATFORM_VALUE,
	type TemplatePlatformValue,
} from '@snapflow/schemas/template/enums/template-platform-value.enum';
import { TEMPLATE_VALUE_SOURCE_KIND } from '@snapflow/schemas/template/enums/template-value-source-kind.enum';
import type { TemplateInput } from '@snapflow/schemas/template/schemas/template-input.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type {
	TemplateScalarValueSource,
	TemplateValueSource,
} from '@snapflow/schemas/template/schemas/template-value-source.schema';
import {
	isTemplateConfidentialInput,
	isTemplateInputRequired,
	type TemplateConfidentialInput,
	templateInputsByName,
} from '@snapflow/schemas/template/utils/template-input.util';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateUnprocessableException } from '../exceptions/template-unprocessable.exception';
import type {
	TemplateRuntimeValues,
	TemplateValueContext,
} from '../types/template-value-source.types';

function unresolved(message: string): TemplateUnprocessableException {
	return new TemplateUnprocessableException(
		TemplateErrorCode.VALUE_UNRESOLVED,
		message
	);
}

function platformValue(
	value: TemplatePlatformValue,
	context: TemplateValueContext
): string {
	switch (value) {
		case TEMPLATE_PLATFORM_VALUE.DEPLOYMENT_ID:
			return context.deployment.id;
		case TEMPLATE_PLATFORM_VALUE.DEPLOYMENT_NAME:
			return context.deployment.name;
		case TEMPLATE_PLATFORM_VALUE.DEPLOYMENT_ADDRESS:
			return context.deployment.address;
		case TEMPLATE_PLATFORM_VALUE.EDGE_PUBLIC_IPV4:
			if (context.edgePublicIpv4 === undefined) {
				throw unresolved('The edge public IPv4 address is not configured.');
			}
			return context.edgePublicIpv4;
		case TEMPLATE_PLATFORM_VALUE.SANDBOX_ID:
			return context.sandboxId;
		case TEMPLATE_PLATFORM_VALUE.RESOURCES_CPU:
			return String(context.resources.cpu);
		case TEMPLATE_PLATFORM_VALUE.RESOURCES_MEMORY_MIB:
			return String(context.resources.memoryGiB * MEBIBYTES_PER_GIBIBYTE);
		case TEMPLATE_PLATFORM_VALUE.RESOURCES_GPU_COUNT:
			return String(context.resources.gpu);
	}
}

function inputValue(name: string, context: TemplateValueContext): string {
	const value = context.inputs[name];
	if (value === undefined) {
		throw unresolved(`Input "${name}" has no value.`);
	}
	return String(value);
}

function memoryValue(
	source: Extract<
		TemplateScalarValueSource,
		{ kind: typeof TEMPLATE_VALUE_SOURCE_KIND.MEMORY }
	>,
	context: TemplateValueContext
): string {
	const mebibytes =
		context.resources.memoryGiB * MEBIBYTES_PER_GIBIBYTE * source.fraction;
	const amount =
		source.unit === TEMPLATE_MEMORY_UNIT.GIBIBYTES
			? mebibytes / MEBIBYTES_PER_GIBIBYTE
			: mebibytes;
	return `${Math.floor(amount)}${source.suffix}`;
}

function exposureValue(
	source: Extract<
		TemplateScalarValueSource,
		{ kind: typeof TEMPLATE_VALUE_SOURCE_KIND.EXPOSURE }
	>,
	context: TemplateValueContext
): string {
	const value = context.exposures.get(source.exposure)?.[source.field];
	if (value === undefined) {
		throw unresolved(
			`Exposure "${source.exposure}" has no ${source.field} yet.`
		);
	}
	return value;
}

function scalarValue(
	source: TemplateScalarValueSource,
	context: TemplateValueContext
): string {
	switch (source.kind) {
		case TEMPLATE_VALUE_SOURCE_KIND.LITERAL:
			return source.value;
		case TEMPLATE_VALUE_SOURCE_KIND.INPUT:
			return inputValue(source.input, context);
		case TEMPLATE_VALUE_SOURCE_KIND.PLATFORM:
			return platformValue(source.value, context);
		case TEMPLATE_VALUE_SOURCE_KIND.EXPOSURE:
			return exposureValue(source, context);
		case TEMPLATE_VALUE_SOURCE_KIND.LICENCE:
			if (!context.acceptedLicences.has(source.licence)) {
				throw unresolved(`Licence "${source.licence}" was not accepted.`);
			}
			return source.value;
		case TEMPLATE_VALUE_SOURCE_KIND.MEMORY:
			return memoryValue(source, context);
		case TEMPLATE_VALUE_SOURCE_KIND.SWITCH:
			return context.inputs[source.input] === true
				? source.whenTrue
				: source.whenFalse;
	}
}

export function resolveTemplateValue(
	source: TemplateValueSource,
	context: TemplateValueContext
): string {
	if (source.kind === TEMPLATE_VALUE_SOURCE_KIND.CONCAT) {
		return source.parts.map((part) => scalarValue(part, context)).join('');
	}
	return scalarValue(source, context);
}

function confidentialInput(
	source: TemplateValueSource,
	inputs: ReadonlyMap<string, TemplateInput>
): TemplateConfidentialInput | undefined {
	if (source.kind !== TEMPLATE_VALUE_SOURCE_KIND.INPUT) return undefined;
	const input = inputs.get(source.input);
	return input && isTemplateConfidentialInput(input) ? input : undefined;
}

function secretBindingId(
	input: TemplateConfidentialInput,
	context: TemplateValueContext
): string | undefined {
	const id = context.secretIds.get(input.name);
	if (
		id === undefined &&
		(input.kind === TEMPLATE_INPUT_KIND.GENERATED ||
			isTemplateInputRequired(input))
	) {
		throw unresolved(`Secret input "${input.name}" has no secret.`);
	}
	return id;
}

export function resolveTemplateSecretEnv(
	manifest: Pick<TemplateManifest, 'inputs' | 'runtime'>,
	context: TemplateValueContext
): TemplateRuntimeValues['secretEnv'] {
	const inputs = templateInputsByName(manifest.inputs);
	return Object.entries(manifest.runtime.env).flatMap(([name, source]) => {
		const confidential = confidentialInput(source, inputs);
		const secretId = confidential && secretBindingId(confidential, context);
		return secretId === undefined ? [] : [{ name, secretId }];
	});
}

export function resolveTemplateRuntime(
	manifest: Pick<TemplateManifest, 'inputs' | 'runtime'>,
	context: TemplateValueContext
): TemplateRuntimeValues {
	const inputs = templateInputsByName(manifest.inputs);
	const env = Object.fromEntries(
		Object.entries(manifest.runtime.env)
			.filter(([, source]) => confidentialInput(source, inputs) === undefined)
			.map(([name, source]) => [name, resolveTemplateValue(source, context)])
	);
	const secretEnv = resolveTemplateSecretEnv(manifest, context);
	const command = manifest.runtime.command?.map((source) =>
		resolveTemplateValue(source, context)
	);
	return command === undefined
		? { env, secretEnv }
		: { env, secretEnv, command };
}

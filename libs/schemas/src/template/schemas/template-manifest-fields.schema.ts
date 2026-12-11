/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';
import { httpProtocolUrl } from '../../common/fields/string.field.js';
import { WORKLOAD_LIMITS } from '../../sandbox/constants/workload.constants.js';
import {
	DIGEST_PINNED_IMAGE_PATTERN,
	TEMPLATE_APP_VERSION_PATTERN,
	TEMPLATE_LIMITS,
} from '../constants/template.constants.js';
import { templateDataCompatibilitySchema } from '../enums/template-data-compatibility.enum.js';
import { templateHostAddressAdvertisingSchema } from '../enums/template-host-address-advertising.enum.js';
import { TEMPLATE_IMAGE_KIND } from '../enums/template-image-kind.enum.js';
import { templateExposureSchema } from './template-exposure.schema.js';
import {
	boundedPositiveInteger,
	templateEnvNameSchema,
	templateIdSchema,
} from './template-fields.schema.js';
import { templateInputSchema } from './template-input.schema.js';
import { templateLicenceSchema } from './template-licence.schema.js';
import { templateOutputSchema } from './template-output.schema.js';
import { templatePresentationSchema } from './template-presentation.schema.js';
import { templateResourcesSchema } from './template-resources.schema.js';
import { templateValueSourceSchema } from './template-value-source.schema.js';
import { templateVolumeSchema } from './template-volume.schema.js';
import {
	templateExternalProbeSchema,
	templateWorkloadSchema,
} from './template-workload.schema.js';

export const templateImageSchema = z.discriminatedUnion('kind', [
	z.strictObject({
		kind: z.literal(TEMPLATE_IMAGE_KIND.UPSTREAM),
		reference: z.string().regex(DIGEST_PINNED_IMAGE_PATTERN, {
			error:
				'Upstream images must be pinned as <image>:<tag>@sha256:<digest> with a tag other than latest',
		}),
	}),
	z.strictObject({ kind: z.literal(TEMPLATE_IMAGE_KIND.BUILD) }),
]);

export const templateRuntimeSchema = z.strictObject({
	env: z
		.record(templateEnvNameSchema, templateValueSourceSchema)
		.refine((env) => Object.keys(env).length <= TEMPLATE_LIMITS.envVariables, {
			error: `At most ${TEMPLATE_LIMITS.envVariables} environment variables`,
		}),
	command: z
		.array(templateValueSourceSchema)
		.min(1)
		.max(WORKLOAD_LIMITS.commandArguments)
		.optional(),
});

export const templateManifestFieldsSchema = z.strictObject({
	id: templateIdSchema,
	version: z.strictObject({
		app: z.string().regex(TEMPLATE_APP_VERSION_PATTERN),
		upstream: httpProtocolUrl,
	}),
	image: templateImageSchema,
	presentation: templatePresentationSchema,
	licences: z.array(templateLicenceSchema).max(TEMPLATE_LIMITS.licences),
	resources: templateResourcesSchema,
	inputs: z.array(templateInputSchema).max(TEMPLATE_LIMITS.inputs),
	runtime: templateRuntimeSchema,
	volumes: z.array(templateVolumeSchema).max(TEMPLATE_LIMITS.volumes),
	exposures: z.array(templateExposureSchema).max(TEMPLATE_LIMITS.exposures),
	workload: templateWorkloadSchema,
	externalProbe: templateExternalProbeSchema,
	outputs: z.array(templateOutputSchema).max(TEMPLATE_LIMITS.outputs),
	network: z.strictObject({
		hostAddressAdvertising: templateHostAddressAdvertisingSchema,
		egressBandwidthMbps: boundedPositiveInteger(
			TEMPLATE_LIMITS.egressBandwidthMbps
		).optional(),
	}),
	upgrade: z.strictObject({
		dataCompatibility: templateDataCompatibilitySchema,
	}),
});

export type TemplateManifestFields = z.output<
	typeof templateManifestFieldsSchema
>;

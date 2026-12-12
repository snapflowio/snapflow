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
import { queryBoolean } from '../../common/fields/query.field.js';
import { safeDisplayString } from '../../common/fields/string.field.js';
import { uniqueItemsBy } from '../../common/refinements/unique-items.refinement.js';
import { contract } from '../../common/utils/contract.util.js';
import {
	TEMPLATE_LIMITS,
	TEMPLATE_RESERVED_ENV_PREFIX,
} from '../constants/template.constants.js';
import {
	boundedPositiveInteger,
	isReservedTemplateEnvName,
	templateEnvNameSchema,
	templateExposureNameSchema,
	templateIdentifierSchema,
	templatePortSchema,
	templateVersionKeySchema,
} from './template-fields.schema.js';
import { templateLicenceRevisionSchema } from './template-licence.schema.js';

export const templateInputValuesSchema = contract(
	'TemplateInputValues',
	z.record(
		templateIdentifierSchema,
		z.union([
			z.string().max(TEMPLATE_LIMITS.secretValueLength),
			z.int(),
			z.boolean(),
		])
	)
);

export const templateLicenceAcceptanceRequestSchema = contract(
	'TemplateLicenceAcceptanceRequest',
	z.strictObject({
		id: templateIdentifierSchema,
		revision: templateLicenceRevisionSchema,
	})
);

const acceptLicences = z
	.array(templateLicenceAcceptanceRequestSchema)
	.max(TEMPLATE_LIMITS.licences)
	.check(uniqueItemsBy((acceptance: { id: string }) => acceptance.id));

export const templateResourceOverridesSchema = contract(
	'TemplateResourceOverrides',
	z.strictObject({
		cpu: boundedPositiveInteger(TEMPLATE_LIMITS.cpu).optional(),
		memoryGiB: boundedPositiveInteger(TEMPLATE_LIMITS.memoryGiB).optional(),
		diskGiB: boundedPositiveInteger(TEMPLATE_LIMITS.diskGiB).optional(),
	})
);

export const templateVolumeOverridesSchema = contract(
	'TemplateVolumeOverrides',
	z.record(
		templateIdentifierSchema,
		z.strictObject({
			sizeGiB: boundedPositiveInteger(TEMPLATE_LIMITS.volumeSizeGiB),
		})
	)
);

export const templateDeploymentNameSchema = safeDisplayString
	.min(1)
	.max(TEMPLATE_LIMITS.deploymentNameLength);

export const templateExtraEnvNameSchema = templateEnvNameSchema.refine(
	(name) => !isReservedTemplateEnvName(name),
	{ error: `Names starting with ${TEMPLATE_RESERVED_ENV_PREFIX} are reserved` }
);

export const templateEnvVariableRequestSchema = contract(
	'TemplateEnvVariableRequest',
	z
		.strictObject({
			name: templateExtraEnvNameSchema,
			secret: z.boolean().meta({
				description:
					'Stores the value as an organization secret and never returns it',
			}),
			value: z.string().max(TEMPLATE_LIMITS.envValueLength).optional().meta({
				description:
					'Required for plain variables and new secrets; omit it to keep the current value of a secret',
			}),
		})
		.refine((variable) => variable.secret || variable.value !== undefined, {
			error: 'Set a value for a plain variable',
			path: ['value'],
		})
);

export const templateEnvVariablesRequestSchema = z
	.array(templateEnvVariableRequestSchema)
	.max(TEMPLATE_LIMITS.envVariables)
	.check(uniqueItemsBy((variable: { name: string }) => variable.name))
	.meta({
		description:
			'Extra environment variables of the app; names the template sets cannot be overridden',
	});

export const templatePublicPortsSchema = contract(
	'TemplatePublicPorts',
	z
		.record(templateExposureNameSchema, templatePortSchema)
		.refine((ports) => Object.keys(ports).length <= TEMPLATE_LIMITS.exposures, {
			error: `At most ${TEMPLATE_LIMITS.exposures} public ports`,
		})
		.meta({
			description:
				'Chosen public port per TCP or UDP exposure, from the reserved public ports; other exposures get an assigned port',
		})
);

export const deployTemplateRequestFieldsSchema = z.strictObject({
	name: templateDeploymentNameSchema,
	versionKey: templateVersionKeySchema.optional().meta({
		description:
			'The version the caller reviewed; the deploy fails when the deployable version differs',
	}),
	inputs: templateInputValuesSchema.optional(),
	acceptLicences: acceptLicences.optional(),
	resources: templateResourceOverridesSchema.optional(),
	volumes: templateVolumeOverridesSchema.optional(),
	env: templateEnvVariablesRequestSchema.optional(),
	publicPorts: templatePublicPortsSchema.optional(),
});

export const quoteTemplateRequestFieldsSchema = z.strictObject({
	inputs: templateInputValuesSchema.optional(),
	resources: templateResourceOverridesSchema.optional(),
});

export function createDeployTemplateRequestSchema<Placement extends z.ZodType>(
	placement: Placement
) {
	return contract(
		'DeployTemplate',
		deployTemplateRequestFieldsSchema.extend({
			placement: placement.optional(),
		})
	);
}

export function createQuoteTemplateRequestSchema<Placement extends z.ZodType>(
	placement: Placement
) {
	return contract(
		'TemplateQuoteRequest',
		quoteTemplateRequestFieldsSchema.extend({ placement })
	);
}

export const updateTemplateDeploymentRequestSchema = contract(
	'UpdateTemplateDeployment',
	z
		.strictObject({
			name: templateDeploymentNameSchema.optional(),
			inputs: templateInputValuesSchema.optional(),
			env: templateEnvVariablesRequestSchema.optional().meta({
				description:
					'Replaces all extra environment variables; omit it to keep them',
			}),
			publicPorts: templatePublicPortsSchema.optional().meta({
				description:
					'Replaces all chosen public ports; omit it to keep them, send {} to use assigned ports',
			}),
		})
		.refine(
			(update) => Object.values(update).some((field) => field !== undefined),
			{
				error:
					'Change the name, an input, the environment variables or the public ports',
			}
		)
);

export const upgradeTemplateDeploymentRequestSchema = contract(
	'UpgradeTemplateDeployment',
	z.strictObject({
		versionKey: templateVersionKeySchema.optional().meta({
			description:
				'The version the caller reviewed; the upgrade fails when the deployable version differs',
		}),
		inputs: templateInputValuesSchema.optional(),
		acceptLicences: acceptLicences.optional(),
	})
);

export const deleteTemplateDeploymentQuerySchema = z.strictObject({
	deleteData: queryBoolean().meta({
		description:
			'Also delete the volumes and generated secrets; user secrets and licence acceptances are always kept',
	}),
});

export type TemplateInputValues = z.output<typeof templateInputValuesSchema>;
export type TemplateInputValue = TemplateInputValues[string];
export type TemplateLicenceAcceptanceRequest = z.output<
	typeof templateLicenceAcceptanceRequestSchema
>;
export type TemplateResourceOverrides = z.output<
	typeof templateResourceOverridesSchema
>;
export type TemplateVolumeOverrides = z.output<
	typeof templateVolumeOverridesSchema
>;
export type TemplateEnvVariableRequest = z.output<
	typeof templateEnvVariableRequestSchema
>;
export type TemplatePublicPorts = z.output<typeof templatePublicPortsSchema>;
export type DeployTemplateRequestFields = z.output<
	typeof deployTemplateRequestFieldsSchema
>;
export type QuoteTemplateRequestFields = z.output<
	typeof quoteTemplateRequestFieldsSchema
>;
export type UpdateTemplateDeploymentRequest = z.output<
	typeof updateTemplateDeploymentRequestSchema
>;
export type UpgradeTemplateDeploymentRequest = z.output<
	typeof upgradeTemplateDeploymentRequestSchema
>;
export type DeleteTemplateDeploymentQuery = z.output<
	typeof deleteTemplateDeploymentQuerySchema
>;

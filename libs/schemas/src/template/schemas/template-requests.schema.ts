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
import { TEMPLATE_LIMITS } from '../constants/template.constants.js';
import {
	boundedPositiveInteger,
	templateIdentifierSchema,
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

export const deployTemplateRequestFieldsSchema = z.strictObject({
	name: templateDeploymentNameSchema,
	versionKey: templateVersionKeySchema.optional().meta({
		description:
			'Deploy this version instead of the deployable one; only a system administrator credential that may verify templates can choose a version that is not deployable yet',
	}),
	inputs: templateInputValuesSchema.optional(),
	acceptLicences: acceptLicences.optional(),
	resources: templateResourceOverridesSchema.optional(),
	volumes: templateVolumeOverridesSchema.optional(),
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
		})
		.refine(
			(update) => update.name !== undefined || update.inputs !== undefined,
			{ error: 'Change the name or at least one input' }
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

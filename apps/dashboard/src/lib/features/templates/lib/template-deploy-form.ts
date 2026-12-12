/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type DeployTemplate,
	PlacementKind,
	type SandboxPlacementRequest,
	type Template,
	type TemplateQuoteRequest,
} from '@snapflow/api-client';
import { PLACEMENT_LOCATION_LIMIT } from '@snapflow/schemas/location/constants/location.constants';
import { TEMPLATE_LIMITS } from '@snapflow/schemas/template/constants/template.constants';
import { templateDeploymentNameSchema } from '@snapflow/schemas/template/schemas/template-requests.schema';
import * as z from 'zod';
import {
	defaultTemplateEnvValues,
	templateEnvFieldsSchema,
	templateEnvIssues,
	toTemplateEnvRequest,
} from '#lib/features/templates/lib/template-env-variables.ts';
import {
	defaultTemplateFormInputs,
	prefilledTemplateFormInputs,
	type TemplateFormInputs,
	type TemplateInputSearch,
	templateInputIssues,
	templateInputValues,
} from '#lib/features/templates/lib/template-input-values.ts';
import {
	requiredTemplateLicences,
	templateLicenceAcceptances,
} from '#lib/features/templates/lib/template-licences.ts';
import {
	defaultTemplatePublicPortValues,
	templatePublicPortIssues,
	toTemplatePublicPorts,
} from '#lib/features/templates/lib/template-public-ports.ts';
import {
	TEMPLATE_RESOURCE_KEYS,
	TEMPLATE_RESOURCE_UNIT,
	type TemplateResourceKey,
	templateResourceFloors,
} from '#lib/features/templates/lib/template-resources.ts';
import { parseWholeNumber } from '#lib/utils/format.ts';

const NAME_MESSAGE = `Use 1 to ${TEMPLATE_LIMITS.deploymentNameLength} characters without links or markup`;
const LICENCE_MESSAGE = 'Accept this licence to deploy';

const RESOURCE_MAXIMUM = {
	cpu: TEMPLATE_LIMITS.cpu,
	memoryGiB: TEMPLATE_LIMITS.memoryGiB,
	diskGiB: TEMPLATE_LIMITS.diskGiB,
} as const satisfies Record<TemplateResourceKey, number>;

const deployFieldsSchema = z
	.object({
		name: z.string(),
		inputs: z.record(z.string(), z.union([z.string(), z.boolean()])),
		resources: z.object({
			cpu: z.string(),
			memoryGiB: z.string(),
			diskGiB: z.string(),
		}),
		volumes: z.record(z.string(), z.string()),
		licences: z.record(z.string(), z.boolean()),
		locations: z.array(z.string()).max(PLACEMENT_LOCATION_LIMIT),
		ownMachinesOnly: z.boolean(),
		publicPorts: z.record(z.string(), z.string()),
	})
	.extend(templateEnvFieldsSchema.shape);

export type TemplateDeployValues = z.output<typeof deployFieldsSchema>;

type DeployField =
	| 'inputs'
	| 'resources'
	| 'volumes'
	| 'licences'
	| 'publicPorts';

const QUOTE_FIELDS: ReadonlySet<PropertyKey> = new Set<DeployField>([
	'inputs',
	'resources',
]);

function resourceMessage(key: TemplateResourceKey, minimum: number): string {
	return `Use a whole number of ${TEMPLATE_RESOURCE_UNIT[key]} from ${minimum} to ${RESOURCE_MAXIMUM[key]}`;
}

export function addDeploymentNameIssue(
	name: string,
	context: z.RefinementCtx
): void {
	if (!templateDeploymentNameSchema.safeParse(name.trim()).success) {
		context.addIssue({ code: 'custom', path: ['name'], message: NAME_MESSAGE });
	}
}

type DeployRefinement = (
	template: Template,
	values: TemplateDeployValues,
	context: z.RefinementCtx
) => void;

function addFieldIssue(
	context: z.RefinementCtx,
	path: readonly [DeployField, string],
	message: string
): void {
	context.addIssue({ code: 'custom', path: [...path], message });
}

const refineInputs: DeployRefinement = (template, values, context) => {
	for (const issue of templateInputIssues(template, values.inputs)) {
		addFieldIssue(context, ['inputs', issue.input], issue.message);
	}
};

const refineResources: DeployRefinement = (template, values, context) => {
	const floors = templateResourceFloors(
		template,
		templateInputValues(template, values.inputs)
	);
	for (const key of TEMPLATE_RESOURCE_KEYS) {
		const value = parseWholeNumber(
			values.resources[key],
			floors[key],
			RESOURCE_MAXIMUM[key]
		);
		if (value === null) {
			addFieldIssue(
				context,
				['resources', key],
				resourceMessage(key, floors[key])
			);
		}
	}
};

const refineVolumes: DeployRefinement = (template, values, context) => {
	for (const volume of template.volumes) {
		const { minimum, maximum } = volume.sizeGiB;
		const value = parseWholeNumber(
			values.volumes[volume.name] ?? '',
			minimum,
			maximum
		);
		if (value === null) {
			addFieldIssue(
				context,
				['volumes', volume.name],
				`Use a whole number of GiB from ${minimum} to ${maximum}`
			);
		}
	}
};

const refineLicences: DeployRefinement = (template, values, context) => {
	for (const licence of requiredTemplateLicences(template)) {
		if (!values.licences[licence.id]) {
			addFieldIssue(context, ['licences', licence.id], LICENCE_MESSAGE);
		}
	}
};

const refinePublicPorts: DeployRefinement = (template, values, context) => {
	for (const issue of templatePublicPortIssues(
		template,
		values.publicPorts,
		templateInputValues(template, values.inputs)
	)) {
		addFieldIssue(context, ['publicPorts', issue.exposure], issue.message);
	}
};

const refineEnv: DeployRefinement = (template, values, context) => {
	for (const issue of templateEnvIssues(template, values)) {
		context.addIssue({
			code: 'custom',
			path: [issue.field],
			message: issue.message,
		});
	}
};

const DEPLOY_REFINEMENTS: readonly DeployRefinement[] = [
	refineInputs,
	refineResources,
	refineVolumes,
	refineLicences,
	refinePublicPorts,
	refineEnv,
];

export function templateDeploySchema(template: Template) {
	return deployFieldsSchema.superRefine((values, context) => {
		addDeploymentNameIssue(values.name, context);
		for (const refine of DEPLOY_REFINEMENTS) refine(template, values, context);
	});
}

export function defaultTemplateDeployValues(
	template: Template,
	search: TemplateInputSearch
): TemplateDeployValues {
	const inputs: TemplateFormInputs = {
		...defaultTemplateFormInputs(template),
		...prefilledTemplateFormInputs(template, search),
	};
	return {
		name: template.presentation.name,
		inputs,
		resources: {
			cpu: String(template.resources.cpu.recommended),
			memoryGiB: String(template.resources.memoryGiB.recommended),
			diskGiB: String(template.resources.diskGiB.recommended),
		},
		volumes: Object.fromEntries(
			template.volumes.map((volume) => [
				volume.name,
				String(volume.sizeGiB.default),
			])
		),
		licences: Object.fromEntries(
			requiredTemplateLicences(template).map((licence) => [licence.id, false])
		),
		locations: [],
		ownMachinesOnly: false,
		publicPorts: defaultTemplatePublicPortValues(template),
		...defaultTemplateEnvValues(),
	};
}

export function canQuoteTemplate(
	template: Template,
	values: TemplateDeployValues
): boolean {
	const result = templateDeploySchema(template).safeParse(values);
	return (
		result.success ||
		result.error.issues.every((issue) => !QUOTE_FIELDS.has(issue.path[0] ?? ''))
	);
}

function toPlacement(values: TemplateDeployValues): SandboxPlacementRequest {
	return {
		kind: PlacementKind.Flexible,
		locations: values.locations.length > 0 ? values.locations : undefined,
		ownMachinesOnly: values.ownMachinesOnly || undefined,
	};
}

function toResources(values: TemplateDeployValues) {
	return {
		cpu: Number(values.resources.cpu),
		memoryGiB: Number(values.resources.memoryGiB),
		diskGiB: Number(values.resources.diskGiB),
	};
}

export function toTemplateQuoteRequest(
	template: Template,
	values: TemplateDeployValues
): TemplateQuoteRequest {
	return {
		inputs: templateInputValues(template, values.inputs),
		resources: toResources(values),
		placement: toPlacement(values),
	};
}

export function toDeployTemplate(
	template: Template,
	values: TemplateDeployValues
): DeployTemplate {
	return {
		name: values.name.trim(),
		inputs: templateInputValues(template, values.inputs),
		acceptLicences: templateLicenceAcceptances(template),
		resources: toResources(values),
		volumes: Object.fromEntries(
			template.volumes.map((volume) => [
				volume.name,
				{ sizeGiB: Number(values.volumes[volume.name]) },
			])
		),
		env: toTemplateEnvRequest(values),
		publicPorts: toTemplatePublicPorts(
			template,
			values.publicPorts,
			templateInputValues(template, values.inputs)
		),
		placement: toPlacement(values),
	};
}

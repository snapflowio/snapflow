/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { sandboxTerminationSchema } from '@snapflow/schemas/sandbox/schemas/sandbox-termination.schema';
import { templateOutputKindSchema } from '@snapflow/schemas/template/enums/template-output-kind.enum';
import {
	createDeployTemplateRequestSchema,
	templateInputValuesSchema,
	templatePublicPortsSchema,
} from '@snapflow/schemas/template/schemas/template-requests.schema';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { sandboxPlacementRequestSchema } from '../../sandbox/dto/sandbox-placement.dto';
import { templateDeploymentFailureSchema } from '../enums/template-deployment-failure.enum';
import { templateDeploymentPhaseSchema } from '../enums/template-deployment-phase.enum';

export const deployTemplateRequestSchema = createDeployTemplateRequestSchema(
	sandboxPlacementRequestSchema
);

export type DeployTemplateRequestDto = z.output<
	typeof deployTemplateRequestSchema
>;

export const templateDeploymentOutputSchema = contract(
	'TemplateDeploymentOutput',
	z.object({
		id: z.string(),
		label: z.string(),
		kind: templateOutputKindSchema,
		value: z.string(),
		copyable: z.boolean(),
	})
);

export const templateDeploymentEnvVariableSchema = contract(
	'TemplateDeploymentEnvVariable',
	z.object({
		name: z.string(),
		secret: z.boolean(),
		value: z.string().nullable().meta({
			description: 'Value of a plain variable; null for secrets',
		}),
	})
);

export const templateDeploymentSchema = contract(
	'TemplateDeployment',
	z.object({
		id: z.uuid(),
		organizationId: z.uuid(),
		templateId: z.string(),
		name: z.string(),
		slug: z.string().meta({
			description:
				'DNS label of the deployment; the address of game servers and databases is <slug>.<platform domain>',
		}),
		versionKey: z.string(),
		previousVersionKey: z.string().nullable(),
		deployableVersionKey: z.string().nullable().meta({
			description:
				'Version new deployments use; an upgrade is available when it differs from versionKey',
		}),
		sandboxId: z.string(),
		phase: templateDeploymentPhaseSchema,
		phaseChangedAt: z.iso.datetime(),
		address: z.string().nullable().meta({
			description: 'Stable public hostname of the deployment, when it has one',
		}),
		inputs: templateInputValuesSchema.meta({
			description: 'Input values without secrets',
		}),
		env: z.array(templateDeploymentEnvVariableSchema).meta({
			description:
				'Extra environment variables; secret values are never returned',
		}),
		publicPorts: templatePublicPortsSchema,
		outputs: z.array(templateDeploymentOutputSchema).meta({
			description:
				'Connection details; credentials are served only by the credentials endpoint',
		}),
		externalProbeAt: nullableTimestamp,
		externalProbeOk: z.boolean().nullable().meta({
			description:
				'Whether the last check from outside, through the edge, reached the app',
		}),
		errorCode: templateDeploymentFailureSchema.nullable(),
		errorReason: z.string().nullable(),
		termination: sandboxTerminationSchema.nullable().meta({
			description:
				'How the app last exited: reason, exit code and time; null while it has not exited',
		}),
		createdAt: z.iso.datetime(),
		updatedAt: z.iso.datetime(),
	})
);

export type TemplateDeploymentDto = z.input<typeof templateDeploymentSchema>;

export type TemplateDeploymentEnvVariableDto = z.input<
	typeof templateDeploymentEnvVariableSchema
>;

export const templateDeploymentPageSchema = cursorPage(
	'TemplateDeploymentPage',
	templateDeploymentSchema
);

export type TemplateDeploymentPageDto = z.input<
	typeof templateDeploymentPageSchema
>;

export const templateDeploymentCredentialSchema = contract(
	'TemplateDeploymentCredential',
	z.object({
		id: z.string(),
		label: z.string(),
		value: z.string(),
		copyable: z.boolean(),
	})
);

export const templateDeploymentCredentialsSchema = contract(
	'TemplateDeploymentCredentials',
	z.object({
		credentials: z.array(templateDeploymentCredentialSchema),
	})
);

export type TemplateDeploymentCredentialsDto = z.input<
	typeof templateDeploymentCredentialsSchema
>;

export const templateDeploymentParamsSchema = z.strictObject({
	deploymentId: z.uuid(),
});

export type TemplateDeploymentParamsDto = z.output<
	typeof templateDeploymentParamsSchema
>;

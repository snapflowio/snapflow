/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { ComposeSourceType } from '@snapflow/schemas/compose/enums/compose-source-type.enum';
import {
	APP_NAME_MAX_LENGTH,
	APP_NAME_PATTERN,
} from '@snapflow/schemas/service/constants/app-name.constants';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import * as z from 'zod';
import {
	createApplicationSchema,
	saveApplicationEnvironmentSchema,
	updateApplicationSchema,
} from '../../application/dto/application.dto';
import {
	saveApplicationBuildSchema,
	saveDockerfileSourceSchema,
	saveDockerSourceSchema,
	saveGitSourceSchema,
} from '../../application/dto/application-source.dto';
import {
	saveComposeEnvironmentSchema,
	updateComposeSchema,
} from '../../compose/dto/compose.dto';
import {
	saveComposeFileSchema,
	saveComposeGitSourceSchema,
} from '../../compose/dto/compose-source.dto';
import {
	databaseDefinitionSchema,
	saveDatabaseExternalPortSchema,
	updateDatabaseSchema,
} from '../../database/dto/database.dto';
import { createDomainSchema } from '../../domain/dto/domain.dto';
import { updateEnvironmentSchema } from '../../environment/dto/environment.dto';
import { updateProjectSchema } from '../../project/dto/project.dto';
import { BASIC_AUTH_BCRYPT_COST } from '../../service/constants/service.constants';
import { createServiceBasicAuthSchema } from '../../service/dto/service-basic-auth.dto';
import { serviceMaintenanceBundleSchema } from '../../service/dto/service-maintenance.dto';
import { createServiceMountSchema } from '../../service/dto/service-mount.dto';
import { createServicePatchSchema } from '../../service/dto/service-patch.dto';
import { createServicePortSchema } from '../../service/dto/service-port.dto';
import { createServiceRedirectSchema } from '../../service/dto/service-redirect.dto';
import { createTagSchema } from '../../tag/dto/tag.dto';
import { PROJECT_TRANSFER_LIMITS } from '../constants/project-transfer.constants';

const BCRYPT_HASH_PATTERN = new RegExp(
	`^\\$2[aby]\\$${BASIC_AUTH_BCRYPT_COST}\\$[./A-Za-z0-9]{53}$`
);

const EXCLUDED_SETTINGS = {
	name: true,
	description: true,
	machineId: true,
} as const;

const tags = z.array(createTagSchema);

const resourcesSchema = z.object({
	tags,
	mounts: z.array(createServiceMountSchema),
	ports: z.array(createServicePortSchema),
	redirects: z.array(createServiceRedirectSchema),
	basicAuth: z.array(
		createServiceBasicAuthSchema.omit({ password: true }).extend({
			passwordHash: z.string().regex(BCRYPT_HASH_PATTERN),
		})
	),
	patches: z.array(
		z.object({ file: createServicePatchSchema, enabled: z.boolean() })
	),
	maintenance: serviceMaintenanceBundleSchema,
	domains: z.array(
		z.object({
			route: createDomainSchema,
			generated: z.boolean(),
			enabled: z.boolean(),
		})
	),
});

export type ServiceResourceBundle = z.input<typeof resourcesSchema>;

export type ImportedServiceResources = z.output<typeof resourcesSchema>;

const serviceIdentityShape = {
	name: createApplicationSchema.shape.name,
	description: z.string().nullable(),
	appName: z.string().max(APP_NAME_MAX_LENGTH).regex(APP_NAME_PATTERN),
};

export const applicationBundleSettingsSchema = updateApplicationSchema
	.omit(EXCLUDED_SETTINGS)
	.strip();

export const applicationBundleBuildSchema = saveApplicationBuildSchema.strip();

const applicationBundleSchema = z.object({
	kind: z.literal(ServiceKind.APPLICATION),
	settings: applicationBundleSettingsSchema,
	environment: saveApplicationEnvironmentSchema.omit({
		expectedEnv: true,
		expectedBuildArgs: true,
		expectedBuildSecrets: true,
		expectedPreviewEnv: true,
		expectedPreviewBuildArgs: true,
		expectedPreviewBuildSecrets: true,
	}),
	build: applicationBundleBuildSchema,
	source: z
		.discriminatedUnion('type', [
			z.object({
				type: z.literal(ApplicationSourceType.DOCKER),
				input: saveDockerSourceSchema,
			}),
			z.object({
				type: z.literal(ApplicationSourceType.GIT),
				input: saveGitSourceSchema,
			}),
			z.object({
				type: z.literal(ApplicationSourceType.DOCKERFILE),
				input: saveDockerfileSourceSchema.omit({
					expectedDockerfileContent: true,
				}),
			}),
		])
		.nullable(),
});

export type ApplicationBundle = z.input<typeof applicationBundleSchema>;

export type ImportedApplication = z.output<typeof applicationBundleSchema>;

export const composeBundleSettingsSchema = updateComposeSchema
	.omit(EXCLUDED_SETTINGS)
	.strip();

const composeBundleSchema = z.object({
	kind: z.literal(ServiceKind.COMPOSE),
	templateId: z.string().nullable(),
	settings: composeBundleSettingsSchema,
	environment: saveComposeEnvironmentSchema.omit({ expectedEnv: true }),
	source: z
		.discriminatedUnion('type', [
			z.object({
				type: z.literal(ComposeSourceType.RAW),
				input: saveComposeFileSchema,
			}),
			z.object({
				type: z.literal(ComposeSourceType.GIT),
				input: saveComposeGitSourceSchema,
			}),
		])
		.nullable(),
});

export type ComposeBundle = z.input<typeof composeBundleSchema>;

export type ImportedCompose = z.output<typeof composeBundleSchema>;

export const databaseBundleSettingsSchema = updateDatabaseSchema
	.omit(EXCLUDED_SETTINGS)
	.strip();

const databaseBundleSchema = z.object({
	kind: z.literal(ServiceKind.DATABASE),
	settings: databaseBundleSettingsSchema,
	definition: databaseDefinitionSchema,
	env: z.string(),
	externalPort: saveDatabaseExternalPortSchema.shape.externalPort,
});

export type DatabaseBundle = z.input<typeof databaseBundleSchema>;

export type ImportedDatabase = z.output<typeof databaseBundleSchema>;

export const serviceBundleSchema = z.object({
	...serviceIdentityShape,
	resources: resourcesSchema,
	configuration: z.discriminatedUnion('kind', [
		applicationBundleSchema,
		composeBundleSchema,
		databaseBundleSchema,
	]),
});

export type ServiceBundle = z.input<typeof serviceBundleSchema>;

export type ServiceBundleConfiguration = ServiceBundle['configuration'];

export type ImportedService = z.output<typeof serviceBundleSchema>;

const environmentBundleSchema = updateEnvironmentSchema
	.omit({ deployTarget: true, machineId: true, expectedEnv: true })
	.required()
	.extend({
		description: z.string(),
		isDefault: z.boolean(),
		services: z.array(serviceBundleSchema),
	})
	.strip();

export type EnvironmentBundle = z.input<typeof environmentBundleSchema>;

export type ImportedEnvironment = z.output<typeof environmentBundleSchema>;

export const projectBundleSchema = z.object({
	exportedAt: z.iso.datetime(),
	project: updateProjectSchema
		.omit({ tagIds: true, expectedEnv: true })
		.required()
		.strip()
		.extend({ tags }),
	environments: z
		.array(environmentBundleSchema)
		.max(PROJECT_TRANSFER_LIMITS.ENVIRONMENTS)
		.refine(
			(environments) =>
				environments.reduce(
					(total, { services }) => total + services.length,
					0
				) <= PROJECT_TRANSFER_LIMITS.SERVICES
		),
	warnings: z.array(z.string()),
});

export type ImportedProject = z.output<typeof projectBundleSchema>;

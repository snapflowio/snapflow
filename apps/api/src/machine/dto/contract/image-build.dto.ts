/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { httpProtocolUrl } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { GIT_COMMIT_PATTERN } from '@snapflow/schemas/git-provider/constants/git-provider.constants';
import { servicePatchTypeSchema } from '@snapflow/schemas/service/enums/service-patch-type.enum';
import * as z from 'zod';
import { positiveInteger } from '../../../common/dto/fields/number.field';
import { imageBuildKindSchema } from '../../enums/image-build-kind.enum';
import { nonBlankString } from '../fields/machine-contract.field';
import { registrySchema } from './registry.dto';
import { workloadResourcesSchema } from './workload-spec.dto';

const buildValues = z.record(z.string(), z.string());

export const buildContextSchema = contract(
	'BuildContext',
	z.object({ hash: nonBlankString, downloadUrl: httpProtocolUrl })
);

export type BuildContext = z.input<typeof buildContextSchema>;

export const buildGitHttpAuthenticationSchema = contract(
	'BuildGitHttpAuthentication',
	z.object({
		username: z.string(),
		password: nonBlankString,
		expiresAt: z.iso.datetime().optional(),
	})
);

export const buildGitSourceSchema = contract(
	'BuildGitSource',
	z.object({
		url: nonBlankString.meta({
			description: 'Repository address without credentials',
		}),
		commit: z.string().regex(GIT_COMMIT_PATTERN),
		submodules: z.boolean(),
		lfs: z.boolean(),
		http: buildGitHttpAuthenticationSchema.optional(),
	})
);

export type BuildGitSource = z.input<typeof buildGitSourceSchema>;

export const buildSourcePatchSchema = contract(
	'BuildSourcePatch',
	z.object({
		type: servicePatchTypeSchema,
		filePath: nonBlankString.meta({
			description: 'File to change, relative to the source root',
		}),
		content: z.string(),
	})
);

export type BuildSourcePatch = z.input<typeof buildSourcePatchSchema>;

export const imageBuildDefinitionSchema = contract(
	'ImageBuildDefinition',
	z.object({
		kind: imageBuildKindSchema,
		directory: z.string().optional().meta({
			description: 'Directory of the application, relative to the source root',
		}),
		dockerfile: nonBlankString.optional().meta({
			description: 'Dockerfile content used instead of one from the source',
		}),
		dockerfilePath: z.string().optional().meta({
			description: 'Dockerfile path, relative to the directory',
		}),
		contextPath: z.string().optional().meta({
			description:
				'Build context, relative to the source root; omitted uses the directory of the Dockerfile',
		}),
		target: z.string().optional(),
		environmentFile: nonBlankString.optional().meta({
			description:
				'Content of the .env file written next to the Dockerfile before the build',
		}),
		publishDirectory: z.string().optional().meta({
			description: 'Directory of the static files to serve',
		}),
		singlePageApp: z.boolean(),
		variables: buildValues.meta({
			description:
				'Values that are not secret and stay readable in the build log; an argument or secret with the same name wins',
		}),
		arguments: buildValues,
		secrets: buildValues,
		secretsDigest: z.string().optional().meta({
			description:
				'Keyed digest of the secrets, so a changed secret invalidates cached steps',
		}),
		cacheScope: z.string().optional(),
		cleanCache: z.boolean(),
	})
);

export type ImageBuildDefinition = z.input<typeof imageBuildDefinitionSchema>;

export const buildReservationSchema = contract(
	'BuildReservation',
	z
		.object({
			assignmentGeneration: positiveInteger,
			resources: workloadResourcesSchema,
		})
		.meta({
			description:
				'Capacity the build holds under the workload of the job, metered while the build runs',
		})
);

export const buildImagePayloadSchema = contract(
	'BuildImagePayload',
	z
		.object({
			image: nonBlankString,
			ownerId: nonBlankString,
			contexts: z.array(buildContextSchema),
			git: buildGitSourceSchema.optional(),
			patches: z.array(buildSourcePatchSchema).meta({
				description:
					'Changes made to the fetched source before the build reads it, in this order',
			}),
			definition: imageBuildDefinitionSchema,
			timeoutSeconds: positiveInteger,
			reservation: buildReservationSchema.optional(),
			pushToInternalRegistry: z.boolean(),
			registry: registrySchema.optional(),
			sourceRegistries: z.array(registrySchema),
			mirrorRegistry: registrySchema,
		})
		.superRefine((payload, context) => {
			if (payload.pushToInternalRegistry && payload.registry === undefined) {
				context.addIssue({
					code: 'custom',
					path: ['registry'],
					message: 'Required when pushing to the internal registry',
				});
			}
		})
);

export type BuildImagePayload = z.input<typeof buildImagePayloadSchema>;

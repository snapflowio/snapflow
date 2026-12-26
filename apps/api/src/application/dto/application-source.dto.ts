/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { APPLICATION_DEFAULTS } from '@snapflow/schemas/application/constants/application.constants';
import { buildTypeSchema } from '@snapflow/schemas/application/enums/build-type.enum';
import {
	dockerfileContentField,
	dropArchiveHashField,
	dropArchiveSizeField,
} from '@snapflow/schemas/application/fields/application-source.field';
import {
	buildPathField,
	buildTokenField,
} from '@snapflow/schemas/application/fields/build-setting.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { imageReferenceField } from '@snapflow/schemas/registry/fields/image-reference.field';
import * as z from 'zod';
import { expectedTextField } from '../../common/dto/fields/expected-text.field';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import {
	gitProviderSourceSchema,
	gitRemoteSourceSchema,
	gitSourceShape,
	saveGitProviderSourceShape,
	saveGitSourceShape,
} from '../../git-source/dto/git-source.dto';

const sourceDirectoryField = buildPathField
	.default(APPLICATION_DEFAULTS.BUILD_PATH)
	.meta({ description: 'Directory of the application inside the source' });

export const saveDockerSourceSchema = contract(
	'SaveDockerSource',
	z.strictObject({
		dockerImage: imageReferenceField.meta({ example: 'traefik/whoami' }),
		username: z.string().nullable().optional(),
		password: z.string().nullable().optional(),
		registryUrl: z.string().nullable().optional(),
	})
);

export type SaveDockerSourceDto = z.output<typeof saveDockerSourceSchema>;

export const saveGitProviderSourceSchema = contract(
	'SaveGitProviderSource',
	z.strictObject({
		...saveGitProviderSourceShape,
		buildPath: sourceDirectoryField,
	})
);

export type SaveGitProviderSourceDto = z.output<
	typeof saveGitProviderSourceSchema
>;

export const saveGitSourceSchema = contract(
	'SaveGitSource',
	z.strictObject({ ...saveGitSourceShape, buildPath: sourceDirectoryField })
);

export type SaveGitSourceDto = z.output<typeof saveGitSourceSchema>;

export const saveDockerfileSourceSchema = contract(
	'SaveDockerfileSource',
	z.strictObject({
		dockerfileContent: dockerfileContentField,
		expectedDockerfileContent: expectedTextField,
	})
);

export type SaveDockerfileSourceDto = z.output<
	typeof saveDockerfileSourceSchema
>;

export const createDropUploadSchema = contract(
	'CreateDropUpload',
	z.strictObject({
		hash: dropArchiveHashField,
		sizeBytes: dropArchiveSizeField,
	})
);

export type CreateDropUploadDto = z.output<typeof createDropUploadSchema>;

export const dropUploadSchema = contract(
	'DropUpload',
	z.object({
		url: z.url().meta({
			description:
				'Upload the zip file here with one PUT request of exactly the given size',
		}),
		contentType: z.string().meta({
			description: 'Content-Type header the upload request must send',
		}),
		expiresAt: z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE }),
	})
);

export type DropUploadDto = z.input<typeof dropUploadSchema>;

export const saveDropSourceSchema = contract(
	'SaveDropSource',
	z.strictObject({
		hash: dropArchiveHashField,
		buildPath: sourceDirectoryField,
	})
);

export type SaveDropSourceDto = z.output<typeof saveDropSourceSchema>;

export const saveApplicationBuildSchema = contract(
	'SaveApplicationBuild',
	z.strictObject({
		buildType: buildTypeSchema,
		dockerfile: buildPathField.nullable().meta({
			description: 'Path of the Dockerfile, relative to the build path',
			example: APPLICATION_DEFAULTS.DOCKERFILE,
		}),
		dockerContextPath: buildPathField.nullable().meta({
			description:
				'Docker build context, relative to the root of the source; empty uses the directory of the Dockerfile',
		}),
		dockerBuildStage: buildTokenField.nullable().meta({
			description:
				'Stage of the Dockerfile to build; empty builds the last one',
		}),
		publishDirectory: buildPathField.nullable().meta({
			description: 'Directory of the static files to serve',
			example: 'dist',
		}),
		isStaticSpa: z.boolean().meta({
			description: 'Serve index.html for paths without a file',
		}),
		cleanCache: z.boolean().meta({
			description: 'Build without the cache of earlier builds',
		}),
	})
);

export type SaveApplicationBuildDto = z.output<
	typeof saveApplicationBuildSchema
>;

const providerSourceSchema = contract(
	'ApplicationGitProviderSource',
	gitProviderSourceSchema.extend({ buildPath: z.string() })
);

export const applicationSourceShape = {
	...gitSourceShape,
	github: providerSourceSchema.nullable(),
	gitlab: providerSourceSchema.nullable(),
	gitea: providerSourceSchema.nullable(),
	bitbucket: providerSourceSchema.nullable(),
	git: contract(
		'ApplicationGitSource',
		gitRemoteSourceSchema.extend({ buildPath: z.string().nullable() })
	).nullable(),
	drop: contract(
		'ApplicationDropSource',
		z.object({ hash: z.string(), buildPath: z.string().nullable() })
	).nullable(),
	dockerfileContent: z.string().nullable(),
	buildType: buildTypeSchema,
	dockerfile: z.string().nullable(),
	dockerContextPath: z.string().nullable(),
	dockerBuildStage: z.string().nullable(),
	publishDirectory: z.string().nullable(),
	isStaticSpa: z.boolean(),
	cleanCache: z.boolean(),
};

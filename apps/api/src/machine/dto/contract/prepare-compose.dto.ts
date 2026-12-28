/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { positiveInteger } from '../../../common/dto/fields/number.field';
import { sha256Hex } from '../../../usage/schemas/machine-usage-envelope.schema';
import { nonBlankString } from '../fields/machine-contract.field';
import {
	buildContextSchema,
	buildGitSourceSchema,
	buildReservationSchema,
	buildSourcePatchSchema,
} from './image-build.dto';
import { registrySchema } from './registry.dto';
import { snapshotInfoResultSchema } from './snapshot-info-result.dto';

export const composeMountedFileSchema = contract(
	'ComposeMountedFile',
	z.strictObject({
		path: nonBlankString.meta({
			description: 'Path of the file below the files directory',
		}),
		content: z.string(),
	})
);

export type ComposeMountedFile = z.output<typeof composeMountedFileSchema>;

export const prepareComposePayloadSchema = contract(
	'PrepareComposePayload',
	z.object({
		ownerId: nonBlankString,
		projectName: nonBlankString,
		git: buildGitSourceSchema.optional().meta({
			description: 'Repository that holds the Compose file',
		}),
		contexts: z.array(buildContextSchema).meta({
			description: 'Archives that hold the source instead of a repository',
		}),
		composeFile: z.string().optional().meta({
			description: 'Content of the Compose file when there is no source',
		}),
		composePath: nonBlankString.meta({
			description: 'Compose file, relative to the source root',
		}),
		patches: z.array(buildSourcePatchSchema).meta({
			description:
				'Changes made to the fetched source before the Compose file is read, in this order',
		}),
		variables: z.record(z.string(), z.string()).meta({
			description:
				'Values for the variables of the Compose file; secrets are placeholders',
		}),
		environmentFile: nonBlankString.optional().meta({
			description: 'Content of the .env file written next to the Compose file',
		}),
		mountedFiles: z.array(composeMountedFileSchema).meta({
			description:
				'Files of the file mounts, readable at ../files from the source root while the Compose file is read, so env_file can point at them',
		}),
		filesImage: nonBlankString.meta({
			description:
				'Image that gets the source files the configuration mounts, without the registry host and project',
		}),
		registry: registrySchema.meta({
			description: 'Registry the files image is pushed to',
		}),
		maximumFileBytes: positiveInteger.meta({
			description: 'Total size of the source files the configuration mounts',
		}),
		maximumSecretBytes: positiveInteger.meta({
			description: 'Total size of the files used as build secrets',
		}),
		timeoutSeconds: positiveInteger,
		reservation: buildReservationSchema,
		mirrorRegistry: registrySchema,
	})
);

export type PrepareComposePayload = z.input<typeof prepareComposePayloadSchema>;

export const composeSourceSchema = contract(
	'ComposeSource',
	z.strictObject({
		path: z.string().min(1).meta({
			description:
				'Path of the file or directory, relative to the source root; the root itself is .',
		}),
		directory: z.boolean(),
		digest: sha256Hex.meta({
			description: 'Changes when a file below the path or its mode changes',
		}),
		content: z.base64().optional().meta({
			description: 'Content of a file that the configuration uses in a build',
		}),
	})
);

export type ComposeSource = z.output<typeof composeSourceSchema>;

export const prepareComposeResultSchema = contract(
	'PrepareComposeResult',
	z.strictObject({
		config: z.string().min(1).meta({
			description: 'Configuration in the canonical JSON form of Docker Compose',
		}),
		sourceRoot: z.string().min(1).meta({
			description:
				'Directory that stands for the source root in the paths of the configuration',
		}),
		sources: z.array(composeSourceSchema).meta({
			description: 'Paths of the source that the configuration uses',
		}),
		filesImage: snapshotInfoResultSchema.optional().meta({
			description:
				'Image that holds the files the configuration mounts; absent when it mounts none',
		}),
		warnings: z.array(z.string()),
	})
);

export type PrepareComposeResult = z.output<typeof prepareComposeResultSchema>;

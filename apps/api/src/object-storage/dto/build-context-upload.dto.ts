/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { uniqueItems } from '@snapflow/schemas/common/refinements/unique-items.refinement';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	BUILD_CONTEXT_HASH_PATTERN,
	MAXIMUM_BUILD_CONTEXTS,
} from '../constants/build-context.constants';

const EXAMPLE_HASH =
	'9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';

export const createBuildContextUploadsSchema = contract(
	'CreateBuildContextUploads',
	z.strictObject({
		hashes: z
			.array(z.string().regex(BUILD_CONTEXT_HASH_PATTERN))
			.nonempty()
			.max(MAXIMUM_BUILD_CONTEXTS, {
				error: `An image takes at most ${MAXIMUM_BUILD_CONTEXTS} local files and folders. Put the files in one folder and add that folder.`,
			})
			.check(uniqueItems)
			.meta({
				description: 'SHA-256 hex digests of the build context archives',
				example: [EXAMPLE_HASH],
			}),
	})
);

export type CreateBuildContextUploadsDto = z.output<
	typeof createBuildContextUploadsSchema
>;

const objectStorageCredentialSchema = contract(
	'ObjectStorageCredential',
	z.object({
		accessKeyId: z.string().meta({ description: 'Temporary access key ID' }),
		secretAccessKey: z
			.string()
			.meta({ description: 'Temporary secret access key' }),
		sessionToken: z
			.string()
			.meta({ description: 'Session token sent with every request' }),
		expiresAt: z.iso.datetime().meta({
			description: 'When the credential stops working',
		}),
	})
);

const buildContextUploadSchema = contract(
	'BuildContextUpload',
	z.object({
		hash: z.string().meta({ example: EXAMPLE_HASH }),
		key: z.string().meta({
			description: 'Object key to upload the archive to',
			example: `123e4567-e89b-12d3-a456-426614174000/${EXAMPLE_HASH}/context.tar`,
		}),
		exists: z.boolean().meta({
			description: 'Whether the archive is already stored and needs no upload',
		}),
		credential: objectStorageCredentialSchema.optional().meta({
			description:
				'Credential that can upload this archive; absent when the archive exists. Several archives can share one credential',
		}),
	})
);

export type BuildContextUploadDto = z.input<typeof buildContextUploadSchema>;

export const buildContextUploadsSchema = contract(
	'BuildContextUploads',
	z.object({
		endpoint: z.string().meta({
			description: 'S3 endpoint URL',
			example:
				'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com',
		}),
		region: z
			.string()
			.meta({ description: 'S3 signing region', example: 'auto' }),
		bucket: z.string().meta({
			description: 'Bucket to upload to',
			example: 'snapflow-objects',
		}),
		uploads: z.array(buildContextUploadSchema),
	})
);

export type BuildContextUploadsDto = z.input<typeof buildContextUploadsSchema>;

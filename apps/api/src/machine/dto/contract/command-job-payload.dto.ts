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
import { logContainerName } from '@snapflow/schemas/log/schemas/log-query.schema';
import * as z from 'zod';
import { positiveInteger } from '../../../common/dto/fields/number.field';
import { sha256Hex } from '../../../usage/schemas/machine-usage-envelope.schema';
import { WORKLOAD_COMMAND } from '../../constants/workload-command.constants';
import { nonBlankString, uint64 } from '../fields/machine-contract.field';

const volumePath = z.string().min(1).meta({
	description:
		'Directory of the data volume as a clean relative path, or . for the whole volume',
});

export const workloadCommandSchema = contract(
	'WorkloadCommand',
	z.object({
		container: logContainerName,
		command: z
			.array(z.string().max(WORKLOAD_COMMAND.MAXIMUM_ARGUMENT_LENGTH))
			.min(1)
			.max(WORKLOAD_COMMAND.MAXIMUM_ARGUMENTS)
			.meta({ description: 'Argument vector; secrets belong in env' }),
		env: z.record(z.string(), z.string()).optional(),
		user: nonBlankString.optional(),
		workdir: nonBlankString.optional(),
		timeoutSeconds: positiveInteger.max(WORKLOAD_COMMAND.MAXIMUM_SECONDS),
	})
);

export type WorkloadCommand = z.input<typeof workloadCommandSchema>;

export const jobObjectUploadSchema = contract(
	'JobObjectUpload',
	z.object({
		partSizeBytes: uint64.positive(),
		maximumSizeBytes: uint64.positive(),
		recipient: nonBlankString.optional().meta({
			description:
				'age recipient the guest encrypts the object to before it leaves the machine',
		}),
	})
);

export const jobObjectDownloadSchema = contract(
	'JobObjectDownload',
	z.object({
		url: httpProtocolUrl,
		sizeBytes: uint64,
		sha256: sha256Hex.optional(),
		fileKey: z.base64().optional().meta({
			format: 'byte',
			description:
				'age file key that decrypts this object only, for encrypted objects',
		}),
	})
);

export type JobObjectDownload = z.input<typeof jobObjectDownloadSchema>;

export const runCommandPayloadSchema = contract(
	'RunCommandPayload',
	z.object({
		command: workloadCommandSchema,
		assignmentGeneration: positiveInteger,
	})
);

export type RunCommandPayload = z.input<typeof runCommandPayloadSchema>;

export const execToObjectPayloadSchema = contract(
	'ExecToObjectPayload',
	z.object({
		command: workloadCommandSchema,
		gzip: z.boolean(),
		upload: jobObjectUploadSchema,
		assignmentGeneration: positiveInteger,
	})
);

export type ExecToObjectPayload = z.input<typeof execToObjectPayloadSchema>;

export const execFromObjectPayloadSchema = contract(
	'ExecFromObjectPayload',
	z.object({
		command: workloadCommandSchema,
		gunzip: z.boolean(),
		download: jobObjectDownloadSchema,
		assignmentGeneration: positiveInteger,
	})
);

export type ExecFromObjectPayload = z.input<typeof execFromObjectPayloadSchema>;

export const archiveToObjectPayloadSchema = contract(
	'ArchiveToObjectPayload',
	z.object({
		path: volumePath,
		quiesce: z.boolean().meta({
			description: 'Stop the containers while the archive is written',
		}),
		upload: jobObjectUploadSchema,
		assignmentGeneration: positiveInteger,
	})
);

export type ArchiveToObjectPayload = z.input<
	typeof archiveToObjectPayloadSchema
>;

export const extractFromObjectPayloadSchema = contract(
	'ExtractFromObjectPayload',
	z.object({
		path: volumePath,
		download: jobObjectDownloadSchema,
		assignmentGeneration: positiveInteger,
	})
);

export type ExtractFromObjectPayload = z.input<
	typeof extractFromObjectPayloadSchema
>;

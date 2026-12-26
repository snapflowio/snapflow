/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { queryBoolean } from '@snapflow/schemas/common/fields/query.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	DEFAULT_DESTINATION_REGION,
	DESTINATION_MESSAGES,
} from '@snapflow/schemas/destination/constants/destination.constants';
import {
	destinationAccessKeyField,
	destinationBucketField,
	destinationEncryptionKeyField,
	destinationEndpointField,
	destinationNameField,
	destinationRegionField,
	destinationSecretKeyField,
} from '@snapflow/schemas/destination/schemas/destination-fields.schema';
import * as z from 'zod';
import { flag } from '../../common/dto/fields/boolean.field';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { Destination } from '../entities/destination.entity';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const encryptionEnabled = flag(
	'Encrypt new backups on the machine before they are uploaded'
);

const connectionShape = {
	endpoint: destinationEndpointField,
	region: destinationRegionField.default(DEFAULT_DESTINATION_REGION),
	bucket: destinationBucketField,
	accessKeyId: destinationAccessKeyField,
	secretAccessKey: destinationSecretKeyField,
};

export const destinationSchema = contract(
	'Destination',
	z.object({
		id: z.uuid(),
		name: z.string().meta({ example: 'Nightly backups' }),
		endpoint: z.string(),
		region: z.string(),
		bucket: z.string(),
		encryptionEnabled,
		encryptionRecipient: z.string().nullable().meta({
			description:
				'Public age recipient backups are encrypted to; null when the destination has no encryption key',
		}),
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type DestinationDto = z.input<typeof destinationSchema>;

export function toDestinationDto(destination: Destination): DestinationDto {
	return {
		id: destination.id,
		name: destination.name,
		endpoint: destination.endpoint,
		region: destination.region,
		bucket: destination.bucket,
		encryptionEnabled: destination.encryptionEnabled,
		encryptionRecipient: destination.encryptionRecipient,
		createdAt: destination.createdAt.toISOString(),
		updatedAt: destination.updatedAt.toISOString(),
	};
}

export const destinationEncryptionKeySchema = contract(
	'DestinationEncryptionKey',
	z.object({
		encryptionKey: z.string().meta({
			description:
				'age identity that decrypts the backups of the destination; keep a copy outside Snapflow',
		}),
	})
);

export type DestinationEncryptionKeyDto = z.input<
	typeof destinationEncryptionKeySchema
>;

export const testDestinationSchema = contract(
	'TestDestination',
	z.strictObject(connectionShape)
);

export type TestDestinationDto = z.output<typeof testDestinationSchema>;

export const createDestinationSchema = contract(
	'CreateDestination',
	z.strictObject({
		name: destinationNameField,
		...connectionShape,
		encryptionEnabled: encryptionEnabled.default(false),
		encryptionKey: destinationEncryptionKeyField.optional(),
	})
);

export type CreateDestinationDto = z.output<typeof createDestinationSchema>;

export const updateDestinationSchema = contract(
	'UpdateDestination',
	z
		.strictObject({
			name: destinationNameField,
			endpoint: destinationEndpointField,
			region: destinationRegionField,
			bucket: destinationBucketField,
			accessKeyId: destinationAccessKeyField.meta({
				description: 'New access key; omit both keys to keep the stored ones',
			}),
			secretAccessKey: destinationSecretKeyField.meta({
				description:
					'New secret access key; omit both keys to keep the stored ones',
			}),
			encryptionEnabled,
			encryptionKey: destinationEncryptionKeyField,
		})
		.partial()
		.refine(
			({ accessKeyId, secretAccessKey }) =>
				(accessKeyId === undefined) === (secretAccessKey === undefined),
			{
				path: ['secretAccessKey'],
				message: DESTINATION_MESSAGES.CREDENTIALS_TOGETHER,
			}
		)
);

export type UpdateDestinationDto = z.output<typeof updateDestinationSchema>;

export const deleteDestinationQuerySchema = z.strictObject({
	abandonFileDeletion: queryBoolean().meta({
		description:
			'Delete the destination although files of deleted backups are still being removed from it; those files stay in the bucket',
	}),
});

export type DeleteDestinationQueryDto = z.output<
	typeof deleteDestinationQuerySchema
>;

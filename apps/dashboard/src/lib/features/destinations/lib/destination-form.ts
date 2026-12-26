/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CreateDestination, Destination } from '@snapflow/api-client';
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

const connectionShape = {
	endpoint: destinationEndpointField,
	region: destinationRegionField,
	bucket: destinationBucketField,
	accessKeyId: destinationAccessKeyField,
	secretAccessKey: destinationSecretKeyField,
};

const connectionSchema = z.object(connectionShape);

const destinationShape = z.object({
	name: destinationNameField,
	...connectionShape,
	encryptionEnabled: z.boolean(),
	encryptionKey: z.string().trim(),
});

const ENCRYPTION_KEY_ISSUE = {
	path: ['encryptionKey'],
	message: DESTINATION_MESSAGES.ENCRYPTION_KEY,
};

function encryptionKeyFits({
	encryptionEnabled,
	encryptionKey,
}: z.output<typeof destinationShape>): boolean {
	return (
		!encryptionEnabled ||
		encryptionKey === '' ||
		destinationEncryptionKeyField.safeParse(encryptionKey).success
	);
}

const newDestinationSchema = destinationShape.refine(
	encryptionKeyFits,
	ENCRYPTION_KEY_ISSUE
);

const storedDestinationSchema = destinationShape
	.extend({ accessKeyId: z.string(), secretAccessKey: z.string() })
	.refine(encryptionKeyFits, ENCRYPTION_KEY_ISSUE)
	.refine(
		({ accessKeyId, secretAccessKey }) =>
			(accessKeyId.trim() === '') === (secretAccessKey.trim() === ''),
		{
			path: ['secretAccessKey'],
			message: DESTINATION_MESSAGES.CREDENTIALS_TOGETHER,
		}
	);

export type DestinationFormValues = z.input<typeof newDestinationSchema>;

export function destinationFormSchema(stored: boolean) {
	return stored ? storedDestinationSchema : newDestinationSchema;
}

export function canTestDestination(values: DestinationFormValues): boolean {
	return connectionSchema.safeParse(values).success;
}

export function destinationFormValues(
	destination: Destination | null
): DestinationFormValues {
	return {
		name: destination?.name ?? '',
		endpoint: destination?.endpoint ?? '',
		region: destination?.region ?? '',
		bucket: destination?.bucket ?? '',
		accessKeyId: '',
		secretAccessKey: '',
		encryptionEnabled: destination?.encryptionEnabled ?? false,
		encryptionKey: '',
	};
}

export function destinationConnection(values: DestinationFormValues) {
	return {
		endpoint: values.endpoint.trim(),
		region: values.region.trim() || DEFAULT_DESTINATION_REGION,
		bucket: values.bucket.trim(),
		accessKeyId: values.accessKeyId.trim(),
		secretAccessKey: values.secretAccessKey.trim(),
	};
}

export function destinationBody(
	values: DestinationFormValues
): CreateDestination {
	const encryptionKey = values.encryptionKey.trim();
	return {
		...destinationConnection(values),
		name: values.name.trim(),
		encryptionEnabled: values.encryptionEnabled,
		...(values.encryptionEnabled && encryptionKey && { encryptionKey }),
	};
}

export function updateDestinationBody(values: DestinationFormValues) {
	const { accessKeyId, secretAccessKey, ...body } = destinationBody(values);
	return {
		...body,
		...(accessKeyId && { accessKeyId, secretAccessKey }),
	};
}

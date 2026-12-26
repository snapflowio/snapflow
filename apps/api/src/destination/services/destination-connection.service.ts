/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import {
	DeleteObjectCommand,
	ListObjectsV2Command,
	PutObjectCommand,
} from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import type { ObjectStore } from '../../object-storage/types/object-store.types';
import {
	DESTINATION_REQUEST,
	DESTINATION_TEST_OBJECT_PREFIX,
} from '../constants/destination.constants';
import { DESTINATION_ERRORS } from '../exceptions/destination.exception';
import type { DestinationConnection } from '../types/destination.types';
import { destinationFailure } from '../utils/destination-failure.util';
import { DestinationStoreService } from './destination-store.service';

@Injectable()
export class DestinationConnectionService {
	constructor(private readonly stores: DestinationStoreService) {}

	async verify(connection: DestinationConnection): Promise<void> {
		try {
			await this.stores.connect(connection, probe);
		} catch (error) {
			throw DESTINATION_ERRORS.connectionFailed(
				connection.bucket,
				destinationFailure(error),
				error
			);
		}
	}
}

async function probe({ bucket, client }: ObjectStore): Promise<void> {
	const options = {
		abortSignal: AbortSignal.timeout(
			DESTINATION_REQUEST.TEST_TIMEOUT_MILLISECONDS
		),
	};
	const object = {
		Bucket: bucket,
		Key: `${DESTINATION_TEST_OBJECT_PREFIX}${randomUUID()}`,
	};
	await client.send(
		new ListObjectsV2Command({ Bucket: bucket, MaxKeys: 1 }),
		options
	);
	await client.send(
		new PutObjectCommand({ ...object, Body: new Uint8Array() }),
		options
	);
	await client.send(new DeleteObjectCommand(object), options);
}

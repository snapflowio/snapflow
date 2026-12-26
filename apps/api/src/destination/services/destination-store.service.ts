/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { S3Client } from '@aws-sdk/client-s3';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { OutboundHttpClient } from '../../infra/outbound/utils/outbound-http-client.util';
import type { ObjectStore } from '../../object-storage/types/object-store.types';
import { DESTINATION_REQUEST } from '../constants/destination.constants';
import { Destination } from '../entities/destination.entity';
import { DESTINATION_ERRORS } from '../exceptions/destination.exception';
import type { DestinationConnection } from '../types/destination.types';
import { usesPathStyle } from '../utils/destination-endpoint.util';
import { limitResponses } from '../utils/limited-response.util';
import { DestinationCipher } from './destination-cipher.service';

@Injectable()
export class DestinationStoreService implements OnApplicationShutdown {
	private readonly outbound: OutboundHttpClient;

	constructor(
		config: TypedConfigService,
		private readonly entityManager: EntityManager,
		private readonly cipher: DestinationCipher
	) {
		const { allowHttp, allowedCidrs } = config.get('webhooks');
		this.outbound = new OutboundHttpClient({ allowHttp, allowedCidrs });
	}

	onApplicationShutdown(): Promise<void> {
		return this.outbound.close();
	}

	async find(destinationId: string): Promise<Destination> {
		const destination = await this.entityManager
			.fork()
			.findOne(Destination, { id: destinationId });
		if (!destination) throw DESTINATION_ERRORS.notFound();
		return destination;
	}

	use<Result>(
		destination: Destination,
		run: (store: ObjectStore) => Promise<Result>
	): Promise<Result> {
		return this.connect(this.cipher.connection(destination), run);
	}

	async connect<Result>(
		{
			endpoint,
			region,
			bucket,
			accessKeyId,
			secretAccessKey,
		}: DestinationConnection,
		run: (store: ObjectStore) => Promise<Result>
	): Promise<Result> {
		const agents = this.outbound.nodeAgents(endpoint);
		const client = new S3Client({
			endpoint,
			region,
			credentials: { accessKeyId, secretAccessKey },
			forcePathStyle: usesPathStyle(endpoint),
			maxAttempts: DESTINATION_REQUEST.MAXIMUM_ATTEMPTS,
			requestChecksumCalculation: 'WHEN_REQUIRED',
			responseChecksumValidation: 'WHEN_REQUIRED',
			requestHandler: {
				...agents,
				connectionTimeout: DESTINATION_REQUEST.CONNECTION_TIMEOUT_MILLISECONDS,
				requestTimeout: DESTINATION_REQUEST.TIMEOUT_MILLISECONDS,
				throwOnRequestTimeout: true,
				socketTimeout: DESTINATION_REQUEST.TIMEOUT_MILLISECONDS,
			},
		});
		limitResponses(client);
		try {
			return await run({ bucket, client });
		} finally {
			client.destroy();
			agents.httpAgent.destroy();
			agents.httpsAgent.destroy();
		}
	}
}

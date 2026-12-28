/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';
import {
	httpProtocolUrl,
	safeDisplayString,
} from '../../common/fields/string.field';
import {
	BUCKET_NAME_PATTERN,
	DESTINATION_LIMITS,
	DESTINATION_MESSAGES,
	ENCRYPTION_KEY_PATTERN,
} from '../constants/destination.constants';

export const destinationNameField = safeDisplayString
	.min(1, DESTINATION_MESSAGES.NAME_REQUIRED)
	.max(DESTINATION_LIMITS.MAXIMUM_NAME_LENGTH);

export const destinationEndpointField = httpProtocolUrl.meta({
	description: 'S3 API endpoint of the provider, without the bucket',
	example: 'https://s3.eu-central-1.amazonaws.com',
});

export const destinationRegionField = z
	.string()
	.trim()
	.max(DESTINATION_LIMITS.MAXIMUM_REGION_LENGTH)
	.meta({ description: 'S3 signing region', example: 'eu-central-1' });

export const destinationBucketField = z
	.string()
	.trim()
	.regex(BUCKET_NAME_PATTERN, DESTINATION_MESSAGES.BUCKET)
	.meta({ description: 'Existing bucket', example: 'acme-backups' });

export const destinationAccessKeyField = z
	.string()
	.trim()
	.min(1, DESTINATION_MESSAGES.ACCESS_KEY_REQUIRED)
	.max(DESTINATION_LIMITS.MAXIMUM_CREDENTIAL_LENGTH);

export const destinationSecretKeyField = z
	.string()
	.trim()
	.min(1, DESTINATION_MESSAGES.SECRET_KEY_REQUIRED)
	.max(DESTINATION_LIMITS.MAXIMUM_CREDENTIAL_LENGTH);

export const destinationEncryptionKeyField = z
	.string()
	.trim()
	.regex(ENCRYPTION_KEY_PATTERN, DESTINATION_MESSAGES.ENCRYPTION_KEY)
	.meta({
		description:
			'age identity that decrypts the backups; omit it to let Snapflow generate one',
	});

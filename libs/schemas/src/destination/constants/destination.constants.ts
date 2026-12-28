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

export const DESTINATION_LIMITS = {
	MAXIMUM_PER_ORGANIZATION: 100,
	MAXIMUM_NAME_LENGTH: 255,
	MAXIMUM_REGION_LENGTH: 64,
	MAXIMUM_CREDENTIAL_LENGTH: 1_024,
} as const;

export const DEFAULT_DESTINATION_REGION = 'us-east-1';

export const BUCKET_NAME_PATTERN =
	/^(?=.{3,63}$)[a-zA-Z0-9][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9][a-zA-Z0-9_-]*)*$/;

export const ENCRYPTION_KEY_PATTERN =
	/^AGE-SECRET-KEY-PQ-1[02-9AC-HJ-NP-Z]{58}$/;

export const DESTINATION_MESSAGES = {
	NAME_REQUIRED: 'Name is required',
	BUCKET: 'Enter the name of an existing bucket',
	ACCESS_KEY_REQUIRED: 'Access key is required',
	SECRET_KEY_REQUIRED: 'Secret access key is required',
	CREDENTIALS_TOGETHER:
		'Enter the access key and the secret access key together',
	ENCRYPTION_KEY:
		'The encryption key must be an age identity that starts with AGE-SECRET-KEY-PQ-1',
} as const;

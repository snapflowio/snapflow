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

export const SSH_KEY_LIMITS = {
	MAXIMUM_PER_ORGANIZATION: 100,
	MAXIMUM_NAME_LENGTH: 255,
	MAXIMUM_DESCRIPTION_LENGTH: 1_000,
	MAXIMUM_PRIVATE_KEY_LENGTH: 16_384,
	MINIMUM_RSA_BITS: 2_048,
	GENERATED_RSA_BITS: 4_096,
} as const;

export const SSH_KEY_MESSAGES = {
	NAME_REQUIRED: 'Name is required',
	PRIVATE_KEY:
		'Paste the whole private key in OpenSSH or PEM format, from -----BEGIN to -----END',
	TYPE_WITH_PRIVATE_KEY:
		'The type applies only to a generated key; leave it out when you import one',
} as const;

export const SSH_PRIVATE_KEY_PATTERN =
	/^-----BEGIN (?<label>[A-Z ]*PRIVATE KEY)-----\r?\n[\s\S]+\r?\n-----END \k<label>-----$/;

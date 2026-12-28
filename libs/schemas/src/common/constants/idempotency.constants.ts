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

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

export const IDEMPOTENCY_KEY_LIMITS = {
	MIN_LENGTH: 16,
	MAX_LENGTH: 128,
} as const;

export const IDEMPOTENCY_KEY_PATTERN = new RegExp(
	`^[A-Za-z0-9._~:+-]{${IDEMPOTENCY_KEY_LIMITS.MIN_LENGTH},${IDEMPOTENCY_KEY_LIMITS.MAX_LENGTH}}$`
);

export const IDEMPOTENCY_KEY_REQUIREMENT = `${IDEMPOTENCY_KEY_HEADER} must be ${IDEMPOTENCY_KEY_LIMITS.MIN_LENGTH}-${IDEMPOTENCY_KEY_LIMITS.MAX_LENGTH} characters of letters, digits and . _ ~ : + -`;

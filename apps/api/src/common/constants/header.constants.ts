/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ApiHeaderOptions } from '@nestjs/swagger';
import { IDEMPOTENCY_KEY_HEADER } from '@snapflow/schemas/common/constants/idempotency.constants';

export const RETRY_AFTER_HEADER = 'Retry-After';

export const CustomHeaders = {
	SSH_ACCESS_TOKEN: {
		name: 'X-Snapflow-SSH-Access-Token',
		description:
			'SSH access token to revoke. If not provided, all SSH access for the sandbox will be revoked.',
		required: false,
		schema: {
			type: 'string',
		},
	},
	SOURCE: {
		name: 'X-Snapflow-Source',
		description: 'Use to specify the source of the request',
		required: false,
		schema: {
			type: 'string',
		},
	},
	IDEMPOTENCY_KEY: {
		name: IDEMPOTENCY_KEY_HEADER,
		description:
			'Uniquely identifies one logical non-idempotent mutation and is preserved across retries',
		required: true,
		schema: {
			type: 'string',
		},
	},
	IF_MATCH: {
		name: 'If-Match',
		description: 'The resourceVersion of the resource the change is based on',
		required: true,
		schema: {
			type: 'string',
		},
	},
	DEVELOPMENT_ENROLLMENT_SECRET: {
		name: 'X-Snapflow-Development-Enrollment-Secret',
		description:
			'Shared secret of the local development stack that lets the local machine enroll itself',
		required: true,
		schema: {
			type: 'string',
		},
	},
	IDEMPOTENCY_REPLAYED: {
		name: 'Idempotency-Replayed',
		description:
			'Indicates that the response was replayed from a completed request',
		required: false,
		schema: {
			type: 'boolean',
		},
	},
} as const satisfies Record<string, ApiHeaderOptions>;

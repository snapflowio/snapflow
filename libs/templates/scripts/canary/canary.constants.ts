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

export const CANARY_ENVIRONMENT = {
	apiKey: 'SNAPFLOW_CANARY_API_KEY',
	apiUrl: 'SNAPFLOW_CANARY_API_URL',
	gpu: 'SNAPFLOW_CANARY_GPU',
	runId: 'SNAPFLOW_CANARY_RUN_ID',
} as const;

export const CANARY_SOURCE_HEADER = {
	name: 'X-Snapflow-Source',
	value: 'template-canary',
} as const;

export const CANARY_DEPLOYMENT_NAME_PREFIX = 'canary-';

export const CANARY_CONCURRENT_VERSIONS = 1;

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

export const RETRY_AFTER_HEADER = 'Retry-After';

export const CANARY_PROVISIONING_ALLOWANCE_SECONDS = 900;

export const CANARY_DEFAULT_START_GRACE_SECONDS = 300;

export const CANARY_STOP_ALLOWANCE_SECONDS = 120;

export const CANARY_PHASE_POLL_INTERVAL_MILLISECONDS = 5_000;

export const CANARY_SNAPSHOT_IMPORT_ALLOWANCE_SECONDS = 1_800;

export const CANARY_SNAPSHOT_POLL_INTERVAL_MILLISECONDS = 15_000;

export const CANARY_DELETE_ALLOWANCE_SECONDS = 600;

export const CANARY_COMMAND_TIMEOUT_SECONDS = 30;

export const CANARY_MILLISECONDS_PER_SECOND = 1_000;

export const CANARY_MARKER_FILE = '.snapflow-canary';

export const CANARY_MARKER_FALLBACK_DIRECTORY = '/var/tmp';

export const CANARY_SECRET_LENGTH = 24;

export const CANARY_TEXT_VALUE = 'canary';

export const CANARY_TEXT_PADDING = 'x';

export const CANARY_COMMAND_SUCCESS_EXIT_CODE = 0;

export const CANARY_FAILURE_EXIT_CODE = 1;

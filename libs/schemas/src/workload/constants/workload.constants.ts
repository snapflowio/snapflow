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

export const CONTAINER_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;

export const DEFAULT_WORKLOAD_CPU = 2;
export const DEFAULT_WORKLOAD_GPU = 0;
export const DEFAULT_WORKLOAD_MEMORY_GIB = 4;
export const DEFAULT_WORKLOAD_DISK_GIB = 10;

export const DEFAULT_WORKLOAD_STOP_GRACE_SECONDS = 30;
export const MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS = 300;

export const WORKLOAD_LIMITS = {
	commandArguments: 64,
	commandArgumentLength: 4096,
	hookTimeoutSeconds: 120,
	saveSteps: 8,
	saveTimeoutSeconds: 120,
	logPatternLength: 512,
	startGraceSeconds: 1800,
	probeIntervalSeconds: 300,
	probePathLength: 1024,
	restartExitCodes: 32,
	minimumExpectedStatus: 200,
	maximumExpectedStatus: 399,
	maximumExitCode: 255,
	probeFailures: 100,
} as const;

export const WORKLOAD_STOP_SIGNALS = [
	'SIGTERM',
	'SIGINT',
	'SIGQUIT',
	'SIGHUP',
	'SIGUSR1',
	'SIGUSR2',
	'SIGWINCH',
] as const;

export const WORKLOAD_LIFECYCLE_FEATURE = 'lifecycle-v1';

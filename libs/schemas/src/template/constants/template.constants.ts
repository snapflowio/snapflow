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

export const TEMPLATE_LIMITS = {
	idLength: 48,
	appVersionLength: 64,
	licences: 8,
	inputs: 32,
	volumes: 8,
	outputs: 16,
	exposures: 64,
	tags: 8,
	links: 8,
	instructions: 5,
	instructionLength: 240,
	legalNoticeLength: 300,
	nameLength: 64,
	taglineLength: 120,
	descriptionLength: 2_000,
	labelLength: 64,
	helpLength: 300,
	tagLength: 32,
	identifierLength: 48,
	enumOptions: 32,
	textValueLength: 1_024,
	patternLength: 256,
	patternMessageLength: 200,
	secretValueLength: 4_096,
	minimumGeneratedLength: 16,
	maximumGeneratedLength: 128,
	envVariables: 64,
	envNameLength: 128,
	envValueLength: 4_096,
	literalLength: 4_096,
	concatParts: 16,
	switchValueLength: 256,
	memorySuffixLength: 4,
	licenceStatementLength: 1_000,
	licenceRevisionLength: 64,
	spdxLength: 64,
	mountPathLength: 256,
	volumeSizeGiB: 2_048,
	cpu: 64,
	memoryGiB: 512,
	diskGiB: 2_048,
	gpuMemoryGiB: 256,
	autoStopIdleMinutes: 7 * 24 * 60,
	egressBandwidthMbps: 32_000,
	portBlockSize: 16,
	externalProbePathLength: 1_024,
	deploymentNameLength: 64,
} as const;

export const TEMPLATE_ID_PATTERN = /^[a-z][a-z0-9-]{0,46}[a-z0-9]$/;

export const TEMPLATE_IDENTIFIER_PATTERN = /^[a-z][a-zA-Z0-9]{0,47}$/;

export const TEMPLATE_APP_VERSION_PATTERN = /^[0-9A-Za-z][0-9A-Za-z._-]{0,63}$/;

export const TEMPLATE_VERSION_HASH_LENGTH = 12;

export const TEMPLATE_VERSION_KEY_PATTERN = new RegExp(
	`^[0-9A-Za-z][0-9A-Za-z._-]{0,63}-[0-9a-f]{${TEMPLATE_VERSION_HASH_LENGTH}}$`
);

export const TEMPLATE_FORBIDDEN_IMAGE_TAG = 'latest';

const IMAGE_PATH_COMPONENT = '[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*';
const IMAGE_REGISTRY_PORT = '(?::[0-9]+)?';
const IMAGE_TAG = `(?!${TEMPLATE_FORBIDDEN_IMAGE_TAG}@)[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}`;
const IMAGE_DIGEST = '@sha256:[a-f0-9]{64}';

export const DIGEST_PINNED_IMAGE_PATTERN = new RegExp(
	`^${IMAGE_PATH_COMPONENT}${IMAGE_REGISTRY_PORT}(?:/${IMAGE_PATH_COMPONENT})*:${IMAGE_TAG}${IMAGE_DIGEST}$`
);

export const TEMPLATE_ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;

export const TEMPLATE_RESERVED_ENV_PREFIX = 'SNAPFLOW_';

export const TEMPLATE_EXPOSURE_NAME_PATTERN =
	/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

export const TEMPLATE_MOUNT_PATH_PATTERN = /^(?:\/[A-Za-z0-9._-]+)+\/?$/;

export const TEMPLATE_RESERVED_MOUNT_PATHS = [
	'/',
	'/bin',
	'/boot',
	'/dev',
	'/etc',
	'/lib',
	'/proc',
	'/run',
	'/sbin',
	'/sys',
	'/tmp',
	'/usr',
] as const;

export const TEMPLATE_ADMIN_PORTS = [25_575, 27_015, 28_016] as const;

export const TEMPLATE_CONSOLE_INPUT = '{{console-input}}';

export const TEMPLATE_MEMORY_FRACTION = {
	minimumExclusive: 0,
	maximum: 1,
} as const;

export const TEMPLATE_EXPOSURE_POLICY_LIMITS = {
	maximumTimeoutSeconds: 3_600,
	maximumHttpBodyBytes: 1_073_741_824,
	maximumConnectionOrFlowLimit: 1_000_000,
	maximumDatagramPayloadBytes: 32_768,
} as const;

export const MEBIBYTES_PER_GIBIBYTE = 1_024;

export const TEMPLATE_TAG_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;

export const TEMPLATE_REVISION_PATTERN = /^[0-9A-Za-z][0-9A-Za-z._-]{0,63}$/;

export const TEMPLATE_SPDX_PATTERN =
	/^[A-Za-z0-9.+-]+(?: (?:AND|OR|WITH) [A-Za-z0-9.+-]+)*$/;

export const TEMPLATE_OPTION_VALUE_PATTERN =
	/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;

export const TEMPLATE_NO_GPU = 'none';

export const TEMPLATE_AUTO_STOP_NEVER = 'never';

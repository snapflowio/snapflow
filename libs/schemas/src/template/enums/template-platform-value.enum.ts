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
import { contract } from '../../common/utils/contract.util.js';

export const TEMPLATE_PLATFORM_VALUE = {
	DEPLOYMENT_ID: 'deployment.id',
	DEPLOYMENT_NAME: 'deployment.name',
	DEPLOYMENT_ADDRESS: 'deployment.address',
	EDGE_PUBLIC_IPV4: 'edge.publicIPv4',
	SANDBOX_ID: 'sandbox.id',
	RESOURCES_CPU: 'resources.cpu',
	RESOURCES_MEMORY_MIB: 'resources.memoryMiB',
	RESOURCES_GPU_COUNT: 'resources.gpuCount',
} as const;

export type TemplatePlatformValue =
	(typeof TEMPLATE_PLATFORM_VALUE)[keyof typeof TEMPLATE_PLATFORM_VALUE];

export const templatePlatformValueSchema = contract(
	'TemplatePlatformValue',
	z.enum(TEMPLATE_PLATFORM_VALUE)
);

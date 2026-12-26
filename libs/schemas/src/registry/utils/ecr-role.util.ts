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

import { registryHost } from './registry-url.util';

const ECR_HOST_PATTERN =
	/^\d{12}\.dkr\.ecr\.(?<region>[a-z0-9-]+)\.amazonaws\.com$/;
const ROLE_ARN_PATTERN = /^arn:aws:iam::(?<accountId>\d{12}):role\/.+$/;

interface RegistryIdentity {
	registryUrl: string;
	username: string;
}

export interface EcrRole {
	region: string;
	roleArn: string;
	accountId: string;
}

export function ecrRegion(registryUrl: string): string | null {
	const { region } =
		ECR_HOST_PATTERN.exec(registryHost(registryUrl))?.groups ?? {};
	return region ?? null;
}

export function ecrRoleOf({
	registryUrl,
	username,
}: RegistryIdentity): EcrRole | null {
	const roleArn = username.trim();
	const region = ecrRegion(registryUrl);
	const { accountId } = ROLE_ARN_PATTERN.exec(roleArn)?.groups ?? {};
	if (!region || !accountId) return null;
	return { region, roleArn, accountId };
}

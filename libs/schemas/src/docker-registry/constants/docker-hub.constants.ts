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

export const DOCKER_HUB_URL = 'docker.io';

export const DOCKER_HUB_INDEX_HOST = 'index.docker.io';

export const DOCKER_HUB_HOSTS: ReadonlySet<string> = new Set([
	DOCKER_HUB_URL,
	DOCKER_HUB_INDEX_HOST,
	'registry-1.docker.io',
	'registry.hub.docker.com',
]);

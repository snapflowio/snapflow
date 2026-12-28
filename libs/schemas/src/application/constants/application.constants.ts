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

import { BYTES_PER_GIB } from '../../common/constants/byte.constants';

export const APPLICATION_DEFAULTS = {
	BUILD_PATH: '/',
	DOCKERFILE: 'Dockerfile',
	PREVIEW_PORT: 3000,
	PREVIEW_PATH: '/',
	PREVIEW_LIMIT: 3,
} as const;

export const APPLICATION_LIMITS = {
	DOCKERFILE_LENGTH: 65_536,
	DROP_ARCHIVE_BYTES: BYTES_PER_GIB,
	WATCH_PATHS: 100,
	WATCH_PATH_LENGTH: 1_024,
	PREVIEW_LABELS: 50,
	PREVIEW_LABEL_LENGTH: 50,
	PREVIEWS: 50,
} as const;

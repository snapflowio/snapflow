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

const PATH_SEPARATOR = '/';
const LOCAL_HOST = 'localhost';
const HOST_PATTERN = /[.:\p{Lu}]/u;

export interface ImageHostParts {
	host: string | null;
	path: string;
}

export function splitImageHost(image: string): ImageHostParts {
	const separator = image.indexOf(PATH_SEPARATOR);
	const candidate = separator < 0 ? '' : image.slice(0, separator);
	return candidate === LOCAL_HOST || HOST_PATTERN.test(candidate)
		? { host: candidate, path: image.slice(separator + 1) }
		: { host: null, path: image };
}

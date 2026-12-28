/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the 'License');
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an 'AS IS' BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ServiceIconMediaType } from '../enums/service-icon-media-type.enum';

export const SERVICE_ICON_LIMITS = {
	MAXIMUM_BYTES: 64 * 1_024,
	MAXIMUM_DIMENSION_PIXELS: 512,
} as const;

const SERVICE_ICON_FORMATS = Object.values(ServiceIconMediaType).join(', ');

export const SERVICE_ICON_MESSAGES = {
	UNSUPPORTED: `Icon must be a base64 data URL of one of: ${SERVICE_ICON_FORMATS}`,
	TOO_LARGE: `Icon can be at most ${SERVICE_ICON_LIMITS.MAXIMUM_BYTES} bytes`,
	CONTENT_MISMATCH: 'Icon content is not an image of the declared type',
	DIMENSIONS: `Icon can be at most ${SERVICE_ICON_LIMITS.MAXIMUM_DIMENSION_PIXELS} by ${SERVICE_ICON_LIMITS.MAXIMUM_DIMENSION_PIXELS} pixels`,
} as const;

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
import { maximumBytes } from '../../common/refinements/maximum-bytes.refinement';
import { HTTP_EXPOSURE_PATH_PATTERN } from '../../networking/constants/networking.constants';
import { withoutTrailingSlashes } from '../../networking/utils/route-path.util';
import {
	DOMAIN_LIMITS,
	DOMAIN_MESSAGES,
	DOMAIN_PATH_PATTERN,
	VALID_HOSTNAME_PATTERN,
} from '../constants/domain.constants';

export const domainHostField = z
	.string()
	.min(1, DOMAIN_MESSAGES.HOST_REQUIRED)
	.max(DOMAIN_LIMITS.MAXIMUM_HOST_LENGTH)
	.refine((value) => value === value.trim(), DOMAIN_MESSAGES.HOST_SPACES)
	.regex(VALID_HOSTNAME_PATTERN, DOMAIN_MESSAGES.HOST_INVALID);

export const domainRoutePathField = z
	.string()
	.min(1)
	.max(DOMAIN_LIMITS.MAXIMUM_PATH_LENGTH, { abort: true })
	.check(maximumBytes(DOMAIN_LIMITS.MAXIMUM_PATH_LENGTH))
	.regex(DOMAIN_PATH_PATTERN, DOMAIN_MESSAGES.PATH_INVALID)
	.regex(HTTP_EXPOSURE_PATH_PATTERN, DOMAIN_MESSAGES.PATH_ROUTE_INVALID)
	.overwrite(withoutTrailingSlashes);

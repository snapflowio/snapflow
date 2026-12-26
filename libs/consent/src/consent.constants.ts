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

import { CONSENT_BANNER } from '@snapflow/legal/consent-banner';

export const CONSENT_COOKIE = 'snapflow_consent';
export const CONSENT_VERSION = CONSENT_BANNER.metadata.version;
export const CONSENT_TEXT_SHA256 = CONSENT_BANNER.sha256;
export const CONSENT_MAX_AGE_MILLISECONDS = 180 * 24 * 60 * 60 * 1000;

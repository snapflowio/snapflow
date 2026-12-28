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

export const APP_NAME_BASE_MAX_LENGTH = 40;

export const APP_NAME_SUFFIX_LENGTH = 6;

export const APP_NAME_SUFFIX_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

export const APP_NAME_SEPARATOR = '-';

export const APP_NAME_FALLBACK_BASE = 'service';

export const APP_NAME_MAX_LENGTH =
	APP_NAME_BASE_MAX_LENGTH + APP_NAME_SEPARATOR.length + APP_NAME_SUFFIX_LENGTH;

export const APP_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

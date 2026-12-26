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

export const BILLING_PROFILE_LIMITS = {
	LEGAL_NAME: 200,
	ADDRESS_LINE: 200,
	CITY: 100,
	REGION: 100,
	POSTAL_CODE: 32,
	TAX_ID: 64,
} as const;

export const COUNTRY_CODE_LENGTH = 2;

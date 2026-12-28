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

import { AbuseReportCategory } from '../enums/abuse-report-category.enum';

export const ABUSE_INTAKE_LIMITS = {
	maximumUrlLength: 2_048,
	maximumTextLength: 10_000,
	maximumNameLength: 200,
	maximumEmailLength: 320,
	maximumSignatureLength: 200,
	maximumNcmecReportIdLength: 64,
} as const;

export const ANONYMOUS_REPORT_CATEGORIES: ReadonlySet<AbuseReportCategory> =
	new Set([AbuseReportCategory.CSAM, AbuseReportCategory.THREAT_TO_LIFE]);

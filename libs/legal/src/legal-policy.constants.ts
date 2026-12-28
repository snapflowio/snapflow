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

export const LEGAL_POLICY = {
	LIABILITY_CAP_USD: 50,
	LIABILITY_FEE_MONTHS: 1,
	CHANGE_NOTICE_DAYS: 30,
	HOST_CHANGE_NOTICE_DAYS: 15,
	DISPUTE_NOTICE_DAYS: 45,
	ARBITRATION_OPT_OUT_DAYS: 30,
	CLAIM_LIMITATION_YEARS: 1,
	MASS_CLAIM_THRESHOLD: 25,
	MASS_CLAIM_BATCH_SIZE: 100,
	EXPORT_WINDOW_DAYS: 30,
	CONVENIENCE_TERMINATION_NOTICE_DAYS: 30,
	BREACH_CURE_DAYS: 10,
	METERING_DISPUTE_DAYS: 60,
	HOST_PAYOUT_DISPUTE_DAYS: 30,
	SUBPROCESSOR_NOTICE_DAYS: 30,
	SUBPROCESSOR_OBJECTION_DAYS: 10,
} as const;

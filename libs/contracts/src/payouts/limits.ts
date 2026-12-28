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

import { USDC_UNIT } from '../escrow/limits';

export const MIN_RELEASE_DELAY = 172_800n;

export const MAX_RELEASE_DELAY = 604_800n;

export const MIN_PAYOUT_CHANGE_DELAY = 172_800n;

export const MAX_PAYOUT_CHANGE_DELAY = 259_200n;

export const POSTING_LIMIT_WINDOW = 86_400n;

export const MAX_POSTINGS_PER_CALL = 100;

export const LOCK_SLOTS = 5;

export const MAX_RELAY_FEE = USDC_UNIT;

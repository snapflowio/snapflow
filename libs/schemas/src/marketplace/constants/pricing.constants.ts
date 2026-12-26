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

export const BASIS_POINTS_PER_PERCENT = 100;

export const PLATFORM_FEE_BASIS_POINTS = 4_000;

export const GPU_PLATFORM_FEE_BASIS_POINTS = 2_500;

export const INTERRUPTIBLE_PRICE = {
	DEFAULT_BASIS_POINTS: 5_000,
	MINIMUM_BASIS_POINTS: 1,
} as const;

export const SHARED_VCPUS_PER_GUARANTEED_VCPU = 4;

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

export const GPU_CATALOG = [
	{
		type: 'rtx_2060_6gb',
		name: 'RTX 2060 6 GB',
		memoryGib: 6,
		matrixTflops: 25.8,
		pciDeviceIds: ['0x1f08', '0x1e89'],
	},
	{
		type: 'rtx_2060_12gb',
		name: 'RTX 2060 12 GB',
		memoryGib: 12,
		matrixTflops: 28.7,
		pciDeviceIds: ['0x1f03'],
	},
	{
		type: 'rtx_2060_super',
		name: 'RTX 2060 SUPER',
		memoryGib: 8,
		matrixTflops: 28.7,
		pciDeviceIds: ['0x1f06', '0x1f42', '0x1f47'],
	},
	{
		type: 'rtx_2070',
		name: 'RTX 2070',
		memoryGib: 8,
		matrixTflops: 29.9,
		pciDeviceIds: ['0x1f02', '0x1f07'],
	},
	{
		type: 'rtx_2070_super',
		name: 'RTX 2070 SUPER',
		memoryGib: 8,
		matrixTflops: 36.2,
		pciDeviceIds: ['0x1e84', '0x1ec2', '0x1ec7'],
	},
	{
		type: 'rtx_2080',
		name: 'RTX 2080',
		memoryGib: 8,
		matrixTflops: 40.3,
		pciDeviceIds: ['0x1e82', '0x1e87'],
	},
	{
		type: 'rtx_2080_super',
		name: 'RTX 2080 SUPER',
		memoryGib: 8,
		matrixTflops: 44.6,
		pciDeviceIds: ['0x1e81'],
	},
	{
		type: 'rtx_2080_ti',
		name: 'RTX 2080 Ti',
		memoryGib: 11,
		matrixTflops: 53.8,
		pciDeviceIds: ['0x1e04', '0x1e07'],
	},
	{
		type: 'rtx_3050_6gb',
		name: 'RTX 3050 6 GB',
		memoryGib: 6,
		matrixTflops: 13.5,
		pciDeviceIds: ['0x2584'],
	},
	{
		type: 'rtx_3050_8gb',
		name: 'RTX 3050 8 GB',
		memoryGib: 8,
		matrixTflops: 18.2,
		pciDeviceIds: ['0x2507', '0x2508', '0x2582'],
	},
	{
		type: 'rtx_3060_8gb',
		name: 'RTX 3060 8 GB',
		memoryGib: 8,
		matrixTflops: 25.5,
		pciDeviceIds: ['0x24c7', '0x2487', '0x2503', '0x2504', '0x2544'],
	},
	{
		type: 'rtx_3060_12gb',
		name: 'RTX 3060 12 GB',
		memoryGib: 12,
		matrixTflops: 25.5,
		pciDeviceIds: ['0x2487', '0x2503', '0x2504', '0x2544'],
	},
	{
		type: 'rtx_3060_ti',
		name: 'RTX 3060 Ti',
		memoryGib: 8,
		matrixTflops: 32.4,
		pciDeviceIds: ['0x2414', '0x2486', '0x2489', '0x24c9'],
	},
	{
		type: 'rtx_3070',
		name: 'RTX 3070',
		memoryGib: 8,
		matrixTflops: 40.6,
		pciDeviceIds: ['0x2484', '0x2488'],
	},
	{
		type: 'rtx_3070_ti',
		name: 'RTX 3070 Ti',
		memoryGib: 8,
		matrixTflops: 43.5,
		pciDeviceIds: ['0x2207', '0x2482'],
	},
	{
		type: 'rtx_3080_10gb',
		name: 'RTX 3080 10 GB',
		memoryGib: 10,
		matrixTflops: 59.5,
		pciDeviceIds: ['0x2206', '0x2216'],
	},
	{
		type: 'rtx_3080_12gb',
		name: 'RTX 3080 12 GB',
		memoryGib: 12,
		matrixTflops: 61.3,
		pciDeviceIds: ['0x220a'],
	},
	{
		type: 'rtx_3080_ti',
		name: 'RTX 3080 Ti',
		memoryGib: 12,
		matrixTflops: 68.2,
		pciDeviceIds: ['0x2208'],
	},
	{
		type: 'rtx_3090',
		name: 'RTX 3090',
		memoryGib: 24,
		matrixTflops: 71.2,
		pciDeviceIds: ['0x2204'],
	},
	{
		type: 'rtx_3090_ti',
		name: 'RTX 3090 Ti',
		memoryGib: 24,
		matrixTflops: 80,
		pciDeviceIds: ['0x2203'],
	},
	{
		type: 'rtx_4060',
		name: 'RTX 4060',
		memoryGib: 8,
		matrixTflops: 30.2,
		pciDeviceIds: ['0x2808', '0x2882'],
	},
	{
		type: 'rtx_4060_ti_8gb',
		name: 'RTX 4060 Ti 8 GB',
		memoryGib: 8,
		matrixTflops: 44.1,
		pciDeviceIds: ['0x2788', '0x2803'],
	},
	{
		type: 'rtx_4060_ti_16gb',
		name: 'RTX 4060 Ti 16 GB',
		memoryGib: 16,
		matrixTflops: 44.1,
		pciDeviceIds: ['0x2805'],
	},
	{
		type: 'rtx_4070',
		name: 'RTX 4070',
		memoryGib: 12,
		matrixTflops: 58.3,
		pciDeviceIds: ['0x2709', '0x2786'],
	},
	{
		type: 'rtx_4070_super',
		name: 'RTX 4070 SUPER',
		memoryGib: 12,
		matrixTflops: 71,
		pciDeviceIds: ['0x2783'],
	},
	{
		type: 'rtx_4070_ti',
		name: 'RTX 4070 Ti',
		memoryGib: 12,
		matrixTflops: 80.2,
		pciDeviceIds: ['0x2782'],
	},
	{
		type: 'rtx_4070_ti_super',
		name: 'RTX 4070 Ti SUPER',
		memoryGib: 16,
		matrixTflops: 88.2,
		pciDeviceIds: ['0x2689', '0x2705'],
	},
	{
		type: 'rtx_4080',
		name: 'RTX 4080',
		memoryGib: 16,
		matrixTflops: 97.5,
		pciDeviceIds: ['0x2704'],
	},
	{
		type: 'rtx_4080_super',
		name: 'RTX 4080 SUPER',
		memoryGib: 16,
		matrixTflops: 104.4,
		pciDeviceIds: ['0x2702'],
	},
	{
		type: 'rtx_4090_d',
		name: 'RTX 4090 D',
		memoryGib: 24,
		matrixTflops: 147.1,
		pciDeviceIds: ['0x2685'],
	},
	{
		type: 'rtx_4090',
		name: 'RTX 4090',
		memoryGib: 24,
		matrixTflops: 165.2,
		pciDeviceIds: ['0x2684'],
	},
	{
		type: 'rtx_5050',
		name: 'RTX 5050',
		memoryGib: 8,
		matrixTflops: 26.3,
		pciDeviceIds: ['0x2d83'],
	},
	{
		type: 'rtx_5060',
		name: 'RTX 5060',
		memoryGib: 8,
		matrixTflops: 38.4,
		pciDeviceIds: ['0x2d05', '0x2f06'],
	},
	{
		type: 'rtx_5060_ti_8gb',
		name: 'RTX 5060 Ti 8 GB',
		memoryGib: 8,
		matrixTflops: 47.4,
		pciDeviceIds: ['0x2d04'],
	},
	{
		type: 'rtx_5060_ti_16gb',
		name: 'RTX 5060 Ti 16 GB',
		memoryGib: 16,
		matrixTflops: 47.4,
		pciDeviceIds: ['0x2d04'],
	},
	{
		type: 'rtx_5070',
		name: 'RTX 5070',
		memoryGib: 12,
		matrixTflops: 61.7,
		pciDeviceIds: ['0x2c09', '0x2f04'],
	},
	{
		type: 'rtx_5070_ti',
		name: 'RTX 5070 Ti',
		memoryGib: 16,
		matrixTflops: 87.9,
		pciDeviceIds: ['0x2c05'],
	},
	{
		type: 'rtx_5080',
		name: 'RTX 5080',
		memoryGib: 16,
		matrixTflops: 112.6,
		pciDeviceIds: ['0x2c02'],
	},
	{
		type: 'rtx_5090_d_v2',
		name: 'RTX 5090 D V2',
		memoryGib: 24,
		matrixTflops: 209.5,
		pciDeviceIds: ['0x2b8c'],
	},
	{
		type: 'rtx_5090_d',
		name: 'RTX 5090 D',
		memoryGib: 32,
		matrixTflops: 209.5,
		pciDeviceIds: ['0x2b87'],
	},
	{
		type: 'rtx_5090',
		name: 'RTX 5090',
		memoryGib: 32,
		matrixTflops: 209.5,
		pciDeviceIds: ['0x2b85'],
	},
] as const;

export const GPU_CAPACITY = {
	MINIMUM_USABLE_PERCENT: 85,
} as const;

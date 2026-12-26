/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SDK_REFERENCE } from './sdk-reference';

const [SDK_SECTION, SDK_GENERATED] = SDK_REFERENCE.output.split('/');
const SDK_GUIDES = `${SDK_SECTION}/!(${SDK_GENERATED})`;

export const LLMS_GENERATED_PAGES = `${SDK_REFERENCE.output}/**`;

export const LLMS_CUSTOM_SETS = [
	{
		label: 'Customers',
		description:
			'Deploy apps, databases and sandboxes, billing and organizations',
		paths: [
			'get-started/**',
			'concepts/**',
			'deploy/**',
			'sandboxes/**',
			'billing/**',
			'organization/**',
			'troubleshooting/**',
		],
	},
	{
		label: 'Hosts',
		description: 'Run a machine and rent it out',
		paths: ['hosts/**'],
	},
	{
		label: 'SDK',
		description: 'TypeScript SDK guides and reference',
		paths: [SDK_SECTION, SDK_GUIDES, `${SDK_GUIDES}/**`],
	},
];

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
import { contract } from '../../common/utils/contract.util.js';

export const TEMPLATE_CATEGORY = {
	GAME_SERVER: 'game-server',
	AI: 'ai',
	DEVELOPER: 'developer',
	AUTOMATION: 'automation',
	MONITORING: 'monitoring',
	DATABASE: 'database',
	STORAGE: 'storage',
	PRODUCTIVITY: 'productivity',
	MEDIA: 'media',
	SECURITY: 'security',
} as const;

export type TemplateCategory =
	(typeof TEMPLATE_CATEGORY)[keyof typeof TEMPLATE_CATEGORY];

export const templateCategorySchema = contract(
	'TemplateCategory',
	z.enum(TEMPLATE_CATEGORY)
);

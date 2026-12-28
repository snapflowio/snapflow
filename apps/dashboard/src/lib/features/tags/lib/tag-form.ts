/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	tagColorField,
	tagNameField,
} from '@snapflow/schemas/tag/schemas/tag-fields.schema';
import * as z from 'zod';

export const DEFAULT_TAG_COLOR = '#3b82f6';

export const tagFormSchema = z.object({
	name: tagNameField,
	color: tagColorField,
});

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const SOCIAL_IMAGE_SIZE = { width: 1200, height: 630 } as const;

export const SOCIAL_IMAGE_FORMAT = {
	format: 'jpeg',
	quality: 88,
	extension: 'jpg',
	type: 'image/jpeg',
} as const;

export const SOCIAL_IMAGE_ROUTE = '/social-image';

export const SOCIAL_IMAGE_VARIANTS = ['field', 'docs'] as const;

export type SocialImageVariant = (typeof SOCIAL_IMAGE_VARIANTS)[number];

export const SOCIAL_IMAGE_OUTPUTS = {
	field: 'public/assets/snapflow-social.jpg',
	docs: '../docs/public/assets/snapflow-docs-social.jpg',
} as const satisfies Record<SocialImageVariant, string>;

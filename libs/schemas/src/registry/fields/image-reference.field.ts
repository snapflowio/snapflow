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
import { LATEST_IMAGE_TAG } from '../constants/image-reference.constants';
import {
	ImageReference,
	ImageReferenceError,
} from '../values/image-reference.value';

export const imageReferenceField = z
	.string()
	.trim()
	.min(1, {
		error: 'Enter a container image such as ubuntu:24.04',
		abort: true,
	})
	.superRefine((value, context) => {
		try {
			ImageReference.parse(value);
		} catch (error) {
			if (!(error instanceof ImageReferenceError)) throw error;
			context.addIssue({ code: 'custom', message: error.message });
		}
	});

export const pinnedImageReferenceField = imageReferenceField.refine(
	(value) => {
		const image = ImageReference.tryParse(value);
		return (
			image === null ||
			image.digest !== undefined ||
			(image.tag !== undefined && image.tag !== LATEST_IMAGE_TAG)
		);
	},
	{
		error:
			'Pin a fixed tag such as ubuntu:24.04 or a digest such as @sha256:..., not :latest',
	}
);

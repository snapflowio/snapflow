/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GithubAppRegistration } from '@snapflow/api-client';

const MANIFEST_FIELD = 'manifest';

export function registerGithubApp({
	action,
	manifest,
}: GithubAppRegistration): void {
	const form = document.createElement('form');
	form.method = 'post';
	form.action = action;
	const field = document.createElement('input');
	field.type = 'hidden';
	field.name = MANIFEST_FIELD;
	field.value = manifest;
	form.append(field);
	document.body.append(form);
	form.submit();
}

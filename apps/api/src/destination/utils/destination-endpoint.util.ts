/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { VIRTUAL_HOSTED_ENDPOINT_SUFFIXES } from '../constants/destination.constants';

const TRAILING_SLASHES = /\/+$/;

export function normalizeEndpoint(endpoint: string): string {
	const url = new URL(endpoint);
	url.search = '';
	return url.href.replace(TRAILING_SLASHES, '');
}

export function usesPathStyle(endpoint: string): boolean {
	const { hostname } = new URL(endpoint);
	return !VIRTUAL_HOSTED_ENDPOINT_SUFFIXES.some((suffix) =>
		hostname.endsWith(suffix)
	);
}

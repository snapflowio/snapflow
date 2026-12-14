/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const POLICY_PATH = '/.well-known/mta-sts.txt';
const NOT_FOUND_STATUS = 404;
const POLICY_CACHE_SECONDS = 3600;

export default {
	fetch(request, env) {
		if (new URL(request.url).pathname !== POLICY_PATH) {
			return new Response(null, { status: NOT_FOUND_STATUS });
		}
		return new Response(env.POLICY, {
			headers: {
				'content-type': 'text/plain; charset=utf-8',
				'cache-control': `public, max-age=${POLICY_CACHE_SECONDS}`,
			},
		});
	},
};

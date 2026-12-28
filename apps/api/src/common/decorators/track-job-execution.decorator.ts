/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TrackableJobExecutions } from '../types/trackable-job-executions.types';

export function TrackJobExecution() {
	return (
		target: object,
		_propertyKey: PropertyKey,
		descriptor: PropertyDescriptor
	) => {
		const original = descriptor.value;
		if (typeof original !== 'function') {
			throw new TypeError('@TrackJobExecution can only decorate methods');
		}

		descriptor.value = function (
			this: TrackableJobExecutions,
			...args: unknown[]
		): Promise<unknown> {
			if (!this.activeJobs) {
				return Promise.reject(
					new Error(
						`@TrackJobExecution requires 'activeJobs' property on ${target.constructor.name}`
					)
				);
			}
			const execution = (async () => original.apply(this, args))();
			const { activeJobs } = this;
			activeJobs.add(execution);
			return execution.finally(() => activeJobs.delete(execution));
		};
	};
}

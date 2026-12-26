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

import {
	type GetServiceMetricsData,
	type GetServiceRequestMetricsData,
	getServiceMetrics,
	getServiceRequestMetrics,
} from '@snapflow/api-client';
import type { QueryOf, RequestOptions } from '../../core/api-resource';
import { ScopedResource } from '../../core/scope';

export class ServiceMetrics extends ScopedResource {
	async resources(
		query: QueryOf<GetServiceMetricsData> = {},
		options?: RequestOptions
	) {
		return this.request(
			getServiceMetrics,
			{ path: { serviceId: await this.scopeId(options) }, query },
			options
		);
	}

	async requests(
		query: QueryOf<GetServiceRequestMetricsData> = {},
		options?: RequestOptions
	) {
		return this.request(
			getServiceRequestMetrics,
			{ path: { serviceId: await this.scopeId(options) }, query },
			options
		);
	}
}

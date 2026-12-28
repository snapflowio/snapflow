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
	getMemberAccess,
	getOrganizationMember,
	listOrganizationMembers,
	type ReplaceMemberAccess,
	removeOrganizationMember,
	replaceMemberAccess,
	updateOrganizationMemberRoles,
} from '@snapflow/api-client';
import { ApiResource, type RequestOptions } from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class OrganizationMembers extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listOrganizationMembers, {}, options);
	}
}

export class OrganizationMember extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(
			getOrganizationMember,
			{ path: { memberId: this.id } },
			options
		);
	}

	setRoles(roles: string[], options?: RequestOptions) {
		return this.request(
			updateOrganizationMemberRoles,
			{ path: { memberId: this.id }, body: { roles } },
			options
		);
	}

	remove(options?: RequestOptions) {
		return this.request(
			removeOrganizationMember,
			{ path: { memberId: this.id } },
			options
		);
	}

	access(options?: RequestOptions) {
		return this.request(
			getMemberAccess,
			{ path: { memberId: this.id } },
			options
		);
	}

	replaceAccess(body: ReplaceMemberAccess, options?: RequestOptions) {
		return this.request(
			replaceMemberAccess,
			{ path: { memberId: this.id }, body },
			options
		);
	}
}

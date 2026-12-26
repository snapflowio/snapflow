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
	getOrganizationLimits,
	getOrganizationQuotaTier,
	getOrganizationUsageOverview,
	listOrganizationQuotaIncreaseRequests,
	listOrganizationRoles,
} from '@snapflow/api-client';
import {
	type ApiContext,
	ApiResource,
	type RequestOptions,
} from '../core/api-resource';
import { OrganizationInvitation, OrganizationInvitations } from './invitations';
import { OrganizationMember, OrganizationMembers } from './members';

export class QuotaIncreaseRequests extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listOrganizationQuotaIncreaseRequests, {}, options);
	}
}

export class OrganizationRoles extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listOrganizationRoles, {}, options);
	}
}

export class Organization extends ApiResource {
	readonly members: OrganizationMembers;
	readonly invitations: OrganizationInvitations;
	readonly roles: OrganizationRoles;
	readonly quotaIncreaseRequests: QuotaIncreaseRequests;

	constructor(context: ApiContext) {
		super(context);
		this.members = new OrganizationMembers(context);
		this.invitations = new OrganizationInvitations(context);
		this.roles = new OrganizationRoles(context);
		this.quotaIncreaseRequests = new QuotaIncreaseRequests(context);
	}

	member(memberId: string): OrganizationMember {
		return new OrganizationMember(this.context, memberId);
	}

	invitation(invitationId: string): OrganizationInvitation {
		return new OrganizationInvitation(this.context, invitationId);
	}

	limits(options?: RequestOptions) {
		return this.request(getOrganizationLimits, {}, options);
	}

	quotaTier(options?: RequestOptions) {
		return this.request(getOrganizationQuotaTier, {}, options);
	}

	usage(options?: RequestOptions) {
		return this.request(getOrganizationUsageOverview, {}, options);
	}
}

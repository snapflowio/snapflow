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
	cancelOrganizationInvitation,
	createOrganizationInvitation,
	listOrganizationInvitations,
	resendOrganizationInvitation,
} from '@snapflow/api-client';
import { ApiResource, type RequestOptions } from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class OrganizationInvitations extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listOrganizationInvitations, {}, options);
	}

	create(email: string, roles: string[], options?: RequestOptions) {
		return this.request(
			createOrganizationInvitation,
			{ body: { email, roles } },
			options
		);
	}
}

export class OrganizationInvitation extends ResourceHandle {
	resend(options?: RequestOptions) {
		return this.request(
			resendOrganizationInvitation,
			{ path: { invitationId: this.id } },
			options
		);
	}

	cancel(options?: RequestOptions) {
		return this.request(
			cancelOrganizationInvitation,
			{ path: { invitationId: this.id } },
			options
		);
	}
}

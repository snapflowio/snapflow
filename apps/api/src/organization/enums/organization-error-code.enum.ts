/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum OrganizationErrorCode {
	QUOTA_NOT_FOUND = 'organization_quota_not_found',
	QUOTA_ALREADY_EXISTS = 'organization_quota_already_exists',
	PERSONAL_ORGANIZATION_MISSING = 'personal_organization_missing',
	MEMBER_NOT_FOUND = 'member_not_found',
	MEMBER_ACCESS_INVALID = 'member_access_invalid',
	MEMBER_ACCESS_ABOVE_OWN = 'member_access_above_own',
	ALL_PROJECTS_REQUIRED = 'all_projects_access_required',
	API_KEY_LIMITED_TO_PROJECTS = 'api_key_limited_to_projects',
	INVITATION_NOT_FOUND = 'invitation_not_found',
	INVITATION_LIMIT_REACHED = 'invitation_limit_reached',
	INVITATION_EMAIL_FAILED = 'invitation_email_failed',
	ALREADY_MEMBER = 'already_member',
	ROLE_NOT_FOUND = 'organization_role_not_found',
	OWNER_ROLE_DASHBOARD_ONLY = 'owner_role_dashboard_only',
	SUSPENSION_HELD_BY_SANCTIONS = 'organization_suspension_held_by_sanctions',
	SUSPENSION_HELD_BY_PAYMENT_REVIEW = 'organization_suspension_held_by_payment_review',
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package manager

import "errors"

var (
	ErrS3LocationRequired = errors.New(
		"s3 storage requires " + S3RegionEnvironment + " and " + S3BucketEnvironment,
	)
	ErrS3EndpointInsecure     = errors.New(S3RegionEndpointEnvironment + " must use https in production")
	ErrAuthJWKSURLRequired    = errors.New(AuthJWKSURLEnvironment + " is required")
	ErrGarbageScheduleInvalid = errors.New(
		GCIntervalEnvironment + " and " + GCGracePeriodEnvironment + " must be positive durations",
	)
	ErrDockerHubCredentialsIncomplete = errors.New(
		DockerHubUsernameEnvironment + " and " + DockerHubPasswordEnvironment + " must be set together",
	)
	ErrGarbageGracePeriodTooShort = errors.New(
		GCGracePeriodEnvironment + " must cover the longest direct upload credential in production",
	)
)

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package manager

import (
	"log/slog"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/snapshot-manager/internal/garbage"
	"github.com/snapflowio/snapshot-manager/internal/registry"
)

const (
	environmentPrefix            = "SNAPSHOT_MANAGER_"
	S3RegionEnvironment          = environmentPrefix + "STORAGE_S3_REGION"
	S3BucketEnvironment          = environmentPrefix + "STORAGE_S3_BUCKET"
	S3RegionEndpointEnvironment  = environmentPrefix + "STORAGE_S3_REGIONENDPOINT"
	AuthJWKSURLEnvironment       = environmentPrefix + "AUTH_JWKS_URL"
	HTTPSecretEnvironment        = environmentPrefix + "HTTP_SECRET"
	GCIntervalEnvironment        = environmentPrefix + "GC_INTERVAL"
	GCGracePeriodEnvironment     = environmentPrefix + "GC_GRACE_PERIOD"
	DockerHubUsernameEnvironment = environmentPrefix + "DOCKERHUB_USERNAME"
	DockerHubPasswordEnvironment = environmentPrefix + "DOCKERHUB_PASSWORD"
)

func environmentVariables() []string {
	return []string{
		S3RegionEnvironment,
		S3BucketEnvironment,
		S3RegionEndpointEnvironment,
		AuthJWKSURLEnvironment,
		HTTPSecretEnvironment,
		GCIntervalEnvironment,
		GCGracePeriodEnvironment,
		DockerHubUsernameEnvironment,
		DockerHubPasswordEnvironment,
	}
}

type Config struct {
	Profile  deployment.Profile
	LogLevel slog.Level
	Registry registry.Config
	Garbage  garbage.Schedule
}

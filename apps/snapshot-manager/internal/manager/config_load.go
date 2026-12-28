// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package manager

import (
	"fmt"
	"os"
	"strings"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/common-go/pkg/logging"
)

func LoadConfig(profile deployment.Profile) (Config, error) {
	cfg, err := profileConfig(profile)
	if err != nil {
		return Config{}, err
	}
	if err := deployment.RejectUnknownEnvironment(environmentPrefix, environmentVariables()); err != nil {
		return Config{}, fmt.Errorf("snapshot manager environment: %w", err)
	}
	cfg.LogLevel, err = logging.EnvironmentLevel(cfg.LogLevel)
	if err != nil {
		return Config{}, err
	}
	registryConfig := &cfg.Registry
	registryConfig.Storage.S3Region = deployment.EnvironmentOr(S3RegionEnvironment, registryConfig.Storage.S3Region)
	registryConfig.Storage.S3Bucket = deployment.EnvironmentOr(S3BucketEnvironment, registryConfig.Storage.S3Bucket)
	registryConfig.Storage.S3RegionEndpoint = deployment.EnvironmentOr(
		S3RegionEndpointEnvironment,
		registryConfig.Storage.S3RegionEndpoint,
	)
	registryConfig.Auth.JWKSURL = strings.TrimSpace(os.Getenv(AuthJWKSURLEnvironment))
	registryConfig.HTTPSecret = strings.TrimSpace(os.Getenv(HTTPSecretEnvironment))
	registryConfig.DockerHub.Username = strings.TrimSpace(os.Getenv(DockerHubUsernameEnvironment))
	registryConfig.DockerHub.Password = strings.TrimSpace(os.Getenv(DockerHubPasswordEnvironment))
	cfg.Garbage.Interval, err = deployment.EnvironmentDuration(GCIntervalEnvironment, cfg.Garbage.Interval)
	if err != nil {
		return Config{}, err
	}
	cfg.Garbage.GracePeriod, err = deployment.EnvironmentDuration(GCGracePeriodEnvironment, cfg.Garbage.GracePeriod)
	if err != nil {
		return Config{}, err
	}
	if err := cfg.Validate(); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

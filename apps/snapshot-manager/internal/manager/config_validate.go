// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package manager

import (
	"strings"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/snapshot-manager/internal/directupload"
)

const secureEndpointScheme = "https://"

func (c Config) Validate() error {
	storage := c.Registry.Storage
	if storage.S3Configured() && (storage.S3Region == "" || storage.S3Bucket == "") {
		return ErrS3LocationRequired
	}
	if c.Profile == deployment.Production && storage.S3RegionEndpoint != "" &&
		!strings.HasPrefix(storage.S3RegionEndpoint, secureEndpointScheme) {
		return ErrS3EndpointInsecure
	}
	if c.Registry.Auth.JWKSURL == "" {
		return ErrAuthJWKSURLRequired
	}
	if !c.Registry.DockerHub.Complete() {
		return ErrDockerHubCredentialsIncomplete
	}
	if !c.Garbage.Valid() {
		return ErrGarbageScheduleInvalid
	}
	if c.Profile == deployment.Production && c.Garbage.GracePeriod < directupload.MaximumCredentialTTL {
		return ErrGarbageGracePeriodTooShort
	}
	return nil
}

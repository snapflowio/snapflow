// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package config

import (
	"fmt"

	"github.com/snapflowio/common-go/pkg/deployment"
)

type platformLocations interface {
	development() (Locations, error)
	production() (Locations, error)
}

func profileLocations(name deployment.Profile) (Locations, error) {
	platform := hostLocations{}
	switch name {
	case deployment.Development:
		return platform.development()
	case deployment.Production:
		return platform.production()
	default:
		return Locations{}, fmt.Errorf("unsupported Snapflow profile %q", name)
	}
}

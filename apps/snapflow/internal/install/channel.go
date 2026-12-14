// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package install

import (
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
)

func SelectChannel(profile config.Profile, requested updates.Channel) (updates.Channel, error) {
	if requested != "" {
		return requested, nil
	}
	current, err := InspectState(profile)
	if err != nil {
		return "", err
	}
	if current.Active != nil {
		return current.Active.Channel, nil
	}
	return profile.Channel, nil
}

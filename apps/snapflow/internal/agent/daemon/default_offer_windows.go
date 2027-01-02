// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"fmt"

	"github.com/docker/go-units"
	"github.com/shirou/gopsutil/v4/mem"
)

const (
	desktopMemoryShare    = 2
	minimumMemoryOfferGiB = 1
)

func defaultMemoryOfferGiB() (int64, error) {
	memory, err := mem.VirtualMemory()
	if err != nil {
		return 0, fmt.Errorf("size the default memory offer: %w", err)
	}
	return max(minimumMemoryOfferGiB, int64(memory.Total/desktopMemoryShare/units.GiB)), nil
}

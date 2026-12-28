// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package computeruse

import (
	"fmt"

	"github.com/snapflowio/computer-use/plugin"
)

func (u *ComputerUse) GetDisplayInfo() (*plugin.DisplayInfoResponse, error) {
	monitors, err := listDisplays()
	if err != nil {
		return nil, fmt.Errorf("list displays: %w", err)
	}
	displays := make([]plugin.DisplayInfo, len(monitors))
	for i, bounds := range monitors {
		displays[i] = plugin.DisplayInfo{
			ID: i,
			Position: plugin.Position{
				X: bounds.Min.X,
				Y: bounds.Min.Y,
			},
			Size: plugin.Size{
				Width:  bounds.Dx(),
				Height: bounds.Dy(),
			},
			IsActive: true,
		}
	}

	return &plugin.DisplayInfoResponse{
		Displays: displays,
	}, nil
}

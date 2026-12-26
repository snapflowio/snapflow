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

package instancestore

import "time"

type UsageMeter struct {
	GenerationID string       `json:"generationId"`
	Sequence     uint64       `json:"sequence"`
	Running      RunningMeter `json:"running"`
	Network      NetworkMeter `json:"network"`
}

type RunningMeter struct {
	Millis     uint64     `json:"millis"`
	Since      *time.Time `json:"since,omitempty"`
	ObservedAt *time.Time `json:"observedAt,omitempty"`
}

func (meter UsageMeter) Restarted(generationID string, at time.Time) UsageMeter {
	restarted := UsageMeter{GenerationID: generationID, Network: NetworkMeter{Device: meter.Network.Device}}
	if meter.Running.Since != nil {
		restarted.Running.Since, restarted.Running.ObservedAt = &at, &at
	}
	return restarted
}

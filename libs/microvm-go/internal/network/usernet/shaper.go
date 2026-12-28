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

package usernet

import (
	"math"

	"golang.org/x/time/rate"
)

const (
	bitsPerByte       = 8
	minimumBurstBytes = 64 * 1024
	burstWindows      = 100
)

func newShaper() *rate.Limiter {
	return rate.NewLimiter(rate.Inf, minimumBurstBytes)
}

func (shape Shape) apply(shaper *rate.Limiter) {
	bytesPerSecond := shape.BitsPerSecond / bitsPerByte
	burst := int(min(max(shape.BurstBytes, bytesPerSecond/burstWindows, minimumBurstBytes), math.MaxInt32))
	if shape.BitsPerSecond == 0 {
		configureRate(shaper, rate.Inf, burst)
		return
	}
	configureRate(shaper, rate.Limit(bytesPerSecond), burst)
}

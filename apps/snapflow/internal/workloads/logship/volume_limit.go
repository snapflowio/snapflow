// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package logship

import (
	"time"

	"golang.org/x/time/rate"
)

const (
	sustainedBytesPerSecond = 256 << 10
	burstBytes              = 16 << 20
)

func newVolumeLimit() *rate.Limiter {
	return rate.NewLimiter(sustainedBytesPerSecond, burstBytes)
}

func admits(limit *rate.Limiter, record Record) bool {
	return limit.AllowN(time.Now(), recordBytes(len(record.Data)))
}

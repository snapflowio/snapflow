// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import "time"

const (
	LongPollWait       = 25 * time.Second
	longPollReadMargin = 10 * time.Second
	LongPollTimeout    = LongPollWait + longPollReadMargin
	ReportInterval     = 30 * time.Second
	RequestTimeout     = 10 * time.Second
)

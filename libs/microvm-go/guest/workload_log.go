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

package guest

import "time"

const (
	LogSocketPath       = "/run/snapflow/logs.sock"
	LogsStreamRoute     = "logs/stream"
	LogsFromParameter   = "from"
	LogsEpochParameter  = "epoch"
	LogsFollowParameter = "follow"
	LogsFollowDisabled  = "false"
	LogsEpochHeader     = "X-Snapflow-Log-Epoch"
	LogsContentType     = "application/x-ndjson"

	MaximumLogRecordBytes = 16 << 10
)

type OutputStream string

const (
	OutputStdout OutputStream = "stdout"
	OutputStderr OutputStream = "stderr"
	OutputSystem OutputStream = "system"
)

type LogRecord struct {
	Seq       uint64       `json:"seq"`
	Container string       `json:"container"`
	Stream    OutputStream `json:"stream"`
	Time      time.Time    `json:"time"`
	Data      []byte       `json:"data"`
}

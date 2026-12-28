// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
package logship

import (
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const sourceKeySeparator = "-"

type Source struct {
	Kind                 apiclient.MachineLogSourceKind `json:"kind"`
	ID                   string                         `json:"id"`
	AssignmentGeneration int                            `json:"assignmentGeneration,omitempty"`
}

func (s Source) key() string {
	return string(s.Kind) + sourceKeySeparator + s.ID
}

type Cursor struct {
	Guest   microvm.LogCursor `json:"guest"`
	NextSeq int64             `json:"nextSeq"`
}

type Record struct {
	Seq       int64               `json:"seq"`
	Container string              `json:"container"`
	Stream    apiclient.LogStream `json:"stream"`
	Time      time.Time           `json:"time"`
	Data      []byte              `json:"data"`
}

type chunkRecord struct {
	Seq  int64     `json:"seq"`
	Time time.Time `json:"time"`
	Data string    `json:"data"`
}

func clockSequenceBase(now time.Time) int64 {
	return now.UnixMicro()
}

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

package vm

import (
	"context"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/guest/control/controlclient"
)

type logStream struct {
	client *controlclient.Client
	stream *controlclient.LogStream
	cursor microvm.LogCursor
}

func (v *VM) StreamLogs(ctx context.Context, cursor microvm.LogCursor) (microvm.LogStream, error) {
	client, err := v.workloadClient()
	if err != nil {
		return nil, err
	}
	stream, err := client.StreamLogs(ctx, cursor.Epoch, cursor.Seq+1)
	if err != nil {
		client.Close()
		return nil, err
	}
	next := microvm.LogCursor{Epoch: stream.Epoch(), Seq: cursor.Seq}
	if next.Epoch != cursor.Epoch {
		next.Seq = 0
	}
	return &logStream{client: client, stream: stream, cursor: next}, nil
}

func (s *logStream) Next() (microvm.LogRecord, error) {
	record, err := s.stream.Next()
	if err != nil {
		return microvm.LogRecord{}, err
	}
	s.cursor.Seq = record.Seq
	return record, nil
}

func (s *logStream) Cursor() microvm.LogCursor {
	return s.cursor
}

func (s *logStream) Close() error {
	defer s.client.Close()
	return s.stream.Close()
}

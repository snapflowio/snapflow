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

package protocol

import (
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"

	"github.com/snapflowio/tunnel-go/streamio"
)

const MaxControlFrameBytes = 64 * 1024

func WriteFrame[T any](writer io.Writer, value T) error {
	payload, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("encode control frame: %w", err)
	}
	if len(payload) == 0 || len(payload) > MaxControlFrameBytes {
		return fmt.Errorf("control frame size %d is outside 1-%d", len(payload), MaxControlFrameBytes)
	}
	var length [4]byte
	binary.BigEndian.PutUint32(length[:], uint32(len(payload)))
	if err := streamio.WriteAll(writer, length[:]); err != nil {
		return fmt.Errorf("write control frame length: %w", err)
	}
	if err := streamio.WriteAll(writer, payload); err != nil {
		return fmt.Errorf("write control frame payload: %w", err)
	}
	return nil
}

func ReadFrame[T any](reader io.Reader, destination *T) error {
	if destination == nil {
		return errors.New("control frame destination is required")
	}
	var length [4]byte
	if _, err := io.ReadFull(reader, length[:]); err != nil {
		return fmt.Errorf("read control frame length: %w", err)
	}
	size := binary.BigEndian.Uint32(length[:])
	if size == 0 || size > MaxControlFrameBytes {
		return fmt.Errorf("control frame size %d is outside 1-%d", size, MaxControlFrameBytes)
	}
	payload := make([]byte, size)
	if _, err := io.ReadFull(reader, payload); err != nil {
		return fmt.Errorf("read control frame payload: %w", err)
	}
	if err := json.Unmarshal(payload, destination); err != nil {
		return fmt.Errorf("decode control frame: %w", err)
	}
	return nil
}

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

package guestnet

import (
	"encoding/binary"
	"errors"
	"fmt"
	"io"
)

const (
	Port          = 2226
	ReadyPort     = 2227
	InterfaceName = "eth0"
	MTU           = 65535
	headerBytes   = 2
)

var errPacketSize = errors.New("a network packet has an unsupported size")

func NewBuffer() []byte {
	return make([]byte, headerBytes+MTU)
}

func Payload(buffer []byte) []byte {
	return buffer[headerBytes:]
}

func WritePacket(writer io.Writer, buffer []byte, packetBytes int) error {
	if packetBytes <= 0 || packetBytes > MTU || headerBytes+packetBytes > len(buffer) {
		return fmt.Errorf("%w: %d bytes", errPacketSize, packetBytes)
	}
	binary.BigEndian.PutUint16(buffer, uint16(packetBytes))
	if _, err := writer.Write(buffer[:headerBytes+packetBytes]); err != nil {
		return fmt.Errorf("write a network packet: %w", err)
	}
	return nil
}

func ReadPacket(reader io.Reader, buffer []byte) ([]byte, error) {
	if _, err := io.ReadFull(reader, buffer[:headerBytes]); err != nil {
		return nil, err
	}
	packetBytes := int(binary.BigEndian.Uint16(buffer))
	if packetBytes == 0 {
		return nil, fmt.Errorf("%w: 0 bytes", errPacketSize)
	}
	packet := buffer[headerBytes : headerBytes+packetBytes]
	if _, err := io.ReadFull(reader, packet); err != nil {
		return nil, fmt.Errorf("read a network packet: %w", err)
	}
	return packet, nil
}

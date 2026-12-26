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

package netpolicy

import (
	"bytes"
	"slices"
)

const (
	ipv4VersionShift   = 4
	ipv4HeaderWordMask = 0x0f
	tcpOffsetShift     = 4
	headerWordBytes    = 4
	tcpDataOffsetIndex = 12
	ipv4Version        = 4
)

func stratumMarkers() [][][]byte {
	return [][][]byte{
		{[]byte(`"mining.subscribe"`)},
		{[]byte(`"mining.authorize"`)},
		{[]byte(`"mining.extranonce.subscribe"`)},
		{[]byte(`"eth_submitLogin"`)},
		{[]byte(`"method"`), []byte(`"login"`), []byte(`"pass"`), []byte(`"agent"`)},
	}
}

func CarriesStratum(packet []byte) bool {
	payload := tcpPayload(packet)
	return slices.ContainsFunc(stratumMarkers(), func(markers [][]byte) bool {
		return !slices.ContainsFunc(markers, func(marker []byte) bool {
			return !bytes.Contains(payload, marker)
		})
	})
}

func tcpPayload(packet []byte) []byte {
	if len(packet) == 0 || packet[0]>>ipv4VersionShift != ipv4Version {
		return nil
	}
	ipHeader := int(packet[0]&ipv4HeaderWordMask) * headerWordBytes
	if len(packet) <= ipHeader+tcpDataOffsetIndex {
		return nil
	}
	tcpHeader := int(packet[ipHeader+tcpDataOffsetIndex]>>tcpOffsetShift) * headerWordBytes
	start := ipHeader + tcpHeader
	if start >= len(packet) {
		return nil
	}
	return packet[start:]
}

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

package addressing

import "log/slog"

type Config struct {
	Probe               bool
	MachineServicePorts []uint16
	PoolSize            int
	StateDirectory      string                                               `json:"-"`
	TAPOwner            func(instanceID string) (uid, gid uint32, err error) `json:"-"`
	Logger              *slog.Logger                                         `json:"-"`
}

type Allocation struct {
	Slot            int
	Namespace       string
	MachineVeth     string
	TransitMachine  string
	TransitInstance string
	TAPDevice       string
	IP              string
	MAC             string
	Gateway         string
	Netmask         string
	DNS             string
}

type MeterReading struct {
	InternetEgressBytes  uint64
	InternetIngressBytes uint64
	MachineEgressBytes   uint64
	MachineIngressBytes  uint64
	PeerBytes            uint64
	TapEgressBytes       uint64
	TapIngressBytes      uint64
	Available            bool
}

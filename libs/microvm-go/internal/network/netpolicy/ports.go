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

import "math"

const (
	DoTPort          = 853
	HTTPPort         = 80
	HTTPSPort        = 443
	ftpPort          = 21
	sshPort          = 22
	telnetPort       = 23
	smtpPort         = 25
	smtpsPort        = 465
	submissionPort   = 587
	altSMTPPort      = 2525
	rdpPort          = 3389
	vncPort          = 5900
	msrpcPort        = 135
	netbiosFirstPort = 137
	netbiosLastPort  = 139
	smbPort          = 445
	chargenPort      = 19
	DNSPort          = 53
	rpcbindPort      = 111
	ntpPort          = 123
	snmpPort         = 161
	ldapPort         = 389
	ssdpPort         = 1900
	wsDiscoveryPort  = 3702
	memcachedPort    = 11211
	stratumPort      = 3333
	stratumAltFirst  = 3334
	stratumAltLast   = 3336
	stratumNiceHash  = 3357
	minerProxyPort   = 4444
	minerPoolFirst   = 5555
	minerPoolLast    = 5556
	minerEthFirst    = 7777
	minerEthLast     = 7778
	minerLegacyPort  = 9999
	minerTLSPort     = 14433
	minerMoneroPort  = 14444
	minerKawpowPort  = 45560
	minerRavenPort   = 45700
)

type PortRange struct {
	First uint16
	Last  uint16
}

func SinglePort(port uint16) PortRange {
	return PortRange{First: port, Last: port}
}

func (ports PortRange) Contains(port uint16) bool {
	return port >= ports.First && port <= ports.Last
}

func WebPorts() []uint16 {
	return []uint16{HTTPPort, HTTPSPort}
}

func NonWebPorts() []PortRange {
	return []PortRange{
		{First: 0, Last: HTTPPort - 1},
		{First: HTTPPort + 1, Last: HTTPSPort - 1},
		{First: HTTPSPort + 1, Last: math.MaxUint16},
	}
}

func MiningPorts() []uint16 {
	ports := []uint16{stratumPort, stratumNiceHash, minerProxyPort, minerLegacyPort, minerTLSPort, minerMoneroPort, minerKawpowPort, minerRavenPort}
	for _, span := range []PortRange{
		{First: stratumAltFirst, Last: stratumAltLast},
		{First: minerPoolFirst, Last: minerPoolLast},
		{First: minerEthFirst, Last: minerEthLast},
	} {
		for port := span.First; port <= span.Last; port++ {
			ports = append(ports, port)
		}
	}
	return ports
}

func BlockedTCPPorts() []PortRange {
	return []PortRange{
		SinglePort(msrpcPort),
		{First: netbiosFirstPort, Last: netbiosLastPort},
		SinglePort(smbPort),
	}
}

func BlockedUDPPorts() []PortRange {
	return []PortRange{
		SinglePort(chargenPort),
		SinglePort(DNSPort),
		SinglePort(rpcbindPort),
		SinglePort(ntpPort),
		{First: netbiosFirstPort, Last: netbiosLastPort},
		SinglePort(snmpPort),
		SinglePort(ldapPort),
		SinglePort(ssdpPort),
		SinglePort(wsDiscoveryPort),
		SinglePort(memcachedPort),
	}
}

func MailPorts() []uint16 { return []uint16{smtpPort, smtpsPort, submissionPort, altSMTPPort} }

func SensitivePorts() []uint16 {
	return []uint16{ftpPort, sshPort, telnetPort, smbPort, rdpPort, vncPort}
}

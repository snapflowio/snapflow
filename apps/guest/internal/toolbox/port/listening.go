// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package port

import (
	"bufio"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"strconv"
	"strings"
)

const (
	tcpTable             = "/proc/net/tcp"
	tcp6Table            = "/proc/net/tcp6"
	listenState          = "0A"
	localAddressField    = 1
	stateField           = 3
	addressPortSeparator = ":"
	hexBase              = 16
	portBits             = 16
)

func listeningPorts() (map[uint16]struct{}, error) {
	ports := make(map[uint16]struct{})
	for _, table := range []string{tcpTable, tcp6Table} {
		if err := collectListening(table, ports); err != nil {
			return nil, err
		}
	}
	return ports, nil
}

func collectListening(table string, ports map[uint16]struct{}) error {
	file, err := os.Open(table)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("open %s: %w", table, err)
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	if !scanner.Scan() {
		return scanner.Err()
	}
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) <= stateField || fields[stateField] != listenState {
			continue
		}
		_, portHex, found := strings.Cut(fields[localAddressField], addressPortSeparator)
		if !found {
			return fmt.Errorf("malformed local address %q in %s", fields[localAddressField], table)
		}
		port, err := strconv.ParseUint(portHex, hexBase, portBits)
		if err != nil {
			return fmt.Errorf("parse port %q in %s: %w", portHex, table, err)
		}
		ports[uint16(port)] = struct{}{}
	}
	return scanner.Err()
}

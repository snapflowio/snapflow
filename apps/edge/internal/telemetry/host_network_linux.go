// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package telemetry

import (
	"bufio"
	"errors"
	"fmt"
	"math"
	"os"
	"sort"
	"strconv"
	"strings"

	"github.com/prometheus/procfs"
)

var errNoDefaultRouteInterface = errors.New("no default-route network interface found")

const (
	ipv4RoutePath     = "/proc/net/route"
	ipv6RoutePath     = "/proc/net/ipv6_route"
	ipv4DefaultRoute  = "00000000"
	ipv6DefaultRoute  = "00000000000000000000000000000000"
	ipv6DefaultPrefix = "00"
	routeFlagUp       = 0x1
	hexadecimalBase   = 16
	counterBits       = 64

	ipv4RouteInterfaceField     = 0
	ipv4RouteDestinationField   = 1
	ipv4RouteFlagsField         = 3
	ipv4RouteMinimumFields      = 4
	ipv6RouteDestinationField   = 0
	ipv6RoutePrefixLengthField  = 1
	ipv6RouteMinimumFields      = 10
	loopbackInterfaceName       = "lo"
	networkInterfaceListDivider = ", "
)

type networkCounters struct {
	bytesIn  uint64
	bytesOut uint64
	packets  uint64
	drops    uint64
}

func resolveNetworkInterfaces() (map[string]struct{}, error) {
	ipv4Routes, ipv4Err := os.ReadFile(ipv4RoutePath)
	ipv6Routes, ipv6Err := os.ReadFile(ipv6RoutePath)
	if ipv4Err != nil && ipv6Err != nil {
		return nil, errors.Join(
			fmt.Errorf("read %s: %w", ipv4RoutePath, ipv4Err),
			fmt.Errorf("read %s: %w", ipv6RoutePath, ipv6Err),
		)
	}
	names := defaultRouteInterfaces(ipv4Routes, ipv6Routes)
	if len(names) == 0 {
		return nil, errNoDefaultRouteInterface
	}
	result := make(map[string]struct{}, len(names))
	for _, name := range names {
		result[name] = struct{}{}
	}
	return result, nil
}

func defaultRouteInterfaces(ipv4Routes, ipv6Routes []byte) []string {
	result := make(map[string]struct{})
	ipv4Scanner := bufio.NewScanner(strings.NewReader(string(ipv4Routes)))
	for ipv4Scanner.Scan() {
		if name, found := ipv4DefaultRouteInterface(strings.Fields(ipv4Scanner.Text())); found {
			result[name] = struct{}{}
		}
	}
	ipv6Scanner := bufio.NewScanner(strings.NewReader(string(ipv6Routes)))
	for ipv6Scanner.Scan() {
		if name, found := ipv6DefaultRouteInterface(strings.Fields(ipv6Scanner.Text())); found {
			result[name] = struct{}{}
		}
	}
	names := make([]string, 0, len(result))
	for name := range result {
		names = append(names, name)
	}
	sort.Strings(names)
	return names
}

func ipv4DefaultRouteInterface(fields []string) (string, bool) {
	if len(fields) < ipv4RouteMinimumFields || fields[ipv4RouteDestinationField] != ipv4DefaultRoute {
		return "", false
	}
	flags, err := strconv.ParseUint(fields[ipv4RouteFlagsField], hexadecimalBase, counterBits)
	name := fields[ipv4RouteInterfaceField]
	return name, err == nil && flags&routeFlagUp != 0 && name != loopbackInterfaceName
}

func ipv6DefaultRouteInterface(fields []string) (string, bool) {
	if len(fields) < ipv6RouteMinimumFields ||
		fields[ipv6RouteDestinationField] != ipv6DefaultRoute ||
		fields[ipv6RoutePrefixLengthField] != ipv6DefaultPrefix {
		return "", false
	}
	name := fields[len(fields)-1]
	return name, name != loopbackInterfaceName
}

func readNetwork(proc procfs.FS, interfaces map[string]struct{}) (networkCounters, error) {
	devices, err := proc.NetDev()
	if err != nil {
		return networkCounters{}, fmt.Errorf("read network device counters: %w", err)
	}
	var total networkCounters
	var missing []string
	for interfaceName := range interfaces {
		device, present := devices[interfaceName]
		if !present {
			missing = append(missing, interfaceName)
			continue
		}
		counters, err := deviceCounters(device)
		if err == nil {
			total, err = total.add(counters)
		}
		if err != nil {
			return networkCounters{}, fmt.Errorf("sum network interface %s counters: %w", interfaceName, err)
		}
	}
	if len(missing) > 0 {
		sort.Strings(missing)
		return networkCounters{}, fmt.Errorf(
			"network interfaces not found: %s",
			strings.Join(missing, networkInterfaceListDivider),
		)
	}
	return total, nil
}

func deviceCounters(device procfs.NetDevLine) (networkCounters, error) {
	packets, err := addCounter(device.RxPackets, device.TxPackets)
	if err != nil {
		return networkCounters{}, fmt.Errorf("sum packets: %w", err)
	}
	drops, err := addCounter(device.RxDropped, device.TxDropped)
	if err != nil {
		return networkCounters{}, fmt.Errorf("sum drops: %w", err)
	}
	return networkCounters{
		bytesIn:  device.RxBytes,
		bytesOut: device.TxBytes,
		packets:  packets,
		drops:    drops,
	}, nil
}

func (counters networkCounters) add(other networkCounters) (networkCounters, error) {
	bytesIn, bytesInErr := addCounter(counters.bytesIn, other.bytesIn)
	bytesOut, bytesOutErr := addCounter(counters.bytesOut, other.bytesOut)
	packets, packetsErr := addCounter(counters.packets, other.packets)
	drops, dropsErr := addCounter(counters.drops, other.drops)
	if err := errors.Join(bytesInErr, bytesOutErr, packetsErr, dropsErr); err != nil {
		return networkCounters{}, err
	}
	return networkCounters{
		bytesIn:  bytesIn,
		bytesOut: bytesOut,
		packets:  packets,
		drops:    drops,
	}, nil
}

func addCounter(total, value uint64) (uint64, error) {
	if value > math.MaxUint64-total {
		return 0, errors.New("network counter overflow")
	}
	return total + value, nil
}

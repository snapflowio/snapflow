// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sockets

import (
	"fmt"
	"net"

	"github.com/prometheus/procfs"
	"golang.org/x/sys/unix"
)

type kernelStats struct {
	receiveQueueBytes uint64
	drops             uint64
}

func socketInode(socket *net.UDPConn) (uint64, error) {
	raw, err := socket.SyscallConn()
	if err != nil {
		return 0, fmt.Errorf("access UDP socket: %w", err)
	}
	var stat unix.Stat_t
	var statErr error
	if err := raw.Control(func(fileDescriptor uintptr) {
		statErr = unix.Fstat(int(fileDescriptor), &stat)
	}); err != nil {
		return 0, fmt.Errorf("inspect UDP socket inode: %w", err)
	}
	if statErr != nil {
		return 0, fmt.Errorf("inspect UDP socket inode: %w", statErr)
	}
	return stat.Ino, nil
}

func readKernelStats(
	inodes map[uint64]struct{},
) (map[uint64]kernelStats, error) {
	proc, err := procfs.NewDefaultFS()
	if err != nil {
		return nil, fmt.Errorf("open procfs: %w", err)
	}
	ipv4, err := proc.NetUDP()
	if err != nil {
		return nil, fmt.Errorf("read UDP socket table: %w", err)
	}
	ipv6, err := proc.NetUDP6()
	if err != nil {
		return nil, fmt.Errorf("read UDP6 socket table: %w", err)
	}
	result := make(map[uint64]kernelStats, len(inodes))
	for _, table := range [...]procfs.NetUDP{ipv4, ipv6} {
		for _, line := range table {
			if _, wanted := inodes[line.Inode]; !wanted {
				continue
			}
			stats := kernelStats{receiveQueueBytes: line.RxQueue}
			if line.Drops != nil {
				stats.drops = *line.Drops
			}
			result[line.Inode] = stats
		}
	}
	return result, nil
}

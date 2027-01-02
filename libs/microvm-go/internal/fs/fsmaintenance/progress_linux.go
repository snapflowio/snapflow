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

//go:build linux

package fsmaintenance

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/internal/fs/blockdevice"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"golang.org/x/sys/unix"
)

const (
	progressSampleInterval = time.Second
	sysBlockDirectory      = "/sys/block"
	blockStatFile          = "stat"
	readsCompletedField    = 0
	writesCompletedField   = 4
	counterBase            = 10
	counterBits            = 64
	processCountersPath    = "/proc/%s/io"
	anyProcess             = "[0-9]*"
	processCountersFormat  = "rchar: %d\nwchar: %d\n"
)

func reportProgress(ctx context.Context, platform guestconfig.Platform, writer io.Writer, flush func() error) error {
	last, err := deviceActivity(platform)
	if err != nil {
		return err
	}
	ticker := time.NewTicker(progressSampleInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
		current, err := deviceActivity(platform)
		if err != nil {
			return err
		}
		if current == last {
			continue
		}
		last = current
		if _, err := io.WriteString(writer, progressMarker); err != nil {
			return fmt.Errorf("report filesystem maintenance progress: %w", err)
		}
		if err := flush(); err != nil {
			return fmt.Errorf("flush filesystem maintenance progress: %w", err)
		}
	}
}

func deviceActivity(platform guestconfig.Platform) (uint64, error) {
	if platform.HostProvided {
		return processActivity()
	}
	var completed uint64
	for _, serial := range []string{TargetSerial, ScratchSerial} {
		device, found, err := blockdevice.Lookup(serial)
		if err != nil {
			return 0, err
		}
		if !found {
			continue
		}
		operations, err := completedOperations(device)
		if err != nil {
			return 0, err
		}
		completed += operations
	}
	return completed, nil
}

func processActivity() (uint64, error) {
	counters, err := filepath.Glob(fmt.Sprintf(processCountersPath, anyProcess))
	if err != nil {
		return 0, fmt.Errorf("list the process I/O counters: %w", err)
	}
	own := fmt.Sprintf(processCountersPath, strconv.Itoa(os.Getpid()))
	var transferred uint64
	for _, counter := range counters {
		if counter == own {
			continue
		}
		content, err := os.ReadFile(counter)
		if errors.Is(err, os.ErrNotExist) || errors.Is(err, unix.ESRCH) {
			continue
		}
		if err != nil {
			return 0, fmt.Errorf("read %s: %w", counter, err)
		}
		var read, written uint64
		if _, err := fmt.Sscanf(string(content), processCountersFormat, &read, &written); err != nil {
			return 0, fmt.Errorf("parse %s: %w", counter, err)
		}
		transferred += read + written
	}
	return transferred, nil
}

func completedOperations(device string) (uint64, error) {
	content, err := os.ReadFile(filepath.Join(sysBlockDirectory, filepath.Base(device), blockStatFile))
	if errors.Is(err, os.ErrNotExist) {
		return 0, nil
	}
	if err != nil {
		return 0, fmt.Errorf("read the %s I/O counters: %w", device, err)
	}
	fields := strings.Fields(string(content))
	if len(fields) <= writesCompletedField {
		return 0, fmt.Errorf("the %s I/O counters are malformed", device)
	}
	var completed uint64
	for _, field := range []int{readsCompletedField, writesCompletedField} {
		value, err := strconv.ParseUint(fields[field], counterBase, counterBits)
		if err != nil {
			return 0, fmt.Errorf("parse the %s I/O counters: %w", device, err)
		}
		completed += value
	}
	return completed, nil
}

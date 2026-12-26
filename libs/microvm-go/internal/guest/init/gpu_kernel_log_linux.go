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

package guestinit

import (
	"errors"
	"fmt"
	"io"
	"os"
	"regexp"
	"strings"

	"golang.org/x/sys/unix"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
)

const (
	kernelLogPath        = "/dev/kmsg"
	kernelLogRecordBytes = 8 << 10
	kernelLogSeparator   = ";"
	driverMessagePrefix  = "NVRM:"
	startFailureMessage  = "RmInitAdapter failed"
)

var fatalDriverMessage = regexp.MustCompile(`NVRM: Xid \([^)]*\): (?:(?:79|119|120),|154,.*(?:Reset|Reboot) Required)`)

type gpuKernelLog struct {
	file *os.File
}

func openKernelLog() (*gpuKernelLog, error) {
	descriptor, err := unix.Open(kernelLogPath, unix.O_RDONLY|unix.O_NONBLOCK|unix.O_CLOEXEC, 0)
	if err != nil {
		return nil, fmt.Errorf("open the kernel log: %w", err)
	}
	return &gpuKernelLog{file: os.NewFile(uintptr(descriptor), kernelLogPath)}, nil
}

func (l *gpuKernelLog) Close() error {
	return l.file.Close()
}

func (l *gpuKernelLog) explain(cause error) error {
	connection, err := l.file.SyscallConn()
	if err != nil {
		return errors.Join(cause, err)
	}
	message := ""
	if err := connection.Read(func(descriptor uintptr) bool {
		message = lastDriverMessage(int(descriptor))
		return true
	}); err != nil {
		return errors.Join(cause, err)
	}
	if message == "" {
		return cause
	}
	return fmt.Errorf("%w (%s)", cause, message)
}

func lastDriverMessage(descriptor int) string {
	record := make([]byte, kernelLogRecordBytes)
	message := ""
	for !strings.Contains(message, startFailureMessage) {
		read, err := unix.Read(descriptor, record)
		if errors.Is(err, unix.EPIPE) {
			continue
		}
		if err != nil || read == 0 {
			break
		}
		if line := kernelMessage(record[:read]); strings.Contains(line, driverMessagePrefix) {
			message = line
		}
	}
	return message
}

func (l *gpuKernelLog) watch(failures chan<- error) {
	record := make([]byte, kernelLogRecordBytes)
	for {
		read, err := l.file.Read(record)
		if errors.Is(err, unix.EPIPE) {
			continue
		}
		if err != nil {
			if !errors.Is(err, io.EOF) {
				logging.Log("the GPU driver messages can no longer be read: %v", err)
			}
			return
		}
		if message := kernelMessage(record[:read]); fatalDriverMessage.MatchString(message) {
			failures <- guest.NewFailure(guest.FailureGPU, "the GPU stopped working: "+message, nil)
			return
		}
	}
}

func kernelMessage(record []byte) string {
	_, message, _ := strings.Cut(string(record), kernelLogSeparator)
	message, _, _ = strings.Cut(message, "\n")
	return message
}

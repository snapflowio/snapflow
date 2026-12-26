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

//go:build windows

package hcs

import (
	"encoding/json"
	"fmt"
	"sync"
	"sync/atomic"

	"golang.org/x/sys/windows"
)

const (
	eventSystemExited      = 0x00000001
	eventServiceDisconnect = 0x02000000
)

type ExitType string

const (
	ExitGraceful          ExitType = "GracefulExit"
	ExitForced            ExitType = "ForcedExit"
	ExitUnexpected        ExitType = "UnexpectedExit"
	ExitUnknown           ExitType = "Unknown"
	ExitServiceDisconnect ExitType = "ServiceDisconnect"
)

type ExitStatus struct {
	Type   ExitType
	Status windows.Errno
	Detail string
}

func (s ExitStatus) String() string {
	if s.Status == 0 {
		return string(s.Type)
	}
	return fmt.Sprintf("%s: %s", s.Type, s.Status.Error())
}

type systemEvent struct {
	kind uint32
	data *uint16
	_    uintptr
}

type exitSubscription struct {
	key    uintptr
	once   sync.Once
	exited chan struct{}
	status ExitStatus
}

//nolint:gochecknoglobals // Windows callbacks are never released and receive an integer context, so the process registers one callback and one table from context to virtual machine
var (
	exitSubscriptions sync.Map
	nextExitKey       atomic.Uintptr
	systemCallback    = sync.OnceValue(registerSystemCallback)
)

func registerSystemCallback() uintptr {
	return windows.NewCallback(receiveSystemEvent)
}

func newExitSubscription() *exitSubscription {
	subscription := &exitSubscription{key: nextExitKey.Add(1), exited: make(chan struct{})}
	exitSubscriptions.Store(subscription.key, subscription)
	return subscription
}

func (s *exitSubscription) cancel() {
	exitSubscriptions.Delete(s.key)
}

func (s *exitSubscription) publish(status ExitStatus) {
	s.once.Do(func() {
		s.status = status
		close(s.exited)
	})
}

func receiveSystemEvent(event *systemEvent, key uintptr) uintptr {
	value, _ := exitSubscriptions.Load(key)
	subscription, found := value.(*exitSubscription)
	if !found {
		return 0
	}
	switch event.kind {
	case eventSystemExited:
		subscription.publish(parseExitStatus(event.data))
	case eventServiceDisconnect:
		subscription.publish(ExitStatus{Type: ExitServiceDisconnect})
	}
	return 0
}

func parseExitStatus(data *uint16) ExitStatus {
	if data == nil {
		return ExitStatus{Type: ExitUnknown}
	}
	document := windows.UTF16PtrToString(data)
	var event struct {
		Status   int32
		ExitType ExitType
	}
	if err := json.Unmarshal([]byte(document), &event); err != nil || event.ExitType == "" {
		return ExitStatus{Type: ExitUnknown, Detail: document}
	}
	return ExitStatus{Type: event.ExitType, Status: windows.Errno(uint32(event.Status)), Detail: document}
}

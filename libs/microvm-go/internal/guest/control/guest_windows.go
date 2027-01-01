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

package guestcontrol

import (
	"errors"
	"os"
	"time"
)

type platformSystem struct{}

type unsupportedQuiescer struct{}

var (
	_ guestSystem        = platformSystem{}
	_ filesystemQuiescer = unsupportedQuiescer{}
)

func (unsupportedQuiescer) Freeze() error { return errors.ErrUnsupported }

func (unsupportedQuiescer) Thaw() error { return errors.ErrUnsupported }

func (platformSystem) podOverlayQuiescer() (filesystemQuiescer, error) {
	return unsupportedQuiescer{}, nil
}

func (platformSystem) volumeQuiescer(string) (filesystemQuiescer, error) {
	return unsupportedQuiescer{}, nil
}

func (platformSystem) reseedRandom([]byte) error { return errors.ErrUnsupported }

func (platformSystem) syncClock(time.Time) error { return errors.ErrUnsupported }

func (platformSystem) applyIdentity(string, string) error { return errors.ErrUnsupported }

func (platformSystem) writeIdentityFiles(*os.Root, string, string, string) error {
	return errors.ErrUnsupported
}

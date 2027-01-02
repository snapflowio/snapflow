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

package main

import (
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init"
	"github.com/snapflowio/microvm-go/internal/guest/init/launcher"
	"github.com/snapflowio/microvm-go/internal/guest/init/report"
)

func init() { //nolint:gochecknoinits // container setup must stay on the main thread, which the runtime guarantees only during initialization
	launcher.Reexec()
}

func main() {
	platform, err := guestconfig.DetectPlatform()
	if err == nil {
		err = guestinit.Run(platform)
	}
	if err != nil {
		report.ReportFailure(platform, err)
		guestinit.Poweroff(platform)
	}
}

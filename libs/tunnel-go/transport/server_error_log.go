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

package transport

import (
	"log"
	"log/slog"
	"strings"
)

type serverErrorWriter struct{}

func newServerErrorLog() *log.Logger {
	return log.New(serverErrorWriter{}, "", 0)
}

func (serverErrorWriter) Write(line []byte) (int, error) {
	slog.Debug("HTTP/2 tunnel server error", "error", strings.TrimSpace(string(line)))
	return len(line), nil
}

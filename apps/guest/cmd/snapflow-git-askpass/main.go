// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package main

import (
	"fmt"
	"os"
	"strings"

	"github.com/snapflowio/guest/internal/gitrepo/askpass"
)

func main() {
	answer := os.Getenv(askpass.Variable(strings.Join(os.Args[1:], " ")))
	if _, err := fmt.Fprintln(os.Stdout, answer); err != nil {
		os.Exit(1)
	}
}

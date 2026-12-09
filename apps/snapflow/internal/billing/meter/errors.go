// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package meter

import "errors"

var (
	ErrUnreportableReading = errors.New("usage reading cannot be reported")
	errReadingUndelivered  = errors.New("a usage reading was not delivered")
)

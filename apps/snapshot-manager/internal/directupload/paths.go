// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package directupload

import "path"

const (
	stagingRoot      = "/direct-uploads"
	stagingStateFile = "state"
	stagingDataFile  = "data"
	sealedDataFile   = "sealed"
)

func statePath(id string) string {
	return path.Join(stagingRoot, id, stagingStateFile)
}

func stagedDataPath(id string) string {
	return path.Join(stagingRoot, id, stagingDataFile)
}

func sealedDataPath(id string) string {
	return path.Join(stagingRoot, id, sealedDataFile)
}

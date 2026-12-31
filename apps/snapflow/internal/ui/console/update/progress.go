// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package update

import "github.com/snapflowio/snapflow/internal/agent/localapi/contract"

type Step int

const (
	StepRelease Step = iota + 1
	StepGuest
	StepJobs
	StepRestart
	StepReady
	StepRestore
)

type Progress interface {
	StepStarted(step Step)
	Downloaded(download contract.GuestDownload)
}

type releaseDownload struct {
	downloaded int64
	total      int64
	progress   Progress
}

func (release *releaseDownload) Write(content []byte) (int, error) {
	release.downloaded += int64(len(content))
	release.progress.Downloaded(contract.GuestDownload{
		Number: 1, Count: 1, DownloadedBytes: release.downloaded, TotalBytes: release.total,
	})
	return len(content), nil
}

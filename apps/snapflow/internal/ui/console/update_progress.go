// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package console

import (
	"errors"
	"fmt"
	"io"
	"sync"
	"time"

	"github.com/schollz/progressbar/v3"
	"github.com/snapflowio/snapflow/internal/agent/localapi/contract"
	"github.com/snapflowio/snapflow/internal/ui/cli"
	"github.com/snapflowio/snapflow/internal/ui/console/update"
	"github.com/snapflowio/snapflow/internal/ui/console/view"
)

const (
	progressRefresh = 100 * time.Millisecond
	spinnerStyle    = 9
	unknownLength   = -1
	barWidth        = 24
)

type updateProgress struct {
	out  io.Writer
	err  io.Writer
	live bool
	bar  *progressbar.ProgressBar
	spin *spinner
	file int
}

func newUpdateProgress(console *cli.Console, asJSON bool) *updateProgress {
	if asJSON {
		return &updateProgress{out: console.Err, err: console.Err}
	}
	return &updateProgress{out: console.Out, err: console.Err, live: console.CanRedraw()}
}

func (progress *updateProgress) StepStarted(step update.Step) {
	progress.stop()
	fmt.Fprintln(progress.out, view.UpdateStepStarted(step))
	progress.wait()
}

func (progress *updateProgress) wait() {
	progress.file = 0
	progress.show(unknownLength, progressbar.OptionSetDescription(view.Waiting()))
	if progress.bar != nil {
		progress.spin = startSpinner(progress.bar)
	}
}

func (progress *updateProgress) Downloaded(download contract.GuestDownload) {
	if !progress.live || download.TotalBytes == 0 {
		return
	}
	if progress.file != download.Number {
		progress.stop()
		progress.file = download.Number
		progress.show(download.TotalBytes, progressbar.OptionShowBytes(true), progressbar.OptionShowCount(),
			progressbar.OptionSetDescription(view.DownloadedFile(download.Number, download.Count)))
	}
	progress.keep(progress.bar.Set64(download.DownloadedBytes))
	if download.DownloadedBytes == download.TotalBytes {
		progress.stop()
		progress.wait()
	}
}

func (progress *updateProgress) Write(message []byte) (int, error) {
	interrupted := progress.bar != nil
	progress.stop()
	written, err := progress.err.Write(message)
	if interrupted {
		progress.wait()
	}
	return written, err
}

func (progress *updateProgress) show(length int64, options ...progressbar.Option) {
	if !progress.live {
		return
	}
	progress.bar = progressbar.NewOptions64(length, append([]progressbar.Option{
		progressbar.OptionSetWriter(progress.out),
		progressbar.OptionUseANSICodes(true),
		progressbar.OptionSetWidth(barWidth),
		progressbar.OptionSetTheme(progressbar.ThemeASCII),
		progressbar.OptionSpinnerType(spinnerStyle),
		progressbar.OptionSetSpinnerChangeInterval(0),
		progressbar.OptionSetElapsedTime(true),
		progressbar.OptionThrottle(progressRefresh),
		progressbar.OptionClearOnFinish(),
	}, options...)...)
	progress.keep(progress.bar.RenderBlank())
}

func (progress *updateProgress) stop() {
	if progress.bar == nil {
		return
	}
	if progress.spin != nil {
		progress.keep(progress.spin.stop())
		progress.spin = nil
	}
	progress.keep(progress.bar.Clear())
	progress.bar = nil
}

type spinner struct {
	stopped chan struct{}
	turns   sync.WaitGroup
	err     error
}

func startSpinner(bar *progressbar.ProgressBar) *spinner {
	spin := &spinner{stopped: make(chan struct{})}
	spin.turns.Go(func() { spin.err = spin.turn(bar) })
	return spin
}

func (spin *spinner) turn(bar *progressbar.ProgressBar) error {
	ticker := time.NewTicker(progressRefresh)
	defer ticker.Stop()
	for {
		select {
		case <-spin.stopped:
			return nil
		case <-ticker.C:
		}
		if err := bar.RenderBlank(); err != nil {
			return err
		}
	}
}

func (spin *spinner) stop() error {
	close(spin.stopped)
	spin.turns.Wait()
	return spin.err
}

func (progress *updateProgress) keep(drawErrors ...error) {
	if errors.Join(drawErrors...) != nil {
		progress.live = false
	}
}

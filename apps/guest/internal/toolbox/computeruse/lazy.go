// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package computeruse

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/snapflowio/computer-use/plugin"
	"github.com/snapflowio/guest/internal/toolbox/computeruse/manager"
	"github.com/snapflowio/tunnel-go/reconnect"
)

type Loader func() (*manager.Plugin, error)

type LazyComputerUse struct {
	mu             sync.RWMutex
	loaded         *manager.Plugin
	load           Loader
	availability   Availability
	unavailableErr error
	settled        chan struct{}
	pending        bool
	reloads        sync.WaitGroup
	stopped        bool
	retry          reconnect.Backoff
	nextAttempt    time.Time
}

func NewLazyComputerUse() *LazyComputerUse {
	return &LazyComputerUse{
		availability:   AvailabilityLoading,
		unavailableErr: errNotLoaded,
		settled:        make(chan struct{}),
		pending:        true,
		retry:          reconnect.DefaultBackoff(),
	}
}

func (l *LazyComputerUse) Load(load Loader) {
	l.mu.Lock()
	l.load = load
	l.mu.Unlock()
	l.install(load())
}

func (l *LazyComputerUse) MarkUnavailable() {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.setLocked(nil, AvailabilityUnavailable, ErrUnavailable)
	l.settleLocked()
}

func (l *LazyComputerUse) Shutdown() *manager.Plugin {
	l.mu.Lock()
	l.stopped = true
	loaded := l.loaded
	l.setLocked(nil, AvailabilityLoading, errStopping)
	l.settleLocked()
	l.mu.Unlock()
	l.reloads.Wait()
	return loaded
}

func (l *LazyComputerUse) install(loaded *manager.Plugin, loadErr error) {
	l.mu.Lock()
	if l.stopped {
		l.mu.Unlock()
		if loaded != nil {
			loaded.Close()
		}
		return
	}
	defer l.mu.Unlock()
	defer l.settleLocked()
	if loadErr != nil {
		l.nextAttempt = time.Now().Add(l.retry.Next())
		l.setLocked(nil, AvailabilityFailed, fmt.Errorf("%w: %w", errLoadFailed, loadErr))
		return
	}
	l.retry.Reset()
	l.setLocked(loaded, AvailabilityReady, nil)
}

func (l *LazyComputerUse) setLocked(loaded *manager.Plugin, availability Availability, unavailableErr error) {
	l.loaded = loaded
	l.availability = availability
	l.unavailableErr = unavailableErr
}

func (l *LazyComputerUse) beginLoadLocked() {
	if l.pending {
		return
	}
	l.settled = make(chan struct{})
	l.pending = true
}

func (l *LazyComputerUse) settleLocked() {
	if !l.pending {
		return
	}
	close(l.settled)
	l.pending = false
}

type snapshot struct {
	loaded         *manager.Plugin
	availability   Availability
	unavailableErr error
}

func (l *LazyComputerUse) current() snapshot {
	l.mu.RLock()
	current := snapshot{loaded: l.loaded, availability: l.availability, unavailableErr: l.unavailableErr}
	retryDue := l.retryDueLocked()
	l.mu.RUnlock()
	if current.loaded != nil && current.loaded.Exited() {
		l.reload(current.loaded)
		return snapshot{availability: AvailabilityLoading, unavailableErr: errPluginExited}
	}
	if retryDue && l.reload(nil) {
		return snapshot{availability: AvailabilityLoading, unavailableErr: errRetryingLoad}
	}
	return current
}

func (l *LazyComputerUse) retryDueLocked() bool {
	return l.availability == AvailabilityFailed && l.load != nil && !time.Now().Before(l.nextAttempt)
}

func (l *LazyComputerUse) reload(previous *manager.Plugin) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.stopped || l.loaded != previous {
		return false
	}
	if previous == nil {
		if !l.retryDueLocked() {
			return false
		}
		l.setLocked(nil, AvailabilityLoading, errRetryingLoad)
	} else {
		l.setLocked(nil, AvailabilityLoading, errPluginExited)
	}
	l.beginLoadLocked()
	load := l.load
	l.reloads.Go(func() {
		if previous != nil {
			previous.Close()
		}
		l.install(load())
	})
	return true
}

func (l *LazyComputerUse) refresh() {
	l.current()
}

func (l *LazyComputerUse) state() (Availability, error) {
	current := l.current()
	return current.availability, current.unavailableErr
}

func (l *LazyComputerUse) waitSettled(ctx context.Context) {
	l.mu.RLock()
	settled := l.settled
	l.mu.RUnlock()
	select {
	case <-settled:
	case <-ctx.Done():
	}
}

func (l *LazyComputerUse) Current() (plugin.ComputerUse, error) {
	current := l.current()
	if current.loaded == nil {
		return nil, current.unavailableErr
	}
	return current.loaded.ComputerUse, nil
}

func (l *LazyComputerUse) GetStatus() (*plugin.ComputerUseStatusResponse, error) {
	current := l.current()
	if current.loaded == nil {
		return &plugin.ComputerUseStatusResponse{Status: string(current.availability)}, nil
	}
	return current.loaded.ComputerUse.GetStatus()
}

func Call[Response any](l *LazyComputerUse, operation func(plugin.ComputerUse) (*Response, error)) func() (*Response, error) {
	return func() (*Response, error) {
		impl, err := l.Current()
		if err != nil {
			return nil, err
		}
		return operation(impl)
	}
}

func CallWith[Request, Response any](l *LazyComputerUse, operation func(plugin.ComputerUse, *Request) (*Response, error)) func(*Request) (*Response, error) {
	return func(request *Request) (*Response, error) {
		impl, err := l.Current()
		if err != nil {
			return nil, err
		}
		return operation(impl, request)
	}
}

func RunWith[Request any](l *LazyComputerUse, operation func(plugin.ComputerUse, *Request) error) func(*Request) error {
	return func(request *Request) error {
		impl, err := l.Current()
		if err != nil {
			return err
		}
		return operation(impl, request)
	}
}

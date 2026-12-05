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

	"github.com/snapflowio/computer-use/plugin"
	"github.com/snapflowio/guest/internal/toolbox/computeruse/manager"
)

type Loader func() (*manager.Plugin, error)

type LazyComputerUse struct {
	mu             sync.RWMutex
	loaded         *manager.Plugin
	load           Loader
	availability   Availability
	unavailableErr error
	settled        chan struct{}
	settleOnce     sync.Once
	reloads        sync.WaitGroup
	stopped        bool
}

func NewLazyComputerUse() *LazyComputerUse {
	return &LazyComputerUse{
		availability:   AvailabilityLoading,
		unavailableErr: errNotLoaded,
		settled:        make(chan struct{}),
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
}

func (l *LazyComputerUse) Shutdown() *manager.Plugin {
	l.mu.Lock()
	l.stopped = true
	loaded := l.loaded
	l.setLocked(nil, AvailabilityLoading, errStopping)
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
	if loadErr != nil {
		l.setLocked(nil, AvailabilityFailed, fmt.Errorf("%w: %w", errLoadFailed, loadErr))
		return
	}
	l.setLocked(loaded, AvailabilityReady, nil)
}

func (l *LazyComputerUse) setLocked(loaded *manager.Plugin, availability Availability, unavailableErr error) {
	l.loaded = loaded
	l.availability = availability
	l.unavailableErr = unavailableErr
	l.settleOnce.Do(func() { close(l.settled) })
}

type snapshot struct {
	loaded         *manager.Plugin
	availability   Availability
	unavailableErr error
}

func (l *LazyComputerUse) current() snapshot {
	l.mu.RLock()
	current := snapshot{loaded: l.loaded, availability: l.availability, unavailableErr: l.unavailableErr}
	l.mu.RUnlock()
	if current.loaded == nil || !current.loaded.Exited() {
		return current
	}
	l.reload(current.loaded)
	return snapshot{availability: AvailabilityLoading, unavailableErr: errPluginExited}
}

func (l *LazyComputerUse) reload(exited *manager.Plugin) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.stopped || l.loaded != exited {
		return
	}
	l.setLocked(nil, AvailabilityLoading, errPluginExited)
	load := l.load
	l.reloads.Go(func() {
		exited.Close()
		l.install(load())
	})
}

func (l *LazyComputerUse) state() (Availability, error) {
	current := l.current()
	return current.availability, current.unavailableErr
}

func (l *LazyComputerUse) waitSettled(ctx context.Context) {
	select {
	case <-l.settled:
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

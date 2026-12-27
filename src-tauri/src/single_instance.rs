use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use windows_sys::Win32::Foundation::{
    CloseHandle, GetLastError, ERROR_ALREADY_EXISTS, HANDLE,
};
use windows_sys::Win32::System::Threading::{
    CreateEventW, CreateMutexW, OpenEventW, SetEvent, WaitForSingleObject, EVENT_MODIFY_STATE,
    INFINITE,
};

const MUTEX_NAME: &str = "Local\\GameHub_SingleInstance_Mutex_v1";
const WAKE_EVENT_NAME: &str = "Local\\GameHub_ShowWindow_Event_v1";

fn to_wide(s: &str) -> Vec<u16> {
    OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
}

pub struct SingleInstanceGuard {
    mutex: usize,
    wake_event: usize,
}

impl SingleInstanceGuard {
    /// Tries to acquire the single-instance lock.
    /// - Returns `Some(guard)` if this is the primary instance.
    /// - If another instance is already running, signals it to restore/focus its window and returns `None`.
    pub fn acquire_or_signal_existing() -> Option<Self> {
        let mutex_wide = to_wide(MUTEX_NAME);
        let event_wide = to_wide(WAKE_EVENT_NAME);

        unsafe {
            let mutex = CreateMutexW(std::ptr::null(), 0, mutex_wide.as_ptr());
            if mutex.is_null() {
                // Fail-open so app still launches if Win32 unexpectedly fails
                return Some(Self {
                    mutex: 0,
                    wake_event: 0,
                });
            }

            if GetLastError() == ERROR_ALREADY_EXISTS {
                // Another GameHub instance is already running (visible or in System Tray):
                // signal it to show & focus its main window, then exit cleanly.
                let existing_ev = OpenEventW(EVENT_MODIFY_STATE, 0, event_wide.as_ptr());
                if !existing_ev.is_null() {
                    SetEvent(existing_ev);
                    CloseHandle(existing_ev);
                }
                CloseHandle(mutex);
                return None;
            }

            // Primary instance: create auto-reset wake event
            let wake_event = CreateEventW(std::ptr::null(), 0, 0, event_wide.as_ptr());
            Some(Self {
                mutex: mutex as usize,
                wake_event: wake_event as usize,
            })
        }
    }

    /// Spawns a zero-CPU background listener that invokes `on_wake()` whenever a second launch
    /// tries to open GameHub.
    pub fn spawn_wake_listener<F>(&self, mut on_wake: F)
    where
        F: FnMut() + Send + 'static,
    {
        let ev_raw = self.wake_event;
        if ev_raw == 0 {
            return;
        }
        std::thread::spawn(move || {
            let handle = ev_raw as HANDLE;
            loop {
                let res = unsafe { WaitForSingleObject(handle, INFINITE) };
                if res == 0 {
                    on_wake();
                } else {
                    break;
                }
            }
        });
    }
}

impl Drop for SingleInstanceGuard {
    fn drop(&mut self) {
        unsafe {
            if self.wake_event != 0 {
                CloseHandle(self.wake_event as HANDLE);
            }
            if self.mutex != 0 {
                CloseHandle(self.mutex as HANDLE);
            }
        }
    }
}

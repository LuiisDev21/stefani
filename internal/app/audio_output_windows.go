//go:build windows && !server

package app

import (
	"os"
	"runtime"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	audioCOM          = windows.NewLazySystemDLL("ole32.dll")
	audioCoInit       = audioCOM.NewProc("CoInitializeEx")
	audioCoUninit     = audioCOM.NewProc("CoUninitialize")
	audioCoCreate     = audioCOM.NewProc("CoCreateInstance")
	audioVariantClear = audioCOM.NewProc("PropVariantClear")
)

func coreAudioOK(result uintptr) bool { return int32(result) >= 0 }

//go:uintptrescapes
func coreAudioCall(obj unsafe.Pointer, slot int, args ...uintptr) uintptr {
	table := *(**[32]uintptr)(obj)
	r, _, _ := syscall.SyscallN(table[slot], append([]uintptr{uintptr(obj)}, args...)...)
	return r
}

func coreAudioGUID(value string) windows.GUID {
	guid, _ := windows.GUIDFromString(value)
	return guid
}

func coreAudioInterface(obj unsafe.Pointer, slot int, guid string, activate bool) unsafe.Pointer {
	id := coreAudioGUID(guid)
	var result unsafe.Pointer
	if activate {
		coreAudioCall(obj, slot, uintptr(unsafe.Pointer(&id)), 23, 0, uintptr(unsafe.Pointer(&result)))
	} else {
		coreAudioCall(obj, slot, uintptr(unsafe.Pointer(&id)), uintptr(unsafe.Pointer(&result)))
	}
	runtime.KeepAlive(id)
	return result
}

func stefaniAudioPIDs() map[uint32]bool {
	result := map[uint32]bool{uint32(os.Getpid()): true}
	snap, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return result
	}
	defer windows.CloseHandle(snap)
	entry := windows.ProcessEntry32{Size: uint32(unsafe.Sizeof(windows.ProcessEntry32{}))}
	parents := make(map[uint32]uint32)
	for err := windows.Process32First(snap, &entry); err == nil; err = windows.Process32Next(snap, &entry) {
		parents[entry.ProcessID] = entry.ParentProcessID
	}
	for process := range parents {
		for p, depth := process, 0; p != 0 && depth < 20; p, depth = parents[p], depth+1 {
			if result[p] {
				result[process] = true
				break
			}
		}
	}
	return result
}

func readAudioOutput() (result AudioOutputDTO) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	init, _, _ := audioCoInit.Call(0, 0)
	if !coreAudioOK(init) && uint32(init) != 0x80010106 {
		return result
	}
	if coreAudioOK(init) {
		defer audioCoUninit.Call()
	}

	cls := coreAudioGUID("{BCDE0395-E52F-467C-8E3D-C4579291692E}")
	iid := coreAudioGUID("{A95664D2-9614-4F35-A746-DE8DB63617E6}")
	var enumerator, device unsafe.Pointer
	ret, _, _ := audioCoCreate.Call(uintptr(unsafe.Pointer(&cls)), 0, 23, uintptr(unsafe.Pointer(&iid)), uintptr(unsafe.Pointer(&enumerator)))
	if !coreAudioOK(ret) || enumerator == nil {
		return result
	}
	defer coreAudioCall(enumerator, 2)
	// eRender, eMultimedia: the system default for music.
	if !coreAudioOK(coreAudioCall(enumerator, 4, 0, 1, uintptr(unsafe.Pointer(&device)))) || device == nil {
		return result
	}
	defer coreAudioCall(device, 2)

	var props unsafe.Pointer
	if coreAudioOK(coreAudioCall(device, 4, 0, uintptr(unsafe.Pointer(&props)))) && props != nil {
		defer coreAudioCall(props, 2)
		key := struct {
			ID  windows.GUID
			PID uint32
		}{coreAudioGUID("{A45C254E-DF1C-4EFD-8020-67D146A850E0}"), 14}
		prop := struct {
			VT   uint16
			_    [3]uint16
			Data *uint16
			_    uintptr
		}{}
		if coreAudioOK(coreAudioCall(props, 5, uintptr(unsafe.Pointer(&key)), uintptr(unsafe.Pointer(&prop)))) {
			if prop.VT == 31 && prop.Data != nil {
				result.Device = windows.UTF16PtrToString(prop.Data)
			}
			audioVariantClear.Call(uintptr(unsafe.Pointer(&prop)))
		}
	}

	manager := coreAudioInterface(device, 3, "{77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F}", true)
	if manager == nil {
		return result
	}
	defer coreAudioCall(manager, 2)
	var sessions unsafe.Pointer
	if !coreAudioOK(coreAudioCall(manager, 5, uintptr(unsafe.Pointer(&sessions)))) || sessions == nil {
		return result
	}
	defer coreAudioCall(sessions, 2)
	var count int32
	if !coreAudioOK(coreAudioCall(sessions, 3, uintptr(unsafe.Pointer(&count)))) {
		return result
	}
	pids := stefaniAudioPIDs()
	for n := int32(0); n < count; n++ {
		func() {
			var session unsafe.Pointer
			if !coreAudioOK(coreAudioCall(sessions, 4, uintptr(n), uintptr(unsafe.Pointer(&session)))) || session == nil {
				return
			}
			defer coreAudioCall(session, 2)
			control := coreAudioInterface(session, 0, "{BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D}", false)
			if control == nil {
				return
			}
			defer coreAudioCall(control, 2)
			var pid, state uint32
			if !coreAudioOK(coreAudioCall(control, 14, uintptr(unsafe.Pointer(&pid)))) || !pids[pid] {
				return
			}
			if !coreAudioOK(coreAudioCall(session, 3, uintptr(unsafe.Pointer(&state)))) || state != 1 {
				return
			}
			volume := coreAudioInterface(session, 0, "{87CE5498-68D6-44E5-9215-6DA47EF883D8}", false)
			if volume == nil {
				return
			}
			defer coreAudioCall(volume, 2)
			var level float32
			var muted uint32
			if !coreAudioOK(coreAudioCall(volume, 4, uintptr(unsafe.Pointer(&level)))) ||
				!coreAudioOK(coreAudioCall(volume, 6, uintptr(unsafe.Pointer(&muted)))) {
				return
			}
			percent := int(100*level + .5)
			if !result.SessionKnown || (!result.SessionMuted && muted == 0 && percent > result.SessionVolume) || (result.SessionMuted && muted == 0) {
				result.SessionKnown, result.SessionVolume, result.SessionMuted = true, percent, muted != 0
			}
		}()
	}
	return result
}

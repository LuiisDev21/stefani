//go:build windows && !server

package main

import (
	"net/url"
	"strings"
	"sync"
	"syscall"
	"unsafe"

	"github.com/wailsapp/wails/v3/pkg/application"
	"golang.org/x/sys/windows"
)

var smtcLib = windows.NewLazySystemDLL("combase.dll")
var smtcCreateString = smtcLib.NewProc("WindowsCreateString")
var smtcDeleteString = smtcLib.NewProc("WindowsDeleteString")
var smtcFactory = smtcLib.NewProc("RoGetActivationFactory")

func mediaSucceeded(hr uintptr) bool { return int32(hr) >= 0 }

//go:uintptrescapes
func mediaCall(obj unsafe.Pointer, slot int, parameters ...uintptr) uintptr {
	table := *(**[40]uintptr)(obj)
	hr, _, _ := syscall.SyscallN(table[slot], append([]uintptr{uintptr(obj)}, parameters...)...)
	return hr
}

func withMediaString(value string, run func(uintptr)) {
	wide, err := windows.UTF16FromString(value)
	if err != nil {
		return
	}
	var text uintptr
	hr, _, _ := smtcCreateString.Call(uintptr(unsafe.Pointer(&wide[0])), uintptr(len(wide)-1), uintptr(unsafe.Pointer(&text)))
	if !mediaSucceeded(hr) {
		return
	}
	defer smtcDeleteString.Call(text)
	run(text)
}

func mediaFactory(class, guid string) (factory unsafe.Pointer) {
	iid, _ := windows.GUIDFromString(guid)
	withMediaString(class, func(text uintptr) {
		smtcFactory.Call(text, uintptr(unsafe.Pointer(&iid)), uintptr(unsafe.Pointer(&factory)))
	})
	return
}

func mediaCover(raw string) unsafe.Pointer {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.Host == "" {
		return nil
	}
	uriFactory := mediaFactory("Windows.Foundation.Uri", "{44A9796F-723E-4FDF-A218-033E75B0C084}")
	if uriFactory == nil {
		return nil
	}
	defer mediaCall(uriFactory, 2)
	var uri unsafe.Pointer
	withMediaString(raw, func(text uintptr) { mediaCall(uriFactory, 6, text, uintptr(unsafe.Pointer(&uri))) })
	if uri == nil {
		return nil
	}
	defer mediaCall(uri, 2)
	factory := mediaFactory("Windows.Storage.Streams.RandomAccessStreamReference", "{857309DC-3FBF-4E7D-986F-EF3B1A07A964}")
	if factory == nil {
		return nil
	}
	defer mediaCall(factory, 2)
	var stream unsafe.Pointer
	mediaCall(factory, 7, uintptr(uri), uintptr(unsafe.Pointer(&stream)))
	return stream
}

// IUnknown + ITypedEventHandler for the SDK's ButtonPressed delegate. A live
// registration owns the delegate until remove_ButtonPressed on shutdown.
var mediaHandlers sync.Map
var mediaHandlerVT = [...]uintptr{
	windows.NewCallback(func(this, iid, out unsafe.Pointer) uintptr {
		id := *(*windows.GUID)(iid)
		unknown, _ := windows.GUIDFromString("{00000000-0000-0000-C000-000000000046}")
		delegate, _ := windows.GUIDFromString("{0557E996-7B23-5BAE-AA81-EA0D671143A4}")
		if id != unknown && id != delegate {
			*(*unsafe.Pointer)(out) = nil
			return 0x80004002
		}
		*(*unsafe.Pointer)(out) = this
		return 0
	}),
	windows.NewCallback(func(uintptr) uintptr { return 2 }),
	windows.NewCallback(func(uintptr) uintptr { return 1 }),
	windows.NewCallback(func(this, _, args unsafe.Pointer) uintptr {
		host, ok := mediaHandlers.Load(this)
		if !ok {
			return 0
		}
		var button uint32
		if !mediaSucceeded(mediaCall(args, 6, uintptr(unsafe.Pointer(&button)))) {
			return 0
		}
		command := map[uint32]string{0: "play", 1: "pause", 6: "next", 7: "previous"}[button]
		if command != "" {
			go host.(*application.App).Event.Emit("media:native-command", command)
		}
		return 0
	}),
}

func installMediaIdentity(app *application.App, w *application.WebviewWindow) {
	var smtc, updater, delegate unsafe.Pointer
	var token uint64
	lastID := ""
	dispose := func() {
		if smtc == nil {
			return
		}
		mediaCall(smtc, 11, 0)
		mediaCall(smtc, 33, uintptr(token))
		mediaHandlers.Delete(delegate)
		mediaHandlerObjects.Delete(delegate)
		mediaCall(updater, 2)
		mediaCall(smtc, 2)
		updater, smtc = nil, nil
	}
	app.OnShutdown(dispose)

	app.Event.On("media:metadata", func(e *application.CustomEvent) {
		if e.Sender != w.Name() {
			return
		}
		fields, ok := e.Data.(map[string]any)
		if !ok {
			return
		}
		id, _ := fields["id"].(string)
		application.InvokeAsync(func() {
			if id == "" {
				if smtc != nil {
					mediaCall(smtc, 11, 0)
					mediaCall(updater, 16)
					lastID = ""
				}
				return
			}
			if smtc == nil {
				factory := mediaFactory("Windows.Media.SystemMediaTransportControls", "{DDB0472D-C911-4A1F-86D9-DC3D71A95F5A}")
				if factory == nil {
					return
				}
				defer mediaCall(factory, 2)
				iid, _ := windows.GUIDFromString("{99FA3FF4-1742-42A6-902E-087D41F965EC}")
				if !mediaSucceeded(mediaCall(factory, 6, uintptr(w.NativeWindow()), uintptr(unsafe.Pointer(&iid)), uintptr(unsafe.Pointer(&smtc)))) || smtc == nil {
					return
				}
				mediaCall(smtc, 8, uintptr(unsafe.Pointer(&updater)))
				if updater == nil {
					mediaCall(smtc, 2)
					smtc = nil
					return
				}
				// The vtable thunk is used for the life of this registration.
				object := new(uintptr)
				*object = uintptr(unsafe.Pointer(&mediaHandlerVT[0]))
				delegate = unsafe.Pointer(object)
				mediaHandlers.Store(delegate, app)
				mediaHandlerObjects.Store(delegate, object)
				if !mediaSucceeded(mediaCall(smtc, 32, uintptr(delegate), uintptr(unsafe.Pointer(&token)))) {
					dispose()
					return
				}
				for _, slot := range []int{13, 17, 25, 27} {
					mediaCall(smtc, slot, 1)
				}
				app.Event.Emit("media:native-ready", true)
			}
			if id != lastID {
				lastID = id
				mediaCall(updater, 16)
				mediaCall(updater, 7, 1) // MediaPlaybackType.Music
				var music unsafe.Pointer
				mediaCall(updater, 12, uintptr(unsafe.Pointer(&music)))
				if music != nil {
					for key, slot := range map[string]int{"title": 7, "artist": 11} {
						value, _ := fields[key].(string)
						withMediaString(strings.TrimSpace(value), func(text uintptr) { mediaCall(music, slot, text) })
					}
					mediaCall(music, 2)
				}
				art, _ := fields["art"].(string)
				if cover := mediaCover(art); cover != nil {
					mediaCall(updater, 11, uintptr(cover))
					mediaCall(cover, 2)
				}
				mediaCall(updater, 17)
			}
			playing, _ := fields["playing"].(bool)
			status := uintptr(4) // Paused
			if playing {
				status = 3
			}
			mediaCall(smtc, 7, status)
			mediaCall(smtc, 11, 1)
		})
	})
}

// Root the Go vtable objects while native code has their address.
var mediaHandlerObjects sync.Map

// The WebView otherwise publishes a second card identified as msedgewebview2.exe.
func desktopDisabledFeatures() []string {
	return append(loginDisabledFeatures(), "HardwareMediaKeyHandling")
}

package main

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"log/slog"
	"runtime"
	"syscall"
	"unicode/utf16"
	"unsafe"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"github.com/wailsapp/wails/v3/pkg/w32"
	"golang.org/x/sys/windows"
)

const (
	taskPrevious uint32 = 0x5341 + iota
	taskToggle
	taskNext
)

const (
	taskReady   = 1
	taskPlaying = 2
	taskLoading = 4
	taskHasNext = 8

	thumbClicked = 0x1800
	thumbIcon    = 0x02
	thumbTooltip = 0x04
	thumbFlags   = 0x08
	thumbDisable = 0x01
	wmNCDestroy  = 0x0082
)

var (
	taskComctl      = windows.NewLazySystemDLL("comctl32.dll")
	setTaskSubclass = taskComctl.NewProc("SetWindowSubclass")
	delTaskSubclass = taskComctl.NewProc("RemoveWindowSubclass")
	defTaskSubclass = taskComctl.NewProc("DefSubclassProc")
)

// THUMBBUTTON from shobjidl_core.h. The pointer is naturally aligned on both ABIs.
type thumbnailButton struct {
	mask, id, bitmap uint32
	icon             w32.HICON
	tip              [260]uint16
	flags            uint32
}

// ITaskbarList3 includes IUnknown, ITaskbarList and ITaskbarList2 before
// ThumbBarAddButtons (slot 15) and ThumbBarUpdateButtons (slot 16).
type thumbnailCOM struct{ vtable *[17]uintptr }

type taskbarThumbnail struct {
	window   *application.WebviewWindow
	log      *slog.Logger
	hwnd     uintptr
	callback uintptr
	created  uint32
	player   uint8
	com      *thumbnailCOM
	icons    [4]w32.HICON // previous, play, pause, next
	added    bool
	reported bool
}

func installTaskbarControls(app *application.App, window *application.WebviewWindow, log *slog.Logger) {
	name, _ := windows.UTF16PtrFromString("TaskbarButtonCreated")
	t := &taskbarThumbnail{window: window, log: log, created: w32.RegisterWindowMessage(name)}
	if t.created == 0 {
		return
	}
	t.callback = windows.NewCallback(t.message)
	window.OnWindowEvent(events.Windows.WindowShow, func(*application.WindowEvent) {
		application.InvokeAsync(t.attach)
	})
	unsubscribe := app.Event.On("taskbar:state", func(event *application.CustomEvent) {
		if event.Sender != window.Name() {
			return
		}
		state, ok := event.Data.(float64)
		if !ok || state < 0 || state > 15 || float64(uint8(state)) != state {
			return
		}
		application.InvokeAsync(func() {
			next := uint8(state)
			changed := next != t.player
			t.player = next
			if t.hwnd == 0 {
				t.attach()
			} else if changed || !t.added {
				t.sync()
			}
		})
	})
	app.OnShutdown(unsubscribe)
}

func (t *taskbarThumbnail) attach() {
	if t.hwnd == 0 {
		hwnd := uintptr(t.window.NativeWindow())
		if hwnd == 0 {
			return
		}
		ok, _, err := setTaskSubclass.Call(hwnd, t.callback, 1, 0)
		if ok == 0 {
			t.report(err)
			return
		}
		t.hwnd = hwnd
	}
	t.sync()
}

func (t *taskbarThumbnail) message(hwnd uintptr, msg uint32, wp, lp, id, _ uintptr) uintptr {
	switch msg {
	case t.created:
		// Explorer can create the thumbnail again after restarting.
		t.releaseCOM()
		t.added = false
		t.sync()
	case w32.WM_COMMAND:
		if uint16(wp>>16) == thumbClicked {
			switch uint32(uint16(wp)) {
			case taskPrevious, taskToggle, taskNext:
				if action := thumbnailAction(t.player, uint32(uint16(wp))); action != "" {
					t.window.EmitEvent("taskbar:command", action)
				}
				return 0
			}
		}
	case wmNCDestroy:
		delTaskSubclass.Call(hwnd, t.callback, id)
		t.releaseCOM()
		for _, icon := range t.icons {
			if icon != 0 {
				w32.DestroyIcon(icon)
			}
		}
		t.hwnd, t.added, t.icons = 0, false, [4]w32.HICON{}
	}
	result, _, _ := defTaskSubclass.Call(hwnd, uintptr(msg), wp, lp)
	return result
}

func thumbnailAction(state uint8, id uint32) string {
	if state&taskReady == 0 {
		return ""
	}
	switch id {
	case taskPrevious:
		return "previous"
	case taskToggle:
		if state&taskLoading == 0 {
			return "toggle"
		}
	case taskNext:
		if state&taskHasNext != 0 {
			return "next"
		}
	}
	return ""
}

func (t *taskbarThumbnail) report(err error) {
	if !t.reported {
		t.reported = true
		t.log.Debug("desktop thumbnail controls not ready", "error", err)
	}
}

func (t *taskbarThumbnail) releaseCOM() {
	if t.com != nil {
		syscall.SyscallN(t.com.vtable[2], uintptr(unsafe.Pointer(t.com)))
		w32.CoUninitialize()
		t.com = nil
	}
}

func (t *taskbarThumbnail) connect() error {
	if t.com != nil {
		return nil
	}
	if hr := w32.CoInitializeEx(2); uint32(hr) > 1 {
		return syscall.Errno(uint32(hr))
	}
	var ptr *thumbnailCOM
	hr := w32.CoCreateInstance(&w32.CLSID_TaskbarList, w32.CLSCTX_INPROC_SERVER, &w32.IID_ITaskbarList3, uintptr(unsafe.Pointer(&ptr)))
	if hr != 0 {
		w32.CoUninitialize()
		return syscall.Errno(uint32(hr))
	}
	t.com = ptr
	result, _, _ := syscall.SyscallN(ptr.vtable[3], uintptr(unsafe.Pointer(ptr)))
	if int32(result) < 0 {
		t.releaseCOM()
		return syscall.Errno(uint32(result))
	}
	return nil
}

func (t *taskbarThumbnail) sync() {
	if t.hwnd == 0 {
		return
	}
	if err := t.connect(); err != nil {
		t.report(err)
		return
	}
	for i := range t.icons {
		if t.icons[i] == 0 {
			icon, err := makeThumbnailIcon(i)
			if err != nil {
				t.report(err)
				return
			}
			t.icons[i] = icon
		}
	}
	toggleTip, toggleIcon := "Reproducir", t.icons[1]
	if t.player&taskPlaying != 0 {
		toggleTip, toggleIcon = "Pausar", t.icons[2]
	}
	makeButton := func(id uint32, icon w32.HICON, tip string) thumbnailButton {
		b := thumbnailButton{id: id, mask: thumbIcon | thumbTooltip | thumbFlags, icon: icon}
		copy(b.tip[:], utf16.Encode([]rune(tip)))
		if thumbnailAction(t.player, id) == "" {
			b.flags = thumbDisable
		}
		return b
	}
	buttons := [3]thumbnailButton{
		makeButton(taskPrevious, t.icons[0], "Anterior"),
		makeButton(taskToggle, toggleIcon, toggleTip),
		makeButton(taskNext, t.icons[3], "Siguiente"),
	}
	call := func(slot int) uintptr {
		result, _, _ := syscall.SyscallN(t.com.vtable[slot], uintptr(unsafe.Pointer(t.com)),
			t.hwnd, uintptr(len(buttons)), uintptr(unsafe.Pointer(&buttons[0])))
		runtime.KeepAlive(&buttons)
		return result
	}
	var result uintptr
	if t.added {
		result = call(16)
		if int32(result) < 0 {
			t.added = false
		}
	} else {
		result = call(15)
		if int32(result) < 0 {
			// The shell might already have a toolbar from an earlier show.
			result = call(16)
		}
		if int32(result) >= 0 {
			t.added = true
			t.log.Info("taskbar thumbnail controls attached")
		}
	}
	if int32(result) < 0 {
		t.report(syscall.Errno(uint32(result)))
	}
}

// Produce simple transparent transport glyphs for the native shell. The white
// strokes have a narrow dark edge so they work on both taskbar themes.
func makeThumbnailIcon(kind int) (w32.HICON, error) {
	const size = 16
	glyph := func(x, y float64) bool {
		switch kind {
		case 0:
			x = 16 - x
			fallthrough
		case 3:
			return x >= 11 && x <= 12.8 && y >= 3.8 && y <= 12.2 ||
				x >= 3.2 && x <= 10.9 && absFloat(y-8) <= (10.9-x)*.58
		case 2:
			return (x >= 4 && x <= 6.7 || x >= 9.3 && x <= 12) && y >= 3.8 && y <= 12.2
		default:
			return x >= 4.5 && x <= 12.9 && absFloat(y-8) <= (12.9-x)*.58
		}
	}
	img := image.NewNRGBA(image.Rect(0, 0, size, size))
	for y := range size {
		for x := range size {
			lit, edge := 0, 0
			for sy := range 4 {
				for sx := range 4 {
					px, py := float64(x)+(float64(sx)+.5)/4, float64(y)+(float64(sy)+.5)/4
					switch {
					case glyph(px, py):
						lit++
					case glyph(px+.65, py), glyph(px-.65, py), glyph(px, py+.65), glyph(px, py-.65):
						edge++
					}
				}
			}
			if total := lit + edge; total != 0 {
				v := uint8((lit*248 + edge*28) / total)
				img.SetNRGBA(x, y, color.NRGBA{R: v, G: v, B: v, A: uint8(total * 255 / 16)})
			}
		}
	}
	var data bytes.Buffer
	if err := png.Encode(&data, img); err != nil {
		return 0, err
	}
	return w32.CreateSmallHIconFromImage(data.Bytes())
}

func absFloat(x float64) float64 {
	if x < 0 {
		return -x
	}
	return x
}

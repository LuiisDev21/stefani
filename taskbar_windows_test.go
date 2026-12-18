package main

import (
	"testing"
	"unsafe"

	"github.com/wailsapp/wails/v3/pkg/w32"
)

func TestTaskbarThumbnailButtonsAreNativeSize(t *testing.T) {
	var b thumbnailButton
	if want := uintptr(540); unsafe.Sizeof(b.icon) == 8 {
		if unsafe.Sizeof(b) != 552 || unsafe.Offsetof(b.icon) != 16 || unsafe.Offsetof(b.flags) != 544 {
			t.Fatalf("unexpected 64-bit THUMBBUTTON layout: size=%d icon=%d flags=%d", unsafe.Sizeof(b), unsafe.Offsetof(b.icon), unsafe.Offsetof(b.flags))
		}
	} else if unsafe.Sizeof(b) != want || unsafe.Offsetof(b.icon) != 12 || unsafe.Offsetof(b.flags) != 536 {
		t.Fatalf("unexpected 32-bit THUMBBUTTON layout: size=%d icon=%d flags=%d", unsafe.Sizeof(b), unsafe.Offsetof(b.icon), unsafe.Offsetof(b.flags))
	}
}

func TestTaskbarThumbnailActionsRespectPlaybackState(t *testing.T) {
	tests := []struct {
		state uint8
		id    uint32
		want  string
	}{
		{0, taskToggle, ""},
		{taskReady, taskPrevious, "previous"},
		{taskReady, taskToggle, "toggle"},
		{taskReady | taskPlaying, taskToggle, "toggle"},
		{taskReady | taskLoading, taskToggle, ""},
		{taskReady, taskNext, ""},
		{taskReady | taskHasNext, taskNext, "next"},
		{taskReady | taskHasNext, 0x5000, ""},
	}
	for _, tc := range tests {
		if got := thumbnailAction(tc.state, tc.id); got != tc.want {
			t.Errorf("thumbnailAction(%d, %d) = %q, want %q", tc.state, tc.id, got, tc.want)
		}
	}
	for i := range 4 {
		icon, err := makeThumbnailIcon(i)
		if err != nil || icon == 0 {
			t.Errorf("could not create thumbnail icon %d: %v", i, err)
		} else {
			w32.DestroyIcon(icon)
		}
	}
}

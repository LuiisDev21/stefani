package main

import "testing"

func TestCompactStartupSize(t *testing.T) {
	for _, tc := range []struct{ workW, workH, wantW, wantH int }{
		{1920, 1040, 1080, 680},
		{1024, 728, 984, 680},
		{960, 500, 920, 460},
		{0, 0, 1080, 680},
	} {
		w, h := compactStartupSize(tc.workW, tc.workH)
		if w != tc.wantW || h != tc.wantH {
			t.Errorf("work area %dx%d: got %dx%d, want %dx%d", tc.workW, tc.workH, w, h, tc.wantW, tc.wantH)
		}
	}
}

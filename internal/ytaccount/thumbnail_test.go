package ytaccount

import "testing"

// Both renderer shapes must keep resolving before and after thumbnail and
// rowThumbnail share one implementation.
func TestThumbnailReadsBothShapes(t *testing.T) {
	thumbs := []any{
		map[string]any{"url": "small.jpg"},
		map[string]any{"url": "big.jpg"},
	}
	deep := map[string]any{"thumbnailRenderer": map[string]any{
		"musicThumbnailRenderer": map[string]any{"thumbnail": map[string]any{"thumbnails": thumbs}},
	}}
	if got := thumbnail(deep); got != "big.jpg" {
		t.Fatalf("thumbnail(deep) = %q", got)
	}

	flat := map[string]any{"thumbnail": map[string]any{
		"musicThumbnailRenderer": map[string]any{"thumbnail": map[string]any{"thumbnails": thumbs}},
	}}
	if got := thumbnail(flat); got != "big.jpg" {
		t.Fatalf("thumbnail(flat) = %q", got)
	}
	if got := rowThumbnail(flat); got != "big.jpg" {
		t.Fatalf("rowThumbnail(flat) = %q", got)
	}
}

func TestThumbnailReturnsEmptyWithoutThumbnails(t *testing.T) {
	for _, row := range []map[string]any{
		{},
		{"thumbnail": map[string]any{}},
		{"thumbnail": map[string]any{"musicThumbnailRenderer": map[string]any{"thumbnail": map[string]any{"thumbnails": []any{}}}}},
		{"thumbnail": map[string]any{"musicThumbnailRenderer": map[string]any{"thumbnail": map[string]any{"thumbnails": []any{"not a map"}}}}},
	} {
		if got := thumbnail(row); got != "" {
			t.Fatalf("thumbnail(%v) = %q, esperado vacío", row, got)
		}
	}
}

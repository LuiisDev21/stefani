package music

import (
	"os"
	"path/filepath"
	"testing"
)

// A fresh install is the case that broke: no managed copy, network maybe down.
func TestEnsureManagedExtractsTheBundle(t *testing.T) {
	dir := t.TempDir()
	oldDir, oldBundle := managedDir, bundledYtDlp
	managedDir = dir
	bundledYtDlp = make([]byte, 2<<20) // 2 MB of pretend binary
	defer func() { managedDir, bundledYtDlp = oldDir, oldBundle }()

	got := ensureManaged()
	want := filepath.Join(dir, "yt-dlp.exe")
	if got != want {
		t.Fatalf("ensureManaged = %q, want %q", got, want)
	}
	info, err := os.Stat(want)
	if err != nil {
		t.Fatalf("no se escribió el binario: %v", err)
	}
	if info.Size() != int64(len(bundledYtDlp)) {
		t.Fatalf("tamaño %d, esperado %d", info.Size(), len(bundledYtDlp))
	}
	if _, err := os.Stat(want + ".part"); !os.IsNotExist(err) {
		t.Fatal("el archivo temporal quedó detrás")
	}
}

// The managed copy may be newer than the one compiled in, so it is not replaced.
func TestEnsureManagedKeepsAnUpdatedCopy(t *testing.T) {
	dir := t.TempDir()
	oldDir, oldBundle := managedDir, bundledYtDlp
	managedDir = dir
	bundledYtDlp = make([]byte, 2<<20)
	defer func() { managedDir, bundledYtDlp = oldDir, oldBundle }()

	existing := filepath.Join(dir, "yt-dlp.exe")
	if err := os.WriteFile(existing, make([]byte, 3<<20), 0o755); err != nil {
		t.Fatal(err)
	}
	before, err := os.Stat(existing)
	if err != nil {
		t.Fatal(err)
	}
	if got := ensureManaged(); got != existing {
		t.Fatalf("ensureManaged = %q, want %q", got, existing)
	}
	after, err := os.Stat(existing)
	if err != nil {
		t.Fatal(err)
	}
	if after.Size() != before.Size() {
		t.Fatal("se sobrescribió una copia válida")
	}
}

// A truncated file must not count as usable: running it fails much later with
// an error nobody can trace back to an interrupted extraction.
func TestUsableRejectsTruncatedFiles(t *testing.T) {
	dir := t.TempDir()
	small := filepath.Join(dir, "small.exe")
	if err := os.WriteFile(small, []byte("MZ"), 0o755); err != nil {
		t.Fatal(err)
	}
	if usable(small) {
		t.Fatal("un archivo de 2 bytes no es un yt-dlp utilizable")
	}
	if usable(filepath.Join(dir, "missing.exe")) {
		t.Fatal("un archivo que no existe no es utilizable")
	}
	if usable("") {
		t.Fatal("la ruta vacía no es utilizable")
	}
}

// Without a bundle the app still falls back to PATH: nothing breaks on builds
// that carry no binary.
func TestFindYtDlpWithoutBundleUsesPath(t *testing.T) {
	if len(bundledYtDlp) == 0 {
		t.Skip("esta plataforma no lleva yt-dlp embebido")
	}
	dir := t.TempDir()
	oldDir := managedDir
	managedDir = dir
	defer func() { managedDir = oldDir }()

	got := findYtDlp()
	if got == "" {
		t.Fatal("findYtDlp no devolvió nada en una máquina limpia")
	}
	if _, err := os.Stat(got); err != nil {
		t.Fatalf("findYtDlp devolvió una ruta que no existe: %v", err)
	}
}

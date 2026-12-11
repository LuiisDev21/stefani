//go:build windows

package ytaccount

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/sha256"
	"encoding/base64"
	"strings"
	"testing"
)

func testGCM(t *testing.T) cipher.AEAD {
	t.Helper()
	block, err := aes.NewCipher(make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		t.Fatal(err)
	}
	return gcm
}

func sealV10(gcm cipher.AEAD, plain []byte) []byte {
	nonce := make([]byte, gcm.NonceSize())
	out := append([]byte("v10"), nonce...)
	return gcm.Seal(out, nonce, plain, nil)
}

func TestDecryptCookieStripsTheHostHash(t *testing.T) {
	gcm := testGCM(t)
	host := ".youtube.com"
	sum := sha256.Sum256([]byte(host))
	enc := sealV10(gcm, append(sum[:], []byte("SAPISID=abc")...))

	got, ok := decryptCookie(gcm, host, enc)
	if !ok || got != "SAPISID=abc" {
		t.Fatalf("decryptCookie = %q, %v", got, ok)
	}
}

func TestDecryptCookieKeepsAPlainValueWithoutHash(t *testing.T) {
	gcm := testGCM(t)
	enc := sealV10(gcm, []byte("short"))

	got, ok := decryptCookie(gcm, ".youtube.com", enc)
	if !ok || got != "short" {
		t.Fatalf("decryptCookie = %q, %v", got, ok)
	}
}

func TestDecryptCookieRejectsWhatItCannotOpen(t *testing.T) {
	gcm := testGCM(t)
	valid := sealV10(gcm, append(make([]byte, 32), []byte("x")...))
	otherNonce := make([]byte, 12)
	otherNonce[0] = 9

	cases := map[string][]byte{
		"vacío":        nil,
		"sin prefijo":  valid[3:],
		"corto":        []byte("v10"),
		"otro cifrado": append([]byte("v20"), valid[3:]...),
		"truncado":     valid[:20],
		"nonce ajeno":  append(append([]byte("v10"), otherNonce...), valid[15:]...),
	}
	for name, enc := range cases {
		if _, ok := decryptCookie(gcm, ".youtube.com", enc); ok {
			t.Fatalf("%s debería fallar", name)
		}
	}
}

func TestParseMasterKeyUnwrapsDPAPI(t *testing.T) {
	raw := []byte(`{"os_crypt":{"encrypted_key":"` +
		base64.StdEncoding.EncodeToString([]byte("DPAPIsecret")) + `"}}`)

	key, err := parseMasterKey(raw)
	if err != nil {
		t.Fatal(err)
	}
	if string(key) != "secret" {
		t.Fatalf("key = %q", key)
	}
}

func TestParseMasterKeyRejectsBrokenProfiles(t *testing.T) {
	cases := map[string]string{
		"json roto":    `{"os_crypt":`,
		"sin clave":    `{"os_crypt":{}}`,
		"base64 roto":  `{"os_crypt":{"encrypted_key":"!!!"}}`,
		"muy corta":    `{"os_crypt":{"encrypted_key":"` + base64.StdEncoding.EncodeToString([]byte("DP")) + `"}}`,
		"otro método":  `{"os_crypt":{"encrypted_key":"` + base64.StdEncoding.EncodeToString([]byte("APPBxyz")) + `"}}`,
	}
	for name, raw := range cases {
		if _, err := parseMasterKey([]byte(raw)); err == nil {
			t.Fatalf("%s debería fallar", name)
		}
	}
}

// The message names the unsupported prefix, which is what tells a v20 profile
// apart from a corrupt one.
func TestParseMasterKeyNamesThePrefix(t *testing.T) {
	raw := `{"os_crypt":{"encrypted_key":"` +
		base64.StdEncoding.EncodeToString([]byte("APPBxyz")) + `"}}`
	_, err := parseMasterKey([]byte(raw))
	if err == nil || !strings.Contains(err.Error(), "APPB") {
		t.Fatalf("err = %v", err)
	}
}

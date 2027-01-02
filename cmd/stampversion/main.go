// Command stampversion writes one release version into every build metadata
// file (desktop, MSIX and Android), so the binary, installers, MSIX and APK
// never carry different numbers.
package main

import (
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

var (
	versionPattern = regexp.MustCompile(`^v?(\d+)\.(\d+)\.(\d+)$`)
	configPattern  = regexp.MustCompile(`(?m)^([ \t]{2}version:[ \t]*)"[^"]*"`)
	jsonPatterns   = []*regexp.Regexp{
		regexp.MustCompile(`("file_version"[ \t]*:[ \t]*)"[^"]*"`),
		regexp.MustCompile(`("product_version"[ \t]*:[ \t]*)"[^"]*"`),
		regexp.MustCompile(`("FileVersion"[ \t]*:[ \t]*)"[^"]*"`),
		regexp.MustCompile(`("ProductVersion"[ \t]*:[ \t]*)"[^"]*"`),
	}
	plistValuePattern = regexp.MustCompile(`(?s)(<key>%s</key>\s*<string>)[^<]*(</string>)`)
	nfpmPattern       = regexp.MustCompile(`(?m)^version:[ 	]*"[^"]*"`)
	nsisPattern       = regexp.MustCompile(`(?m)^!define INFO_PRODUCTVERSION "[^"]*"[ 	]*\r?$`)
	packageJSONPattern = regexp.MustCompile(`(?m)^([ 	]{2}"version"[ 	]*:[ 	]*)"[^"]*"`)
	// Android Gradle metadata: one dotted version plus a monotonic integer code.
	androidNamePattern = regexp.MustCompile(`(?m)^([ 	]*versionName[ 	]*=[ 	]*)"[^"]*"`)
	androidCodePattern = regexp.MustCompile(`(?m)^([ 	]*versionCode[ 	]*=[ 	]*)\d+`)
)

// androidVersionCode maps major.minor.patch to a monotonically increasing
// integer (1,000,000 per major, 1,000 per minor, 1 per patch) so every release
// upgrades an installed APK in place.
func androidVersionCode(semver string) (int, error) {
	parts := strings.Split(semver, ".")
	if len(parts) != 3 {
		return 0, fmt.Errorf("versión Android %q no válida", semver)
	}
	values := make([]int, 3)
	for i, part := range parts {
		value, err := strconv.Atoi(part)
		if err != nil || value < 0 {
			return 0, fmt.Errorf("versión Android %q no válida", semver)
		}
		values[i] = value
	}
	return values[0]*1_000_000 + values[1]*1_000 + values[2], nil
}

// parseVersion normalizes a release tag/version to the 3-part version used by
// package metadata and the 4-part version required by MSIX and Win32 resources.
// "dev" is accepted as a local unversioned build and reports skip=true.
func parseVersion(raw string) (semver, quad string, skip bool, err error) {
	raw = strings.TrimSpace(raw)
	if raw == "" || raw == "dev" {
		return "", "", true, nil
	}
	m := versionPattern.FindStringSubmatch(raw)
	if m == nil {
		return "", "", false, fmt.Errorf("versión %q no válida: usa vX.Y.Z", raw)
	}
	semver = fmt.Sprintf("%s.%s.%s", m[1], m[2], m[3])
	return semver, semver + ".0", false, nil
}

func replaceOne(content string, re *regexp.Regexp, repl string) (string, error) {
	if len(re.FindAllStringIndex(content, -1)) != 1 {
		return "", fmt.Errorf("patrón %q no aparece exactamente una vez", re.String())
	}
	return re.ReplaceAllString(content, repl), nil
}

func stampFile(root, rel string, edits func(string) (string, error)) error {
	path := filepath.Join(root, rel)
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	next, err := edits(string(data))
	if err != nil {
		return fmt.Errorf("%s: %w", rel, err)
	}
	if next == string(data) {
		return nil
	}
	return os.WriteFile(path, []byte(next), 0o644)
}

// stamp edits every metadata file under root; it is idempotent.
func stamp(root, semver, quad string) error {
	if err := stampFile(root, "build/config.yml", func(content string) (string, error) {
		return replaceOne(content, configPattern, `${1}"`+semver+`"`)
	}); err != nil {
		return err
	}
	if err := stampFile(root, "build/windows/info.json", func(content string) (string, error) {
		var err error
		for _, re := range jsonPatterns {
			content, err = replaceOne(content, re, `${1}"`+quad+`"`)
			if err != nil {
				return "", err
			}
		}
		return content, nil
	}); err != nil {
		return err
	}
	for _, rel := range []string{"build/darwin/Info.plist", "build/darwin/Info.dev.plist"} {
		rel := rel
		if err := stampFile(root, rel, func(content string) (string, error) {
			var err error
			for _, key := range []string{"CFBundleVersion", "CFBundleShortVersionString"} {
				re := regexp.MustCompile(fmt.Sprintf(plistValuePattern.String(), regexp.QuoteMeta(key)))
				content, err = replaceOne(content, re, `${1}`+semver+`${2}`)
				if err != nil {
					return "", err
				}
			}
			return content, nil
		}); err != nil {
			return err
		}
	}
	if err := stampFile(root, "build/linux/nfpm/nfpm.yaml", func(content string) (string, error) {
		return replaceOne(content, nfpmPattern, `version: "`+semver+`"`)
	}); err != nil {
		return err
	}
	if err := stampFile(root, "build/windows/nsis/project.nsi", func(content string) (string, error) {
		return replaceOne(content, nsisPattern, `!define INFO_PRODUCTVERSION "`+semver+`"`)
	}); err != nil {
		return err
	}
	if err := stampFile(root, "frontend/package.json", func(content string) (string, error) {
		return replaceOne(content, packageJSONPattern, `${1}"`+semver+`"`)
	}); err != nil {
		return err
	}
	code, err := androidVersionCode(semver)
	if err != nil {
		return err
	}
	if err := stampFile(root, "build/android/app/build.gradle", func(content string) (string, error) {
		content, err := replaceOne(content, androidNamePattern, `${1}"`+semver+`"`)
		if err != nil {
			return "", err
		}
		return replaceOne(content, androidCodePattern, `${1}`+strconv.Itoa(code))
	}); err != nil {
		return err
	}
	return nil
}

func main() {
	versionFlag := flag.String("version", os.Getenv("VERSION"), "release version (vX.Y.Z)")
	rootFlag := flag.String("root", ".", "repository root")
	flag.Parse()

	semver, quad, skip, err := parseVersion(*versionFlag)
	if err != nil {
		fmt.Fprintln(os.Stderr, "stampversion:", err)
		os.Exit(1)
	}
	if skip {
		fmt.Printf("stampversion: VERSION=%q sin versión numérica; metadatos sin cambios\n", *versionFlag)
		return
	}
	if err := stamp(*rootFlag, semver, quad); err != nil {
		fmt.Fprintln(os.Stderr, "stampversion:", err)
		os.Exit(1)
	}
	fmt.Printf("stampversion: versión %s (MSIX/Win32 %s) escrita en los metadatos\n", semver, quad)
}

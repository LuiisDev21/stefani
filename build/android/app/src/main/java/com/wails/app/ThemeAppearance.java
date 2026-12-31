package com.wails.app;

/** Pure mapping used by the Android system-bar bridge. */
public final class ThemeAppearance {
    private ThemeAppearance() {}

    public static boolean isLight(String appearance) {
        return "light".equalsIgnoreCase(appearance);
    }
}

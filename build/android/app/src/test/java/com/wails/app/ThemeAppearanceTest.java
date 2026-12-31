package com.wails.app;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class ThemeAppearanceTest {
    @Test
    public void mapsLightAndDarkAppearances() {
        assertTrue(ThemeAppearance.isLight("light"));
        assertTrue(ThemeAppearance.isLight("LIGHT"));
        assertFalse(ThemeAppearance.isLight("dark"));
        assertFalse(ThemeAppearance.isLight(null));
    }
}

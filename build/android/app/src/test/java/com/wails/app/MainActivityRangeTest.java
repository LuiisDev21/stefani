package com.wails.app;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

/** Pins the HTTP Range parser used by the Android /media/ bridge. */
public class MainActivityRangeTest {
    @Test
    public void parsesBoundedRange() {
        assertArrayEquals(new long[]{100, 199}, MainActivity.parseByteRange("bytes=100-199", 1000));
    }

    @Test
    public void parsesOpenEndedRange() {
        assertArrayEquals(new long[]{0, 999}, MainActivity.parseByteRange("bytes=0-", 1000));
    }

    @Test
    public void parsesSuffixRange() {
        assertArrayEquals(new long[]{900, 999}, MainActivity.parseByteRange("bytes=-100", 1000));
        assertArrayEquals(new long[]{0, 999}, MainActivity.parseByteRange("bytes=-5000", 1000));
    }

    @Test
    public void clampsEndPastLength() {
        assertArrayEquals(new long[]{900, 999}, MainActivity.parseByteRange("bytes=900-2000", 1000));
    }

    @Test
    public void rejectsInvalidAndMultiRanges() {
        assertNull(MainActivity.parseByteRange("bytes=1000-", 1000));
        assertNull(MainActivity.parseByteRange("bytes=5-2", 1000));
        assertNull(MainActivity.parseByteRange("bytes=0-1,3-4", 1000));
        assertNull(MainActivity.parseByteRange("items=0-1", 1000));
        assertNull(MainActivity.parseByteRange("bytes=-0", 1000));
        assertNull(MainActivity.parseByteRange(null, 1000));
        assertNull(MainActivity.parseByteRange("bytes=0-0", 0));
    }
}

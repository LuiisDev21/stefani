package com.wails.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.LinkedHashMap;
import java.util.Map;

public class GoogleLoginActivityTest {
    @Test
    public void detectsGoogleBlockedPageCopy() {
        assertTrue(GoogleLoginActivity.isBlockedPageText("This browser or app may not be secure"));
        assertTrue(GoogleLoginActivity.isBlockedPageText("disallowed_useragent"));
        assertFalse(GoogleLoginActivity.isBlockedPageText("Sign in to YouTube Music"));
        assertFalse(GoogleLoginActivity.isBlockedPageText(null));
    }

    @Test
    public void mapsBlockedCancellationAndNetworkIssues() {
        assertEquals("blocked", GoogleLoginActivity.issueForBlockedPage("disallowed_useragent"));
        assertEquals("", GoogleLoginActivity.issueForBlockedPage("Sign in to YouTube Music"));
        assertEquals("cancelled", GoogleLoginActivity.issueForUserBack());
        assertEquals("network", GoogleLoginActivity.issueForNavigationError(true));
        assertEquals("", GoogleLoginActivity.issueForNavigationError(false));
    }

    @Test
    public void parsesCookiesDeduplicatingByName() {
        Map<String, String> values = new LinkedHashMap<>();
        GoogleLoginActivity.parseCookieHeader("SAPISID=first; HSID=second", values);
        GoogleLoginActivity.parseCookieHeader("SAPISID=later; __Secure-1PAPISID=third", values);
        assertEquals("first", values.get("SAPISID"));
        assertEquals("second", values.get("HSID"));
        assertEquals("third", values.get("__Secure-1PAPISID"));
    }
}

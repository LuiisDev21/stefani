/**
 * Native platform flag shared by non-React modules. Android streams online
 * tracks directly from the WebView (and bypasses cross-origin Web Audio), so
 * the player needs to know before the first track loads.
 */
let android = false;

export function setAndroidPlatform(value: boolean): void {
  android = value;
}

export function isAndroidPlatform(): boolean {
  return android;
}

'use strict';
// The original Sona APK draws its WebView underneath the system bars.
if (window.SonaNative && window.SonaNative.handlesInsets !== true) {
 document.documentElement.setAttribute('data-sona-edge','');
}
// Keep layout geometry on the CSS layout viewport. The visual viewport can
// change while the keyboard appears or during a gesture; don't resize fixed bars.

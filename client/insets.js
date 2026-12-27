'use strict';
// The original Sona APK draws its WebView underneath the system bars.
if (window.SonaNative && window.SonaNative.handlesInsets !== true) {
 document.documentElement.setAttribute('data-sona-edge','');
}
/* Some WebViews report a wider layout viewport on resume. Respect pinch zoom. */
if (window.visualViewport) {
 const fitSona = () => {
  const v = window.visualViewport;
  const root = document.documentElement;
  if (Math.abs(v.scale - 1) < 0.01 && v.width > 0 && v.width < root.clientWidth)
   root.style.setProperty('--sona-visible', v.width + 'px');
  else root.style.removeProperty('--sona-visible');
 };
 window.visualViewport.addEventListener('resize', fitSona);
 window.addEventListener('pageshow', fitSona);
 fitSona();
}

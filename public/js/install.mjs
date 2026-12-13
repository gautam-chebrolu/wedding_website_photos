// Browsers decide whether a native installation prompt is available.
export function setupInstall({window,document,navigator}) {
  const button=document.getElementById('install'),nudge=document.getElementById('install-nudge');
  let pending=null,dismissed=false;
  try{dismissed=window.localStorage.getItem('pg-install-dismissed')==='yes';}catch{}
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||window.matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true;
  function draw(){button.hidden=standalone();nudge.hidden=standalone()||dismissed||(!pending&&!ios);}
  async function install(){
    if(pending){const prompt=pending;pending=null;await prompt.prompt();await prompt.userChoice;dismissed=true;draw();return;}
    document.getElementById('install-instructions').textContent=ios
      ? 'On iPhone or iPad, open this page in Safari. Tap Share (the square with an arrow), then Add to Home Screen. If you see Open as Web App, leave it on, and tap Add.'
      : 'Open your browser menu and choose Install app or Add to Home Screen. If neither appears, try opening this page in Chrome, Edge, or Safari on your phone.';
    document.getElementById('install-help').showModal();
  }
  button.onclick=install;document.getElementById('install-nudge-action').onclick=install;
  document.getElementById('dismiss-install').onclick=()=>{dismissed=true;try{window.localStorage.setItem('pg-install-dismissed','yes');}catch{}draw();};
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();pending=event;draw();});
  window.addEventListener('appinstalled',()=>{pending=null;dismissed=true;button.hidden=true;nudge.hidden=true;});
  window.matchMedia('(display-mode: standalone)').addEventListener?.('change',draw);
  draw();
}

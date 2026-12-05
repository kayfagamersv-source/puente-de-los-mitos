const installButton=document.getElementById('installAppButton');
const installDialog=document.getElementById('installHelp');
const installText=document.getElementById('installHelpText');
let installPrompt=null;
const isStandalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isAppleMobile=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

if('serviceWorker' in navigator){
  window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(error=>console.warn('No se pudo preparar la instalación sin conexión:',error)));
}

window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();installPrompt=event;
  if(!isStandalone())installButton.hidden=false;
});
window.addEventListener('appinstalled',()=>{installPrompt=null;installButton.hidden=true});

if(isAppleMobile()&&!isStandalone())installButton.hidden=false;
if(isStandalone())installButton.hidden=true;

installButton.addEventListener('click',async()=>{
  if(installPrompt){
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt=null;
    return;
  }
  installText.textContent=isAppleMobile()
    ?'En Safari, toca Compartir y elige “Añadir a pantalla de inicio”. Si abriste el juego en otro navegador, ábrelo en Safari primero.'
    :'Abre el menú de tu navegador y elige “Instalar aplicación” o “Añadir a pantalla de inicio”.';
  installDialog.showModal();
});
document.getElementById('installHelpOk').addEventListener('click',()=>installDialog.close());

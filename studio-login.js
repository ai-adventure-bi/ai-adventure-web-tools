export async function studioUser(){
 const response=await fetch('/web-hq/api/studio/home',{cache:'no-store'});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Studio sign-in is unavailable.');
 return data.user;
}

let activeDialog;
export async function requireStudioLogin(){
 const user=await studioUser();
 if(user)return user;
 return activeDialog??=showLogin().finally(()=>{activeDialog=null;});
}

function showLogin(){
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');
  dialog.style.cssText='width:min(360px,90vw);border:1px solid #c9c6b9;border-radius:18px;background:#fffdf6;color:#17231d;padding:22px';
  dialog.innerHTML='<form><h2>Sign in to Studio</h2><p><label>Username<br><input name="username" autocomplete="username" required></label></p><p><label>Password<br><input name="password" type="password" autocomplete="current-password" required></label></p><p role="alert"></p><button type="submit">Sign in</button> <button type="button">Cancel</button></form>';
  const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]');
  let user=null;
  dialog.addEventListener('close',()=>{dialog.remove();resolve(user);},{once:true});
  form.querySelector('[type=button]').onclick=()=>dialog.close();
  form.onsubmit=async event=>{
   event.preventDefault();submit.disabled=true;form.querySelector('[role=alert]').textContent='';
   try{
    const response=await fetch('/web-hq/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'Could not sign in.');
    user=data.user;
    window.dispatchEvent(new Event('studio-login'));
    if(dialog.open)dialog.close();
   }catch(error){form.elements.password.value='';form.querySelector('[role=alert]').textContent=error.message;}
   finally{submit.disabled=false;}
  };
  document.body.append(dialog);dialog.showModal();form.elements.username.focus();
 });
}
